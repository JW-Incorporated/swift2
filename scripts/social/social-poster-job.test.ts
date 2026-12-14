// The whole `post` job of social-poster.yml, executed (lib/poster-job-sandbox.ts).
//
// To compare the photo runs with another version of the workflow:
//   git show <ref>:.github/workflows/social-poster.yml > old.yml
//   POSTER_BASE_WORKFLOW=old.yml npx vitest run scripts/social/social-poster-job.test.ts
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { posterJob, type Plan } from './lib/poster-job-sandbox.ts';
import { BRANCH, git, hasBash } from './lib/rolling-sandbox';
import { reelItem } from './lib/reel-test-item.ts';

const REEL = 'twelve-worlds--instagram.json';
const LEDGER = 'social-poster: ledger update <time>';
const FOLD = 'social-poster: queue run <time>';
const photo = (name: string, extra = {}) => ({ [`social/queue/${name}.json`]: null, [`social/posted/${name}.json`]: `${JSON.stringify({ platform: 'instagram', body: name, ...extra })}\n` });
const posted = (...names: string[]) => [...names.map((n) => `A social/posted/${n}.json`), ...names.map((n) => `D social/queue/${n}.json`)];

type Job = ReturnType<typeof posterJob>;
type PhotoCase = { plan: Plan; changes: string[]; status?: string };
const PHOTO_CASES: Record<string, PhotoCase> = {
  'nothing due': { plan: {}, changes: [] },
  'one photo': { plan: { files: photo('a') }, changes: posted('a') },
  'a pair': { plan: { files: { ...photo('a'), ...photo('b') } }, changes: posted('a', 'b') },
  'a photo whose Facebook copy failed': { plan: { files: photo('a', { facebookError: '(#200) no right' }) }, changes: posted('a') },
  'a photo that will be tried again': { plan: { files: { 'social/queue/a.json': '{"body":"a","attempts":1}\n' } }, changes: ['M social/queue/a.json'] },
  'a photo given up': { plan: { files: { 'social/queue/a.json': null, 'social/failed/a.json': '{"body":"a","attempts":3}\n' }, exit: 1 }, changes: ['A social/failed/a.json', 'D social/queue/a.json'], status: 'failure' },
};

let job: Job;
afterEach(() => job.cleanup());
const ledgerFiles = () => job.files('social-ledger').filter((f) => f.startsWith('social/reel-state/'));

describe.skipIf(!hasBash)('the poster job, executed: photos', () => {
  it.each(Object.entries(PHOTO_CASES))('the first run on today\'s ledger, with %s', (_n, { plan, changes, status = 'success' }) => {
    job = posterJob();
    const first = job.run(plan);
    expect(first.status).toBe(status);
    // The fold-back also brings the record that only the ledger had.
    const fold = ['A social/posted/old.json', ...changes].sort();
    // With nothing due this is an empty commit: the ledger is ahead of main, and always did that.
    expect(job.history('social-ledger')[0]).toEqual([LEDGER, ...changes]);
    expect(job.history(BRANCH)[0]).toEqual([FOLD, ...fold]);
    expect(job.prDiff()).toEqual(fold.map((l) => l.slice(2)).sort());
    expect(job.ghCalls().filter((c) => c.startsWith('pr create'))).toHaveLength(1);
    expect(job.ghCalls().some((c) => c.startsWith('alert'))).toBe(status === 'failure');
    expect(ledgerFiles()).toEqual([]);
    expect(first.names).toContain('Open or update the one rolling state PR');

    job.squashMerge();
    const tips = job.fingerprint();
    expect(job.run().status).toBe('success');
    expect(job.fingerprint()).toEqual(tips); // a quiet run after it adds no commit anywhere
  }, 120_000);

  it('a run cancelled while Facebook was working: the record is saved, folded back, and never written again', () => {
    job = posterJob();
    const cut = job.run({ files: photo('a', { facebookError: 'interrupted' }), exit: 137, cancelled: true });
    expect(cut.status).toBe('cancelled');
    expect(job.history('social-ledger')[0]).toEqual([LEDGER, ...posted('a')]);
    job.squashMerge();
    expect(job.run({ files: photo('b') }).status).toBe('success');
    expect(job.history('social-ledger')[0]).toEqual([LEDGER, ...posted('b')]);
    expect(job.prDiff()).toEqual(['social/posted/b.json', 'social/queue/b.json']);
    expect(job.show('main', 'social/posted/a.json')).toContain('interrupted');
  }, 120_000);

  it('alerts that break neither turn a good run red nor stop each other', () => {
    job = posterJob();
    const { status, ran } = job.run({ files: photo('a'), alertsBreak: true });
    expect(ran.slice(-2).map((r) => [r.name, r.code])).toEqual([['Alert on a permanent post failure', 1], ['Alert when the emergency stop cannot be read', 1]]);
    expect(status).toBe('success');
    expect(job.history('social-ledger')[0]).toEqual([LEDGER, ...posted('a')]);
  }, 60_000);

  it('only three steps see the broad token, and the post step is not one of them', () => {
    job = posterJob();
    const { ran } = job.run({ files: photo('a') });
    expect(ran.filter((r) => Object.values(r.env).includes('secret-SOCIAL_POSTER_PAT')).map((r) => r.name)).toEqual([
      'Start the freeze reader',
      'Fold ledger back into main (via PR — visibility only, not correctness-critical)',
      'Open or update the one rolling state PR',
    ]);
  }, 60_000);

  it('the first push ever creates the ledger branch', () => {
    job = posterJob();
    git(job.origin, ['branch', '-D', 'social-ledger']);
    job.advanceMain((repo) => writeFileSync(path.join(repo, 'social/queue/twelve-worlds.json'), JSON.stringify(reelItem({ targets: ['instagram'] }))));
    expect(job.run({ files: photo('a'), reel: { publish: 'refused' } }).status).toBe('success');
    expect(job.history('social-ledger')).toEqual([[`${LEDGER} (first push)`, ...job.files('social-ledger').map((f) => `A ${f}`)]]);
    expect(ledgerFiles()).toEqual([`social/reel-state/${REEL}`]);
    expect(job.prDiff()).toEqual(['social/posted/a.json', 'social/queue/a.json']);
  }, 60_000);
});

