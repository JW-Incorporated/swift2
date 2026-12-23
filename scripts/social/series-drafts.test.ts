// The series reels open their drafts on time: only a listed film, never twice, never under the freeze.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { SERIES } from './lib/blank-spaces-series.mjs';
import { OWNER_ONLY_REELS } from './lib/owner-only-reels.mjs';
import { HOUR, REEL_BYTES, reelItem } from './lib/reel-test-item.ts';
import { createHash } from 'node:crypto';
import { laneSwitch } from '../ops/lane-pause.mjs';
import { readScheduledItems } from './lib/piece-memory.mjs';
import { OPEN_LATE_HOURS, OPEN_LEAD_HOURS, branchFault, openedItem, output, plan, putDraft, seriesFault, stage } from './series-drafts.mjs';
import { SCHEDULED_DIR } from './store-reel.mjs';

const SERIES_ID = 'blank-spaces-rel-harris';
const FILM = SERIES[SERIES_ID].films[0];
const RETIRED = SERIES[SERIES_ID].retired[0];
const SLOT = Date.parse('2026-12-23T20:00:00Z');
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);

const seriesItem = (overrides: Record<string, unknown> = {}) => {
  const id = (overrides.reelId as string) ?? `${SERIES_ID}-2026-12-23`;
  const base = reelItem({ reelId: id, media: [`/social/library/reels/${id}.jpg`], scheduledAt: new Date(SLOT).toISOString(), title: 'The song with the fake name' });
  return { ...base, video: { ...base.video, sha256: FILM }, ...overrides };
};

let root: string;
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'series-drafts-'));
  for (const d of ['queue', 'posted', 'failed', 'scheduled']) mkdirSync(path.join(root, 'social', d), { recursive: true });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function schedule(item: Record<string, unknown>, poster: Buffer = JPEG) {
  writeFileSync(path.join(root, SCHEDULED_DIR, `${item.reelId}.json`), JSON.stringify(item));
  writeFileSync(path.join(root, SCHEDULED_DIR, `${item.reelId}.jpg`), poster);
}
const noPrs = vi.fn(() => '[]');
const at = (hoursBeforeSlot: number) => SLOT - hoursBeforeSlot * HOUR;

describe('seriesFault', () => {
  it('lets a reel of the series with a listed film through', () => {
    expect(seriesFault(seriesItem(), `${SERIES_ID}-2026-12-23.json`)).toBeNull();
    expect(seriesFault(seriesItem({ reelId: 'blank-spaces', media: ['/social/library/reels/blank-spaces.jpg'], video: { ...seriesItem().video, sha256: OWNER_ONLY_REELS['blank-spaces'].films[0] } }))).toBeNull();
  });
  it('refuses a film the series does not list, or has retired', () => {
    expect(seriesFault(seriesItem({ video: { ...seriesItem().video, sha256: 'a'.repeat(64) } }))).toMatch(/not one the series lists/);
    expect(seriesFault(seriesItem({ video: { ...seriesItem().video, sha256: RETIRED } }))).toMatch(/retired/);
  });
  it('refuses a film of another reel of the series under this name', () => {
    const other = SERIES['blank-spaces-rel-alwyn'].films[0];
    expect(seriesFault(seriesItem({ video: { ...seriesItem().video, sha256: other } }))).toMatch(/not one the series lists/);
    expect(seriesFault(seriesItem({ reelId: 'harris-reel', media: ['/social/library/reels/harris-reel.jpg'] }))).toMatch(/must begin with/);
  });
  it('refuses an approval, a judge record, a wrong file name and a plain reel', () => {
    expect(seriesFault(seriesItem({ approval: { v: 5 } }))).toMatch(/approval/);
    expect(seriesFault(seriesItem({ critique: { judge: {} } }))).toMatch(/judge/);
    expect(seriesFault(seriesItem(), 'other.json')).toMatch(/must be named/);
    expect(seriesFault(reelItem())).toMatch(/not a reel of the Blank Spaces series/);
  });
});

