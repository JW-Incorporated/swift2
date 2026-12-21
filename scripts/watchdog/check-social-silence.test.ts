import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DRAFT_WORKFLOW, freezeChangedAt, TITLES, draftingSilence, fetchDraftState, fetchLogLine, main, postingSilence, readLastPost } from './check-social-silence.mjs';

const NOW = new Date('2026-12-21T14:35:00Z');
const H = 3_600_000;
const ago = (h: number) => new Date(NOW.getTime() - h * H).toISOString();
const last = (hoursAgo: number) => ({ name: 'x.json', ms: NOW.getTime() - hoursAgo * H, platform: 'instagram' });

describe('postingSilence (a)', () => {
  it('fires after 30h and not at exactly 30h', () => {
    expect(postingSilence({ lastPost: last(30.5), freeze: '', now: NOW })?.title).toBe(TITLES.posting);
    expect(postingSilence({ lastPost: last(30), freeze: '', now: NOW })).toBeNull();
    expect(postingSilence({ lastPost: last(20), freeze: undefined, now: NOW })).toBeNull();
  });
  it('catches an outage in the blind spot of the 48h daily check (46.5h)', () => {
    expect(postingSilence({ lastPost: last(46.5), freeze: '', now: NOW })).not.toBeNull();
  });
  it('counts silence from the freeze lift, not from a post made before a deliberate freeze', () => {
    const lifted = NOW.getTime() - 2 * H;
    expect(postingSilence({ lastPost: last(72), freeze: 'false', freezeLiftedAt: lifted, now: NOW })).toBeNull();
    expect(postingSilence({ lastPost: last(72), freeze: 'false', freezeLiftedAt: NOW.getTime() - 40 * H, now: NOW })).not.toBeNull();
  });
  it('is quiet while frozen, and when nothing is measurable', () => {
    expect(postingSilence({ lastPost: last(90), freeze: 'true', now: NOW })).toBeNull();
    expect(postingSilence({ lastPost: null, freeze: '', now: NOW })).toBeNull();
  });
});

describe('readLastPost', () => {
  let dir = '';
  beforeEach(() => { dir = mkdtempSync(path.join(tmpdir(), 'silence-')); });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));
  const put = (name: string, rec: object) => writeFileSync(path.join(dir, name), JSON.stringify(rec));

  it('counts instagram, x and facebook only: a private YouTube upload or Threads record cannot hide a gap', () => {
    put('old-ig.json', { platform: 'instagram', postedAt: ago(60) });
    put('yt.json', { platform: 'youtube', postedAt: ago(1), note: 'uploaded, but Google locked it to private' });
    put('threads.json', { platform: 'threads', postedAt: ago(2) });
    put('tiktok.json', { platform: 'tiktok', postedAt: ago(2) });
    const found = readLastPost(dir);
    expect(found?.name).toBe('old-ig.json');
    expect(postingSilence({ lastPost: found, freeze: '', now: NOW })).not.toBeNull();
  });
  it('picks the newest across the three platforms, skips bad files and stories', () => {
    put('ig.json', { platform: 'instagram', postedAt: ago(50) });
    put('fb.json', { platform: 'facebook', postedAt: ago(5) });
    put('story.json', { platform: 'instagram', mediaKind: 'story', postedAt: ago(1) });
    writeFileSync(path.join(dir, 'bad.json'), '{nope');
    put('nodate.json', { platform: 'x' });
    expect(readLastPost(dir)?.name).toBe('fb.json');
  });
  it('throws when the folder cannot be read', () => {
    expect(() => readLastPost(path.join(dir, 'missing'))).toThrow();
  });
});

const run = (daysAgo: number, over = {}) => ({ createdAt: new Date(NOW.getTime() - daysAgo * 24 * H).toISOString(), conclusion: 'success', logLine: 'tree-inputs: held 3/8', ...over });
const SKIP = (d: string) => `tree-inputs ${d}: held 8/8 (calendar drafting skipped)`;
const pr = (daysAgo: number, head = 'tree/draft/photo-x') => ({ headRefName: head, createdAt: new Date(NOW.getTime() - daysAgo * 24 * H).toISOString() });

describe('draftingSilence (b)', () => {
  it('fires when two green days opened no tree draft', () => {
    expect(draftingSilence({ runs: [run(1), run(2)], prs: [pr(4), { headRefName: 'fix/other', createdAt: ago(10) }], freeze: '', now: NOW })?.title).toBe(TITLES.drafting);
  });
  it('fires when the log said skipped on both days even though a reel draft opened', () => {
    const runs = [run(1, { logLine: SKIP('2026-12-20') }), run(2, { logLine: SKIP('2026-12-19') })];
    const got = draftingSilence({ runs, prs: [pr(1, 'tree/draft/reel-x')], freeze: '', now: NOW });
    expect(got?.title).toBe(TITLES.drafting);
    expect(got?.body).toContain('calendar drafting skipped');
  });
  it('is quiet when a draft opened on either day and only one day skipped', () => {
    const runs = [run(1, { logLine: SKIP('2026-12-20') }), run(2)];
    expect(draftingSilence({ runs, prs: [pr(2)], freeze: '', now: NOW })).toBeNull();
    expect(draftingSilence({ runs: [run(1), run(2)], prs: [pr(1)], freeze: '', now: NOW })).toBeNull();
  });
  it('leaves a missing or red run to the other alarms, and ignores today', () => {
    expect(draftingSilence({ runs: [run(1)], prs: [], freeze: '', now: NOW })).toBe('unknown');
    expect(draftingSilence({ runs: [run(1), run(2, { conclusion: 'failure' })], prs: [], freeze: '', now: NOW })).toBe('unknown');
    expect(draftingSilence({ runs: [run(0), run(1)], prs: [], freeze: '', now: NOW })).toBe('unknown');
  });
  it('is quiet while frozen', () => {
    expect(draftingSilence({ runs: [run(1), run(2)], prs: [], freeze: 'true', now: NOW })).toBeNull();
  });
});

