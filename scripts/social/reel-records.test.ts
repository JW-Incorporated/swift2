// The records of several poster runs in a row, against the merge gate's own rule:
// the workflow's steps and the LEDGER INTEGRITY block of auto-merge-content.yml are
// lifted out of their files and executed on throwaway repos.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROOT } from '../lib/generated-content.mjs';
import { runReelLane } from './lib/reel-lane.mjs';
import { applyRollingView } from './lib/rolling-view.mjs';
import { BRANCH, git, hasBash, sandbox, stepScript } from './lib/rolling-sandbox';
import { outlet, params, unclear } from './lib/reel-lane-harness.ts';
import { REEL_BYTES, reelItem } from './lib/reel-test-item.ts';

const READ_LEDGER = 'Read the posted/failed/feedback ledger from social-ledger (union with main)';
const PUSH_LEDGER = 'Push ledger update directly to social-ledger (no PR, no merge gate)';
const ID = 'twelve-worlds--instagram.json';
const gateSource = readFileSync(path.join(ROOT, '.github/workflows/auto-merge-content.yml'), 'utf8');
const gateRule = /^ *LEDGER_RE='[\s\S]*?done <<<"\$files_meta"$/m.exec(gateSource)![0].replace(/^ {10}/gm, '');

let s: ReturnType<typeof sandbox>;
let instagram: ReturnType<typeof outlet>;
let minutes: number;
beforeEach(() => {
  s = sandbox();
  minutes = 0;
  instagram = outlet('instagram');
  instagram.publish.mockResolvedValue({ id: 'ig-1', url: 'https://ig/1' });
  vi.stubGlobal('fetch', vi.fn(async () => new Response(REEL_BYTES)));
  s.advanceMain((repo) => writeFileSync(path.join(repo, 'social/queue/twelve-worlds.json'), JSON.stringify(reelItem({ targets: ['instagram'] }))));
});
afterEach(() => {
  vi.unstubAllGlobals();
  s.cleanup();
});

const step = (cwd: string, name: string) => execFileSync('bash', ['-c', stepScript(name)], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, LEDGER_BRANCH: 'social-ledger' } });
const onLedger = (folder: string) => s.files('social-ledger').filter((f) => f.startsWith(`social/${folder}/`) && f.endsWith('.json'));

/** What the gate says about the open rolling PR: '' is a pass. */
function gate() {
  const meta = git(s.origin, ['diff', '--no-renames', '--name-status', `main...${BRANCH}`]).split('\n').filter(Boolean)
    .map((line) => line.split('\t')).map(([st, f]) => `${{ A: 'added', M: 'modified', D: 'removed' }[st]}\t${f}\t`).join('\n');
  return execFileSync('bash', ['-c', `files_meta="$META"\n${gateRule}\nprintf '%s' "$ledger_violations"`], { encoding: 'utf8', env: { ...process.env, META: meta } });
}

/** One poster run, in the workflow's order. `act` stands in for the photos. */
async function posterRun({ act, fold = true }: { act?: (work: string) => void; fold?: boolean } = {}) {
  const work = s.checkout();
  step(work, READ_LEDGER);
  applyRollingView({ cwd: work, branch: BRANCH, log: () => {} });
  act?.(work);
  const queueDir = path.join(work, 'social/queue');
  const queued = readdirSync(queueDir).filter((f) => f.startsWith('twelve')).map((f) => ({ full: path.join(queueDir, f), data: JSON.parse(readFileSync(path.join(queueDir, f), 'utf8')) }));
  const outcomes: { kind: string }[] = [];
  const at = new Date(Date.now() + minutes * 60_000);
  await runReelLane({ root: work, queued, now: at, env: { SOCIAL_VIDEO_ENABLED: 'true' }, params: params(), outcomes, adapters: { instagram }, isFrozen: async () => false, clock: () => at.getTime(), log: () => {} } as never);
  minutes += 30;
  step(work, PUSH_LEDGER);
  if (fold) {
    expect(s.fold(work).status).toBe(0);
    if (existsSync(path.join(work, '.git')) && git(s.origin, ['branch', '--list', BRANCH])) s.pr(work);
  }
  return { work, kinds: outcomes.map((o) => o.kind) };
}
const photo = (name: string) => (work: string) => {
  unlinkSync(path.join(work, `social/queue/${name}.json`));
  writeFileSync(path.join(work, `social/posted/${name}.json`), `{"platform":"x","body":"${name}"}\n`);
};

