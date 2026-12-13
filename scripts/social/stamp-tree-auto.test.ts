// The issuer test for the v4 tree-auto stamp: it mints only after the trusted
// check-drafts gate passes over ALL given files, signs a digest of the media
// bytes, refuses a draft scheduled > 48h after the stamp, scrubs credentials
// from the checker's env, and a refusal writes nothing.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCheckDrafts, scrubbedEnv, stampTreeAuto } from './stamp-tree-auto.mjs';
import { approvalStatus, mediaDigest } from './lib/queue.mjs';
import { buildDraftInputs } from './lib/draft-inputs.mjs';
import { igUsablePhotos } from './lib/photo-dimensions.mjs';
import { mediaReader } from './lib/media-file.mjs';
import { readJsonDir } from './lib/social-fs.mjs';
import { VIDEO_LIBRARY_RELATIVE } from './lib/video-library.mjs';

const KEY = 'test-key';
const AT = '2026-10-09T12:00:00.000Z';
const ITEM = { platform: 'x', body: 'hello', scheduledAt: '2026-10-10T00:00:00Z', campaign: 'c1' };
const readMedia = () => null;

function harness(item: Record<string, unknown> = ITEM, gate = { ok: true, output: '' }) {
  const writes = new Map<string, string>();
  const readFileImpl = vi.fn(() => JSON.stringify(item));
  const writeFileImpl = vi.fn((p: string, text: string) => void writes.set(String(p), text));
  const checkDraftsImpl = vi.fn(() => gate);
  return { writes, readFileImpl, writeFileImpl, checkDraftsImpl, readMediaImpl: readMedia };
}