describe('plan', () => {
  it('waits until 30 hours before the slot, then opens it, until 12 hours after', () => {
    schedule(seriesItem());
    const state = (now: number) => plan({ root, now, gh: noPrs, env: {} }).rows[0].state;
    expect(state(at(OPEN_LEAD_HOURS) - 60_000)).toBe('waiting');
    expect(state(at(OPEN_LEAD_HOURS))).toBe('due');
    expect(state(SLOT + OPEN_LATE_HOURS * HOUR)).toBe('due');
    expect(state(SLOT + OPEN_LATE_HOURS * HOUR + 60_000)).toBe('missed');
  });
  it('never opens one that had a draft, open, merged or closed, or that is already queued', () => {
    const item = seriesItem();
    schedule(item);
    const gh = vi.fn((args: string[]) => (args.includes(`tree/draft/reel-${item.reelId}`) ? '[{"number":9,"state":"CLOSED"}]' : '[]'));
    expect(plan({ root, now: at(10), gh, env: {} }).rows[0]).toMatchObject({ state: 'done', why: expect.stringContaining('#9 CLOSED') });
    writeFileSync(path.join(root, 'social/queue', `${item.reelId}.json`), JSON.stringify(item));
    expect(plan({ root, now: at(10), gh: noPrs, env: {} }).rows[0].state).toBe('done');
  });
  it('names an open draft without its label as broken, so its message is not silently missing', () => {
    const item = seriesItem();
    schedule(item);
    const gh = (labels: string) => () => `[{"number":4,"state":"OPEN","labels":${labels}}]`;
    expect(plan({ root, now: at(10), gh: gh('[]'), env: {} }).rows[0]).toMatchObject({ state: 'broken', why: expect.stringContaining('#4 has no social-draft label') });
    expect(plan({ root, now: at(10), gh: gh('[{"name":"social-draft"}]'), env: {} }).rows[0].state).toBe('done');
  });
  it('ignores a reel that was posted, long after its slot, so nothing goes red after the series', () => {
    const item = seriesItem();
    schedule(item);
    writeFileSync(path.join(root, 'social/posted', `${item.reelId}--instagram.json`), JSON.stringify({ reelId: item.reelId, platform: 'instagram' }));
    expect(plan({ root, now: SLOT + 30 * 24 * HOUR, gh: noPrs, env: {} }).rows[0].state).toBe('done');
  });
  it('names a broken one: a film not listed, or a poster that is only an LFS pointer', () => {
    schedule(seriesItem({ video: { ...seriesItem().video, sha256: 'b'.repeat(64) } }));
    expect(plan({ root, now: at(10), gh: noPrs, env: {} }).rows[0].state).toBe('broken');
    rmSync(path.join(root, SCHEDULED_DIR), { recursive: true });
    mkdirSync(path.join(root, SCHEDULED_DIR));
    schedule(seriesItem(), Buffer.from('version https://git-lfs.github.com/spec/v1\n'));
    expect(plan({ root, now: at(10), gh: noPrs, env: {} }).rows[0]).toMatchObject({ state: 'broken', why: expect.stringContaining('not a JPEG') });
  });
  it('does nothing, and asks GitHub nothing, under SOCIAL_FREEZE', () => {
    schedule(seriesItem());
    const gh = vi.fn(() => '[]');
    expect(plan({ root, now: at(10), gh, env: { SOCIAL_FREEZE: 'true' } })).toEqual({ frozen: true, rows: [] });
    expect(gh).not.toHaveBeenCalled();
    expect(plan({ root, now: at(10), gh, env: { SOCIAL_FREEZE: 'false' } }).rows[0].state).toBe('due');
  });
  it('stops when GitHub cannot say which drafts there were', () => {
    schedule(seriesItem());
    expect(() => plan({ root, now: at(10), gh: () => { throw new Error('HTTP 502'); }, env: {} })).toThrow();
  });
});