describe.skipIf(!hasBash)('the records of several runs pass the merge gate', () => {
  it('the gate rule lifted here is live: it refuses a rewritten and a deleted record', () => {
    const ask = (meta: string) => execFileSync('bash', ['-c', `files_meta="$META"\n${gateRule}\nprintf '%s' "$ledger_violations"`], { encoding: 'utf8', env: { ...process.env, META: meta } });
    expect(ask('added\tsocial/failed/a.json\t')).toBe('');
    expect(ask('modified\tsocial/failed/a.json\t')).toContain('append-only');
    expect(ask('removed\tsocial/failed/a.json\t')).toContain('append-only');
  });

  it.each([['merged', true], ['left open', false]])('fail, retry, post, with the state PR %s between runs', async (_n, merge) => {
    instagram.publish.mockRejectedValueOnce(new Error('refused')).mockRejectedValueOnce(unclear());
    const first = await posterRun({ act: photo('a') });
    expect(first.kinds).toEqual(['retrying']);
    expect(gate()).toBe('');
    expect(s.prDiff()).toEqual(['social/posted/a.json', 'social/queue/a.json']); // the photo, and no word of the reel
    expect(onLedger('reel-state')).toEqual([`social/reel-state/${ID}`]);
    if (merge) s.squashMerge();

    const second = await posterRun({ act: photo('b') });
    expect(second.kinds).toEqual(['failed']); // loud: it may be live
    expect(JSON.parse(s.show('social-ledger', `social/reel-state/${ID}`))).toMatchObject({ state: 'unclear' });
    expect(gate()).toBe('');
    expect(s.prDiff().join()).not.toMatch(/reel-state|social\/failed/);
    if (merge) s.squashMerge();

    instagram.settle.mockResolvedValue({ state: 'live', id: 'ig-1', url: 'https://ig/1' });
    expect((await posterRun()).kinds).toEqual(['posted']);
    expect(gate()).toBe('');
    expect(s.prDiff()).toEqual(expect.arrayContaining([`social/posted/${ID}`, 'social/queue/twelve-worlds.json']));
    expect(onLedger('reel-state')).toEqual([]);
    s.squashMerge();

    expect((await posterRun()).kinds).toEqual([]);
    expect(instagram.publish).toHaveBeenCalledTimes(2);
    expect(s.files('main').filter((f) => f.includes('twelve-worlds--'))).toEqual([`social/posted/${ID}`]);
  }, 180_000);

  it('three refusals make one failed record, added once', async () => {
    instagram.publish.mockRejectedValue(new Error('refused'));
    for (const expected of ['retrying', 'retrying', 'failed']) {
      expect((await posterRun()).kinds).toEqual([expected]);
      expect(git(s.origin, ['branch', '--list', BRANCH]) ? gate() : '').toBe('');
    }
    expect(onLedger('failed')).toEqual([`social/failed/${ID}`]);
    expect(onLedger('reel-state')).toEqual([]);
  }, 180_000);

  it('a run in which only an open reel changed saves it, and one that changed nothing adds no commit', async () => {
    await posterRun({ act: photo('a') });
    const tip = () => git(s.origin, ['rev-parse', 'social-ledger']);
    s.advanceMain((repo) => writeFileSync(path.join(repo, 'social/queue/second-one.json'), '{}'));
    const work = s.checkout();
    step(work, READ_LEDGER);
    applyRollingView({ cwd: work, branch: BRANCH, log: () => {} });
    mkdirSync(path.join(work, 'social/reel-state'), { recursive: true });
    writeFileSync(path.join(work, 'social/reel-state/second-one--tiktok.json'), '{"state":"unclear"}');
    step(work, PUSH_LEDGER);
    expect(onLedger('reel-state')).toEqual(['social/reel-state/second-one--tiktok.json']);
    expect(git(work, ['diff', '--cached', '--name-only'])).not.toContain('reel-state');
    s.squashMerge();

    const before = tip();
    const idle = s.checkout();
    step(idle, READ_LEDGER);
    expect(step(idle, PUSH_LEDGER)).toContain('unchanged');
    expect(tip()).toBe(before);
  }, 180_000);

  it.each([['folded back and merged', true], ['only on the ledger', false]])('a photo run cancelled during the Facebook step, its record %s: nothing writes it again', async (_n, fold) => {
    const interrupted = '{"platform":"instagram","body":"a","facebookError":"interrupted"}\n';
    await posterRun({ act: photo('r') }); // an ordinary run before it
    // The poster writes this record and removes the queue file, then calls Facebook: here it is stopped.
    await posterRun({ fold, act: (work) => { photo('a')(work); writeFileSync(path.join(work, 'social/posted/a.json'), interrupted); } });
    expect(s.show('social-ledger', 'social/posted/a.json')).toBe(interrupted.trim());
    if (fold) {
      expect(gate()).toBe('');
      s.squashMerge();
    }
    let queueSeen: string[] = [];
    await posterRun({ act: (work) => { queueSeen = readdirSync(path.join(work, 'social/queue')); photo('b')(work); } });
    expect(queueSeen).not.toContain('a.json'); // so the poster has nothing to send or record for it
    expect(gate()).toBe('');
    s.squashMerge();
    expect(s.show('main', 'social/posted/a.json')).toBe(interrupted.trim());
  }, 180_000);
});