describe('stampTreeAuto', () => {
  it('stamps a draft the gate passed with a v4 stamp that the verifier accepts (and only with the key)', () => {
    const h = harness();
    const r = stampTreeAuto(['2026-10-10-a-x.json'], { pr: 12, at: AT, message: 'run 1', key: KEY, root: '/r', ...h });
    expect(r).toEqual({ ok: true, stamped: ['social/queue/2026-10-10-a-x.json'] });
    expect(h.checkDraftsImpl).toHaveBeenCalledWith(['social/queue/2026-10-10-a-x.json'], { root: '/r' });
    const written = JSON.parse([...h.writes.values()][0]);
    expect(written.approval).toMatchObject({ v: 4, kind: 'tree-auto', by: 'tree:auto', pr: 12, at: AT });
    expect(written.approval.mediaDigest).toBe(mediaDigest(ITEM, readMedia));
    expect(approvalStatus(written, { key: KEY, readMedia })).toEqual({ ok: true, kind: 'tree-auto' });
    expect(approvalStatus(written, { key: 'other', readMedia }).ok).toBe(false);
  });

  it('signs a digest of the media BYTES: the stamp stops verifying if the image changes afterwards', () => {
    const withMedia = { ...ITEM, media: ['/social/library/a.png'] };
    const h = harness(withMedia);
    const bytes = { current: Buffer.from('png-bytes') };
    const r = stampTreeAuto(['a.json'], { pr: 12, at: AT, key: KEY, ...h, readMediaImpl: () => bytes.current });
    expect(r.ok).toBe(true);
    const written = JSON.parse([...h.writes.values()][0]);
    expect(approvalStatus(written, { key: KEY, readMedia: () => bytes.current }).ok).toBe(true);
    expect(approvalStatus(written, { key: KEY, readMedia: () => Buffer.from('<svg/>') }).ok).toBe(false);
  });

  it('refuses when a named media file cannot be read', () => {
    const h = harness({ ...ITEM, media: ['/social/library/missing.png'] });
    const r = stampTreeAuto(['a.json'], { pr: 12, at: AT, key: KEY, ...h, readMediaImpl: () => null });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/cannot be read/);
    expect(h.writeFileImpl).not.toHaveBeenCalled();
  });

  it('M6: refuses a draft scheduled more than 48h after the stamp time, accepts exactly 48h', () => {
    const far = harness({ ...ITEM, scheduledAt: '2026-10-11T12:00:01Z' });
    const r = stampTreeAuto(['a.json'], { pr: 12, at: AT, key: KEY, ...far });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/more than 48h/);
    expect(far.checkDraftsImpl).not.toHaveBeenCalled();
    expect(far.writeFileImpl).not.toHaveBeenCalled();
    const edge = harness({ ...ITEM, scheduledAt: '2026-10-11T12:00:00Z' });
    expect(stampTreeAuto(['a.json'], { pr: 12, at: AT, key: KEY, ...edge }).ok).toBe(true);
  });

  it('M6: refuses a draft with no parseable scheduledAt', () => {
    const h = harness({ ...ITEM, scheduledAt: 'soon' });
    expect(stampTreeAuto(['a.json'], { pr: 12, at: AT, key: KEY, ...h }).ok).toBe(false);
  });

  it('writes NOTHING when the trusted check-drafts fails, and says why', () => {
    const h = harness(ITEM, { ok: false, output: 'FAIL voice: ai-tell' });
    const r = stampTreeAuto(['a.json', 'b.json'], { pr: 12, at: AT, key: KEY, ...h });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/check-drafts did not pass/);
    expect(r.reason).toMatch(/ai-tell/);
    expect(h.writeFileImpl).not.toHaveBeenCalled();
  });

  it('runs the gate once over every file together (the pair rule needs both halves)', () => {
    const h = harness();
    stampTreeAuto(['a-x.json', 'a-ig.json'], { pr: 12, at: AT, key: KEY, ...h });
    expect(h.checkDraftsImpl).toHaveBeenCalledTimes(1);
    expect(h.checkDraftsImpl.mock.calls[0][0]).toEqual(['social/queue/a-x.json', 'social/queue/a-ig.json']);
    expect(h.writeFileImpl).toHaveBeenCalledTimes(2);
  });

  it('refuses without a signing key, a bad PR number, or no files — gate never even runs', () => {
    for (const bad of [{ key: '' }, { pr: 0 }, { pr: Number.NaN }, { files: [] as string[] }]) {
      const h = harness();
      const r = stampTreeAuto(bad.files ?? ['a.json'], { pr: 12, at: AT, key: KEY, ...h, ...bad });
      expect(r.ok).toBe(false);
      expect(h.checkDraftsImpl).not.toHaveBeenCalled();
      expect(h.writeFileImpl).not.toHaveBeenCalled();
    }
  });

  it('refuses path tricks: only a plain *.json basename under social/queue/', () => {
    for (const bad of ['a.txt', '.json', '-rf.json', 'a b.json', 'x/../../etc.json/', '../a.json']) {
      const h = harness();
      expect(stampTreeAuto([bad], { pr: 12, at: AT, key: KEY, ...h }).ok).toBe(false);
      expect(h.writeFileImpl).not.toHaveBeenCalled();
    }
  });

  it('refuses a draft that already carries any approval (never overwrites an owner stamp or a forgery)', () => {
    const h = harness({ ...ITEM, approval: { v: 3 } });
    const r = stampTreeAuto(['a.json'], { pr: 12, at: AT, key: KEY, ...h });
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/already carries an approval/);
    expect(h.checkDraftsImpl).not.toHaveBeenCalled();
    expect(h.writeFileImpl).not.toHaveBeenCalled();
  });
});