describe('putDraft', () => {
  it('puts the item into the queue and the poster into the library, and nothing else', () => {
    const item = seriesItem();
    schedule(item);
    const out = putDraft({ root, id: item.reelId, env: {} });
    expect(out.branch).toBe(`tree/draft/reel-${item.reelId}`);
    expect(out.paths).toBe(`social/queue/${item.reelId}.json apps/web/public/social/library/reels/${item.reelId}.jpg`);
    expect(JSON.parse(readFileSync(path.join(root, 'social/queue', `${item.reelId}.json`), 'utf8'))).toEqual(item);
    expect(readFileSync(path.join(root, 'apps/web/public/social/library/reels', `${item.reelId}.jpg`))).toEqual(JPEG);
    expect(out.body).toMatch(/only the owner's own tick/);
    expect(() => putDraft({ root, id: item.reelId, env: {} })).toThrow(/already there/);
  });
  it.each([
    ['2026-12-23', ['instagram', 'facebook', 'tiktok']],
    ['2026-12-21', ['instagram', 'facebook']],
  ])('a reel staged for Instagram and Facebook and opened for %s gets the targets of TikTok\'s start (lib/tiktok-rollout.mjs)', (day, targets) => {
    const id = `${SERIES_ID}-${day}`;
    const item = seriesItem({ reelId: id, media: [`/social/library/reels/${id}.jpg`], scheduledAt: `${day}T20:00:00Z`, targets: ['instagram', 'facebook'] });
    schedule(item);
    putDraft({ root, id, env: {} });
    const queued = JSON.parse(readFileSync(path.join(root, 'social/queue', `${id}.json`), 'utf8'));
    expect(queued.targets).toEqual(targets);
    expect(queued).toEqual(openedItem(item, {}));
    // The staged file stays as it was: the rule is applied when the draft opens.
    expect(JSON.parse(readFileSync(path.join(root, SCHEDULED_DIR, `${id}.json`), 'utf8')).targets).toEqual(['instagram', 'facebook']);
  });
  it('with YOUTUBE_ENABLED=true the queue file it writes names youtube; with the switch off it does not', () => {
    const id = `${SERIES_ID}-2026-12-23`;
    const item = seriesItem({ reelId: id, media: [`/social/library/reels/${id}.jpg`], scheduledAt: '2026-12-23T20:00:00Z', targets: ['instagram', 'facebook'] });
    schedule(item);
    putDraft({ root, id, env: { YOUTUBE_ENABLED: 'true' } });
    const queueFile = path.join(root, 'social/queue', `${id}.json`);
    expect(JSON.parse(readFileSync(queueFile, 'utf8')).targets).toEqual(['instagram', 'facebook', 'youtube', 'tiktok']);
    // The staged file is never rewritten.
    expect(JSON.parse(readFileSync(path.join(root, SCHEDULED_DIR, `${id}.json`), 'utf8')).targets).toEqual(['instagram', 'facebook']);
  });
  it('refuses under the freeze, an unlisted film and a bad name, writing nothing', () => {
    const item = seriesItem({ video: { ...seriesItem().video, sha256: RETIRED } });
    schedule(item);
    expect(() => putDraft({ root, id: item.reelId, env: { SOCIAL_FREEZE: '1' } })).toThrow(/SOCIAL_FREEZE/);
    expect(() => putDraft({ root, id: item.reelId, env: {} })).toThrow(/retired/);
    expect(() => putDraft({ root, id: '../x', env: {} })).toThrow(/not a reel id/);
    expect(existsSync(path.join(root, 'social/queue', `${item.reelId}.json`))).toBe(false);
  });
});

describe('stage', () => {
  it('stores the film with the poster copy going to a folder that is thrown away, then writes the waiting files', async () => {
    const item = seriesItem({ video: { ...seriesItem().video, sha256: FILM } });
    const dir = mkdtempSync(path.join(tmpdir(), 'series-stage-in-'));
    const [film, poster, itemFile] = ['film.mp4', 'poster.jpg', 'item.json'].map((f) => path.join(dir, f));
    writeFileSync(film, REEL_BYTES);
    writeFileSync(poster, JPEG);
    writeFileSync(itemFile, JSON.stringify(item));
    const store = vi.fn(async () => ({}));
    // REEL_BYTES is not the listed film, so the hash check refuses it before anything is stored.
    await expect(stage({ root, item: itemFile, video: film, poster, store })).rejects.toThrow(/not the film/);
    expect(store).not.toHaveBeenCalled();
    const real = seriesItem({ reelId: 'blank-spaces-rel-harris-2026-12-30', media: ['/social/library/reels/blank-spaces-rel-harris-2026-12-30.jpg'] });
    const own = { ...real, video: { ...real.video, sha256: reelItem().video.sha256 } };
    writeFileSync(itemFile, JSON.stringify(own));
    // A film of these test bytes is listed nowhere, so the series check is the one thing stood in for here.
    expect(await stage({ root, item: itemFile, video: film, poster, store, check: () => null })).toEqual([`${SCHEDULED_DIR}/${own.reelId}.json`, `${SCHEDULED_DIR}/${own.reelId}.jpg`]);
    const [[args, opts]] = store.mock.calls as unknown as [[{ id: string }, { root: string }]];
    expect(args.id).toBe(own.reelId);
    expect(opts.root).not.toBe(root);
    expect(JSON.parse(readFileSync(path.join(root, SCHEDULED_DIR, `${own.reelId}.json`), 'utf8'))).toEqual(own);
    rmSync(dir, { recursive: true, force: true });
  });
});

describe('social-series-drafts.yml', () => {
  const text = readFileSync(path.join(__dirname, '../../.github/workflows/social-series-drafts.yml'), 'utf8');
  const wf = parse(text);
  it('runs on the clock from main only, and stops under SOCIAL_FREEZE', () => {
    expect(Object.keys(wf.on).sort()).toEqual(['schedule', 'workflow_dispatch']);
    expect(wf.jobs.due.if).toMatch(/github\.ref == 'refs\/heads\/main'/);
    expect(wf.jobs.due.if).toMatch(/vars\.SOCIAL_FREEZE == ''/);
    expect(wf.jobs.open.needs).toBe('due');
  });
  it('pulls the LFS posters before due checks them (#7945)', () => {
    const run = wf.jobs.due.steps.find((s: { id?: string }) => s.id === 'due').run as string;
    const pull = run.indexOf('git lfs pull --include "social/scheduled/*.jpg"');
    expect(pull).toBeGreaterThan(-1);
    expect(pull).toBeLessThan(run.indexOf('series-drafts.mjs due'));
  });
  it("obeys the reel lane's switch, and the home clock reads it as the lane's", () => {
    expect(wf.jobs.due.if).toMatch(/^vars\.SOCIAL_VIDEO_ENABLED == 'true' && /);
    expect(laneSwitch(text)).toBe('SOCIAL_VIDEO_ENABLED');
  });
  it('puts the label on with the PR, and checks a branch that is already pushed before it opens a PR for it', () => {
    const step = wf.jobs.open.steps.find((s: { name?: string }) => s.name === 'Open its draft PR').run as string;
    expect(step).toMatch(/gh pr create [^\n]*--label social-draft/);
    const lines = step.split('\n');
    const same = lines.findIndex((l) => /series-drafts\.mjs same --id "\$ID" --ref FETCH_HEAD/.test(l));
    expect(same).toBeGreaterThan(lines.findIndex((l) => /git ls-remote --exit-code --heads origin "\$BRANCH"/.test(l)));
    expect(same).toBeLessThan(lines.findIndex((l) => /^\s*else/.test(l)));
    expect(step).toMatch(/set -euo pipefail/);
    const push = lines.findIndex((l) => /git push origin "\$BRANCH"/.test(l));
    for (const re of [/git config lfs\.locksverify false/, /git config "lfs\.https:\/\/github\.com\/\$\{GITHUB_REPOSITORY\}\.git\/info\/lfs\.locksverify" false/]) {
      const at = lines.findIndex((l) => re.test(l));
      expect(at).toBeGreaterThan(-1);
      expect(at).toBeLessThan(push);
    }
  });
  it('writes nothing with its own token, never merges and never approves', () => {
    expect(wf.permissions).toEqual({ contents: 'read' });
    for (const job of Object.values(wf.jobs) as { permissions: Record<string, string> }[]) expect(Object.values(job.permissions)).not.toContain('write');
    expect(text).not.toMatch(/gh pr merge|social-tree-approve|social-poster|post-queue|"approval"/);
    expect(text).not.toMatch(/commit-and-pr|--auto/);
  });
  it('opens a PR only after the series check, check-drafts and the rehearsal', () => {
    const names = wf.jobs.open.steps.map((s: { run?: string; uses?: string }) => s.run ?? s.uses ?? '');
    const index = (re: RegExp) => names.findIndex((n: string) => re.test(n));
    expect(index(/series-drafts\.mjs put/)).toBeLessThan(index(/check-drafts\.mjs/));
    expect(index(/check-drafts\.mjs/)).toBeLessThan(index(/rehearse-reel\.mjs "social/));
    expect(index(/rehearse-reel\.mjs "social/)).toBeLessThan(index(/gh pr create/));
    expect(names.join('\n')).not.toMatch(/--upload|--judge/);
  });
});

describe('branchFault: a branch pushed by a run that died before its PR', () => {
  const item = seriesItem();
  const id = item.reelId;
  const posterSha = createHash('sha256').update(JPEG).digest('hex');
  const files = [{ filename: `social/queue/${id}.json` }, { filename: `apps/web/public/social/library/reels/${id}.jpg` }];
  const good = {
    id, item, posterSha,
    compare: { ahead_by: 1, files, commits: [{ commit: { author: { name: 'github-actions[bot]' } } }] },
    queueText: `${JSON.stringify(item, null, 2)}\n`,
    posterText: `version https://git-lfs.github.com/spec/v1\noid sha256:${posterSha}\nsize 8\n`,
  };
  it('lets exactly this draft through', () => expect(branchFault(good)).toBeNull());
  it('refuses anything more or other', () => {
    expect(branchFault({ ...good, compare: { ...good.compare, ahead_by: 2 } })).toMatch(/2 commits/);
    expect(branchFault({ ...good, compare: { ...good.compare, files: [...files, { filename: 'social/queue/other.json' }] } })).toMatch(/not only/);
    expect(branchFault({ ...good, compare: { ...good.compare, commits: [{ commit: { author: { name: 'someone' } } }] } })).toMatch(/not this workflow/);
    expect(branchFault({ ...good, queueText: JSON.stringify({ ...item, approval: { v: 5 } }) })).toMatch(/not the scheduled one/);
    expect(branchFault({ ...good, queueText: 'x' })).toMatch(/not JSON/);
    expect(branchFault({ ...good, posterText: good.posterText.replace(posterSha, 'c'.repeat(64)) })).toMatch(/poster/);
  });
});

describe('output', () => {
  it('writes one line, and refuses a value with a line break', () => {
    const file = path.join(root, 'out.txt');
    output('title', 'one line', { log: () => {}, file });
    expect(readFileSync(file, 'utf8')).toBe('title=one line\n');
    expect(() => output('title', 'one\nids=["x"]', { log: () => {}, file })).toThrow(/line break/);
    expect(() => output('title', 'one\rtwo', { log: () => {}, file })).toThrow(/line break/);
    expect(readFileSync(file, 'utf8')).toBe('title=one line\n');
  });
  it('gives a title of one line even when the item has a line break in it', () => {
    const item = seriesItem({ title: 'The song\nwith the fake name' });
    schedule(item);
    expect(putDraft({ root, id: item.reelId, env: {} }).title).toBe('Tree: reel draft for 2026-12-23, The song with the fake name');
  });
});

describe('readScheduledItems, for the planners', () => {
  it('gives the waiting reels and leaves out what cannot be read', () => {
    const item = seriesItem();
    schedule(item);
    writeFileSync(path.join(root, SCHEDULED_DIR, 'broken.json'), '{');
    expect(readScheduledItems(root).map(({ data }) => data.reelId)).toEqual([item.reelId]);
  });
  it('leaves out a waiting file whose scheduledAt is not a string or whose sources are not a list', () => {
    schedule(seriesItem({ reelId: 'blank-spaces-rel-harris-a', scheduledAt: 123 }));
    schedule(seriesItem({ reelId: 'blank-spaces-rel-harris-b', sources: 'x' }));
    schedule(seriesItem({ reelId: 'blank-spaces-rel-harris-c' }));
    expect(readScheduledItems(root).map(({ data }) => data.reelId)).toEqual(['blank-spaces-rel-harris-c']);
  });
});