describe('fetching', () => {
  it('reads the tree-inputs line, and an unreadable log is no line', () => {
    expect(fetchLogLine(1, () => `noise\nprepare\t2026-12-21 tree-inputs 2026-12-21: held 8/8 (calendar drafting skipped)\n`)).toContain('calendar drafting skipped');
    expect(fetchLogLine(1, () => { throw new Error('gone'); })).toBe('');
  });
  it('fetches logs only for the two days that matter', () => {
    const calls: string[][] = [];
    const run = (args: string[]) => {
      calls.push(args);
      if (args[0] === 'run' && args[1] === 'list') return JSON.stringify([0, 1, 2, 3].map((d) => ({ databaseId: 100 + d, createdAt: ago(d * 24), conclusion: 'success' })));
      if (args[0] === 'run') return 'tree-inputs 2026-12-20: held 1/8';
      return '[]';
    };
    const state = fetchDraftState({ run, now: NOW });
    expect(calls.filter((c) => c[1] === 'view').map((c) => c[2])).toEqual(['101', '102']);
    expect(calls[0]).toContain(DRAFT_WORKFLOW);
    expect(state.runs).toHaveLength(4);
  });
});

describe('freezeChangedAt', () => {
  it('reads updated_at, and is 0 when variables cannot be read', () => {
    expect(freezeChangedAt(() => JSON.stringify({ updated_at: '2026-12-21T10:00:00Z' }), 'o/r')).toBe(Date.parse('2026-12-21T10:00:00Z'));
    expect(freezeChangedAt(() => { throw new Error('403'); }, 'o/r')).toBe(0);
  });
});

describe('main', () => {
  let root = '';
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'silence-root-'));
    mkdirSync(path.join(root, 'social', 'posted'), { recursive: true });
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));
  const calls: Array<[string, string, string]> = [];
  const envs: Array<Record<string, string>> = [];
  const upsert = (a: string, t: string, f: string, e: Record<string, string>) => { calls.push([a, t, f]); envs.push(e); return 0; };
  beforeEach(() => { calls.length = 0; envs.length = 0; });

  it('opens the posting alert and closes the rest, with a skip-if-open env', () => {
    writeFileSync(path.join(root, 'social', 'posted', 'a.json'), JSON.stringify({ platform: 'x', postedAt: ago(72) }));
    const code = main({ root, env: {}, now: NOW, alerts: true, upsert, log: () => {}, drafts: () => ({ runs: [run(1), run(2)], prs: [pr(1)] }), freezeAt: () => 0 });
    expect(code).toBe(0);
    expect(calls.map(([a, t]) => `${a}:${t}`)).toEqual([`open:${TITLES.posting}`, `close:${TITLES.drafting}`, `close:${TITLES.broken}`]);
    expect(envs[0].ALERT_IF_OPEN).toBe('skip');
  });
  it('a broken leg touches nothing it could not judge and opens the self alert', () => {
    writeFileSync(path.join(root, 'social', 'posted', 'a.json'), JSON.stringify({ platform: 'x', postedAt: ago(2) }));
    const code = main({ root, env: {}, now: NOW, alerts: true, upsert, log: () => {}, drafts: () => { throw new Error('gh down'); }, freezeAt: () => 0 });
    expect(code).toBe(1);
    expect(calls.map(([a, t]) => `${a}:${t}`)).toEqual([`close:${TITLES.posting}`, `open:${TITLES.broken}`]);
  });
  it('a day with no green run leaves the drafting alert untouched', () => {
    writeFileSync(path.join(root, 'social', 'posted', 'a.json'), JSON.stringify({ platform: 'x', postedAt: ago(2) }));
    main({ root, env: {}, now: NOW, alerts: true, upsert, log: () => {}, drafts: () => ({ runs: [], prs: [] }), freezeAt: () => 0 });
    expect(calls.map(([a, t]) => `${a}:${t}`)).toEqual([`close:${TITLES.posting}`, `close:${TITLES.broken}`]);
  });
  it('changes nothing without --alerts', () => {
    expect(main({ root, env: {}, now: NOW, alerts: false, upsert, log: () => {}, drafts: () => ({ runs: [], prs: [] }), freezeAt: () => 0 })).toBe(0);
    expect(calls).toEqual([]);
  });
});