describe('runCheckDrafts — credentials never reach the checker (L8)', () => {
  it('scrubbedEnv drops the signing key, tokens and the PAT but keeps PATH/HOME-style variables', () => {
    const env = scrubbedEnv({
      SOCIAL_APPROVAL_KEY: 'k',
      GH_TOKEN: 't',
      GITHUB_TOKEN: 't2',
      SOCIAL_POSTER_PAT: 'p',
      ANTHROPIC_API_KEY: 'a',
      DISCORD_BOT_TOKEN: 'd',
      PATH: '/bin',
      HOME: '/h',
      GITHUB_RUN_ID: '1',
    });
    expect(Object.keys(env).sort()).toEqual(['GITHUB_RUN_ID', 'HOME', 'PATH']);
  });

  it('the child process is spawned with the scrubbed env', () => {
    const spawnImpl = vi.fn(() => ({ status: 0, stdout: 'ok', stderr: '' }));
    const callArgs = () => (spawnImpl.mock.calls as unknown as unknown[][])[0];
    const r = runCheckDrafts(['social/queue/a.json'], { spawnImpl, env: { SOCIAL_APPROVAL_KEY: 'k', GH_TOKEN: 't', PATH: '/bin' } });
    expect(r.ok).toBe(true);
    expect(callArgs()[2]).toMatchObject({ env: { PATH: '/bin' } });
    expect(JSON.stringify(callArgs()[2])).not.toMatch(/SOCIAL_APPROVAL_KEY|GH_TOKEN/);
  });

  it('the real runCheckDrafts fails closed on a file that does not exist under social/queue/', () => {
    expect(runCheckDrafts(['social/queue/zz-definitely-missing-p3a.json']).ok).toBe(false);
  });

  it('SOCIAL_JUDGE_KEY never reaches the child; JUDGE_VERIFIED is set only when the parent verified', () => {
    const env = { SOCIAL_APPROVAL_KEY: 'k', SOCIAL_JUDGE_KEY: 'jk', JUDGE_VERIFIED: '1', PATH: '/bin' };
    expect(scrubbedEnv(env).SOCIAL_JUDGE_KEY).toBeUndefined();
    const childEnv = (opts: Record<string, unknown>) => {
      const spawnImpl = vi.fn(() => ({ status: 0, stdout: '', stderr: '' }));
      runCheckDrafts(['social/queue/a.json'], { spawnImpl, env, ...opts });
      return (spawnImpl.mock.calls as unknown as unknown[][])[0][2] as { env: Record<string, string> };
    };
    const unverified = childEnv({});
    expect(unverified.env.JUDGE_VERIFIED).toBeUndefined();
    expect(JSON.stringify(unverified)).not.toMatch(/SOCIAL_JUDGE_KEY|jk/);
    const verified = childEnv({ judgeVerified: true });
    expect(verified.env.JUDGE_VERIFIED).toBe('1');
    expect(JSON.stringify(verified)).not.toMatch(/SOCIAL_JUDGE_KEY|"jk"/);
  });
});

// One draft pair through the REAL check-drafts CLI, against FIXTURE data. Built the
// way tree-daily-draft.md says to: the pre-compute's never-used photo on both halves.
//
// This used to write the pair into the live social/queue/ and be judged against the
// live queue, posted history, photo library and (for posted photos not yet in the
// committed fingerprint ledger) LFS downloads. So `main` went red on whatever had
// been posted that week: photo reuse (#6686), the first-word cap (#7609), and 30s
// timeouts once enough photos needed downloading. The live data has its own gates:
// `npm run validate:social` in CI (schema, libraries, fingerprint ledger format), and
// check-drafts on every social-draft PR (photo reuse, openings, same-picture).
//
// check-drafts finds its data from its own location, so the fixture root links the
// repo's code and node runs it with --preserve-symlinks: the same files, unmodified,
// see the fixture's social/ and apps/web/public/ instead of the repo's.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const NETWORK_EXIT = 97;
const NO_NETWORK = `data:text/javascript,globalThis.fetch=()=>process.exit(${NETWORK_EXIT})`;
const critique = { v: 1, scores: { onStrategy: 5, onVoice: 4, specific: 5, mediaEarnsItsPlace: 4, notEmbarrassed: 5 }, total: 23, rationale: 'Executes the calendar slot with the record as the hook; the photo is the era it is about. A dated, checkable number carries it.', rulesChecked: ['L001'], revision: 1 };
const CALENDAR = '## 2026-10-01 (Thu) — a Speak Now beat\n\n- **`23:00Z` · `heartbeat:era-deep-cut:speak-now-record`** — direction only.\n';
const LESSONS = '### L001 — never reuse a photo across campaigns\n- **Status:** active\n';