describe.skipIf(!hasBash)('the poster job, executed: a reel', () => {
  beforeEach(() => {
    job = posterJob();
    job.advanceMain((repo) => writeFileSync(path.join(repo, 'social/queue/twelve-worlds.json'), JSON.stringify(reelItem({ targets: ['instagram'] }))));
  });
  const state = () => (ledgerFiles().length ? JSON.parse(job.show('social-ledger', `social/reel-state/${REEL}`)).state : null);
  const between: Record<string, () => void> = { merged: () => job.squashMerge(), 'left open': () => {}, closed: () => job.closeUnmerged() };

  it.each(Object.keys(between))('fails, is unclear, is retried and posts, with the state PR %s after every run', (how) => {
    const noReelInThePr = () => expect(job.prDiff().join()).not.toContain('twelve-worlds');
    expect(job.run({ files: photo('a'), reel: { publish: 'refused' } }).status).toBe('success');
    expect(state()).toBe('retrying');
    noReelInThePr();
    between[how]();

    expect(job.run({ files: photo('b'), reel: { publish: 'unclear' } }).status).toBe('failure'); // loud
    expect(state()).toBe('unclear');
    noReelInThePr();
    between[how]();

    // Not live after all: one more try. Nothing but that state changes, and it still reaches the ledger.
    expect(job.run({ reel: { publish: 'ok', settle: 'absent' } }).status).toBe('success');
    expect(state()).toBe(null);
    expect(job.history('social-ledger')[0]).toEqual([LEDGER, `A social/posted/${REEL}`, 'D social/queue/twelve-worlds.json', `D social/reel-state/${REEL}`]);
    expect(job.prDiff()).toEqual(expect.arrayContaining([`social/posted/${REEL}`, 'social/queue/twelve-worlds.json']));
    job.squashMerge();

    expect(job.run({ reel: { publish: 'ok' } }).status).toBe('success');
    expect(job.ghCalls().filter((c) => c === 'PUBLISH reel')).toHaveLength(3);
    const main = job.files('main');
    expect(main.filter((f) => f.includes('twelve-worlds'))).toEqual([`social/posted/${REEL}`]);
    for (const name of ['a', 'b']) {
      expect(main).toContain(`social/posted/${name}.json`);
      expect(main).not.toContain(`social/queue/${name}.json`);
    }
  }, 180_000);

  it('a run killed inside the publish call leaves the question on the ledger, and the next run settles it', () => {
    const killed = job.run({ reel: { publish: 'killed' } });
    expect(killed.status).toBe('failure');
    expect(state()).toBe('unclear');
    expect(job.run({ reel: { publish: 'ok', settle: 'live' } }).status).toBe('success');
    expect(state()).toBe(null);
    expect(job.ghCalls().filter((c) => c === 'PUBLISH reel')).toHaveLength(1);
    expect(job.files('social-ledger')).toContain(`social/posted/${REEL}`);
  }, 120_000);

  it('a state that did not change is not pushed again', () => {
    job.run({ reel: { publish: 'refused' } });
    job.squashMerge();
    const tip = git(job.origin, ['rev-parse', 'social-ledger']);
    expect(job.run().out).toContain('social-ledger unchanged');
    expect(git(job.origin, ['rev-parse', 'social-ledger'])).toBe(tip);
  }, 120_000);
});

const base = process.env.POSTER_BASE_WORKFLOW;
describe.skipIf(!hasBash || !base)('photos give the same commits and files as with the other workflow', () => {
  it.each(Object.entries(PHOTO_CASES))('%s, then an ordinary run, with the PR merged or left open', (_n, { plan }) => {
    for (const merge of [true, false]) {
      const [now, then] = [undefined, readFileSync(base!, 'utf8')].map((workflow) => {
        job = posterJob(workflow);
        const statuses = [job.run(plan).status];
        if (merge) job.squashMerge();
        statuses.push(job.run({ files: photo('r') }).status);
        const result = { statuses, branches: job.fingerprint(), calls: job.ghCalls().map((c) => c.replace(/\d{4}-\d\d-\d\dT[\d:]+Z|\S*runner-temp\S*/g, '<x>')) };
        if (workflow) return result;
        job.cleanup();
        return result;
      });
      expect(now).toEqual(then);
      if (merge) job.cleanup();
    }
  }, 180_000);
});