const photo = (id: string) => ({
  id,
  mediaPath: `/social/library/photos/${id}.png`,
  width: 64,
  height: 64,
  credit: 'A Photographer (CC BY 2.0), via Wikimedia Commons',
  source: `https://commons.wikimedia.org/wiki/File:${id}.png`,
  alt: `Taylor Swift on stage with an acoustic guitar in 2007, ${id}.`,
  tags: ['fan-photo', 'debut'],
});
// Three free ones: the pre-compute sets two aside (the calendar beat's and the spare event photo).
const LIBRARY = ['debut-posted', 'debut-queued', 'debut-free-1', 'debut-free-2', 'debut-free-3'].map(photo);
const shipped = (id: string, platform: string, campaign: string, extra = {}) => {
  const p = photo(id);
  return { platform, lane: 'calendar', campaign, body: `${id} ${platform} ${campaign}`, media: [p.mediaPath], mediaKind: 'photo', photoId: id, mediaCredit: p.credit, mediaSource: p.source, altText: [p.alt], ...extra };
};

describe('stampTreeAuto — a real passing draft through the real check-drafts', () => {
  let root: string;
  const links = ['scripts', 'packages', 'node_modules'];
  const social = (...p: string[]) => path.join(root, 'social', ...p);
  const writeJson = (p: string, data: unknown) => writeFileSync(p, JSON.stringify(data, null, 2) + '\n');
  const NAMES = ['draft-ig.json', 'draft-x.json'];

  beforeEach(async () => {
    root = realpathSync(mkdtempSync(path.join(tmpdir(), 'stamp-tree-auto-')));
    for (const dir of links) symlinkSync(path.join(ROOT, dir), path.join(root, dir), process.platform === 'win32' ? 'junction' : 'dir');
    for (const dir of ['queue', 'posted', 'library']) mkdirSync(social(dir), { recursive: true });
    const photos = path.join(root, 'apps', 'web', 'public', 'social', 'library', 'photos');
    mkdirSync(photos, { recursive: true });
    // Genuinely different pictures (seeded 12x12 colour grids), so the same-picture check (#5990) has something to compare.
    let state = 7;
    const nextByte = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) >>> 24;
    for (const p of LIBRARY) {
      const cells = Buffer.from(Array.from({ length: 12 * 12 * 3 }, nextByte));
      await sharp(cells, { raw: { width: 12, height: 12, channels: 3 } }).resize(64, 64, { kernel: 'cubic' }).png().toFile(path.join(photos, `${p.id}.png`));
    }
    writeJson(social('photo-library.json'), { photos: LIBRARY });
    writeJson(path.join(root, VIDEO_LIBRARY_RELATIVE), { videos: [] });
    writeFileSync(social('lessons.md'), LESSONS);
    for (const platform of ['instagram', 'x']) {
      writeJson(social('posted', `old-${platform}.json`), shipped('debut-posted', platform, 'thread:old:posted', { postedAt: '2026-09-20T00:00:00Z' }));
      writeJson(social('queue', `waiting-${platform}.json`), shipped('debut-queued', platform, 'thread:other:queued', { scheduledAt: '2026-10-02T23:00:00Z' }));
    }
  });

  afterEach(() => {
    // Links go first, by themselves: the recursive delete must never see into the repo.
    for (const dir of links) unlinkSync(path.join(root, dir));
    rmSync(root, { recursive: true, force: true });
  });

  async function draftPair(photoOverride?: ReturnType<typeof photo>) {
    const posted = await readJsonDir(social('posted'));
    const queue = await readJsonDir(social('queue'));
    const { usable } = await igUsablePhotos(LIBRARY, path.join(root, 'apps', 'web', 'public'));
    const inputs = buildDraftInputs({ now: '2026-10-01T11:00:00Z', library: LIBRARY, igUsable: usable, calendarMd: CALENDAR, lessonsMd: LESSONS, posted, queue, openDrafts: [], closedPrs: [], intents: [], intakeIssues: [] });
    const next = inputs.photos.eras.debut.next;
    const pick = photoOverride
      ? { photoId: photoOverride.id, media: [photoOverride.mediaPath], mediaCredit: photoOverride.credit, mediaSource: photoOverride.source, altText: [photoOverride.alt] }
      : { photoId: next.photoId, media: next.media, mediaCredit: next.mediaCredit, mediaSource: next.mediaSource, altText: next.altText };
    const base = { lane: 'calendar', campaign: 'heartbeat:era-deep-cut:debut-2007-2026-10-01', scheduledAt: '2026-10-01T23:00:00Z', mediaKind: 'photo', photoEra: 'debut', ...pick, why: 'Calendar 10-01 beat; one never-used debut photo from the pre-compute on both halves of the pair.', critique };
    writeJson(social('queue', NAMES[0]), { ...base, platform: 'instagram', body: 'the very first album was written by a sixteen year old in her bedroom and it still holds up. a debut that went platinum on her own songs, one very loud answer to everyone who doubted it.\n\nlonglivets.com/?era=debut&utm_source=instagram&utm_medium=social&utm_campaign=debut-2007' });
    writeJson(social('queue', NAMES[1]), { ...base, platform: 'x', body: 'Sixteen, a guitar, and a self-titled debut that went platinum. Every song still on the record is hers. https://longlivets.com/?era=debut&utm_source=x&utm_medium=social&utm_campaign=debut-2007' });
    return pick.photoId;
  }

  /** The real runCheckDrafts, with only the script path and node flags pointed at the fixture root. */
  const fixtureGate = (relPaths: string[], opts: Record<string, unknown>) =>
    runCheckDrafts(relPaths, {
      ...opts,
      spawnImpl: (node: string, [script, ...args]: string[], spawnOpts: object) => {
        expect(path.resolve(script)).toBe(path.join(ROOT, 'scripts', 'social', 'check-drafts.mjs'));
        const result = spawnSync(node, ['--preserve-symlinks', '--preserve-symlinks-main', '--import', NO_NETWORK, path.join(root, 'scripts', 'social', 'check-drafts.mjs'), ...args], { ...spawnOpts, encoding: 'utf8' });
        expect(result.status, 'check-drafts reached for the network; the fixture must hold everything it reads').not.toBe(NETWORK_EXIT);
        return result;
      },
    });
  const stamp = () => stampTreeAuto(NAMES, { pr: 99, at: '2026-10-01T12:00:00.000Z', message: 'test', key: KEY, root, checkDraftsImpl: fixtureGate });

  it('stamps a drafter-happy-path pair, and the stamp verifies against the real media bytes', async () => {
    // The pick avoids both the posted photo and the one another campaign has queued (#6686).
    expect(await draftPair()).toMatch(/^debut-free-/);
    const result = stamp();
    expect(result.reason ?? '').toBe('');
    expect(result.stamped).toEqual(NAMES.map((n) => `social/queue/${n}`));
    for (const name of NAMES) {
      const stamped = JSON.parse(readFileSync(social('queue', name), 'utf8'));
      expect(approvalStatus(stamped, { key: KEY, readMedia: mediaReader(root) })).toEqual({ ok: true, kind: 'tree-auto' });
    }
  });

  it('the same pair is refused when its photo is already queued, and nothing is stamped (the gate really read the fixture)', async () => {
    await draftPair(LIBRARY[1]);
    const result = stamp();
    expect(result.ok).toBe(false);
    expect(result.reason).toMatch(/check-drafts did not pass[\s\S]*already queued in social\/queue\/waiting-/);
    for (const name of NAMES) expect(JSON.parse(readFileSync(social('queue', name), 'utf8')).approval).toBeUndefined();
  });
});
