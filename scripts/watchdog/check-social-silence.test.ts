import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DRAFT_WORKFLOW, SILENCE_HOURS, TITLES, draftingSilence, fetchDraftState, fetchLogLine, gh, ledgerFreezeChange, main, postingSilence, readFreezeChange, readLastPost } from './check-social-silence.mjs';
// @ts-expect-error plain .mjs module, no type declarations
import { matchAlertTitle } from '../marjorie/lib/alert-router.mjs';
// @ts-expect-error plain .mjs module, no type declarations
import { isFounderFacing } from '../marjorie/lib/alert-notify.mjs';

const NOW = new Date('2026-12-21T14:35:00Z');
const H = 3_600_000;
const ago = (h: number) => new Date(NOW.getTime() - h * H).toISOString();
const last = (hoursAgo: number) => ({ name: 'x.json', ms: NOW.getTime() - hoursAgo * H, platform: 'instagram' });

describe('postingSilence (a)', () => {
  it('fires after 40h and not at exactly 40h', () => {
    expect(SILENCE_HOURS).toBe(40);
    expect(postingSilence({ lastPost: last(40.5), freeze: '', now: NOW })?.title).toBe(TITLES.posting);
    expect(postingSilence({ lastPost: last(40), freeze: '', now: NOW })).toBeNull();
    expect(postingSilence({ lastPost: last(36), freeze: '', now: NOW })).toBeNull();
    expect(postingSilence({ lastPost: last(20), freeze: undefined, now: NOW })).toBeNull();
  });
  it('catches an outage in the blind spot of the 48h daily check (46.5h)', () => {
    expect(postingSilence({ lastPost: last(46.5), freeze: '', now: NOW })).not.toBeNull();
  });
  it('counts silence from the freeze lift, not from a post made before a deliberate freeze', () => {
    const lifted = NOW.getTime() - 2 * H;
    expect(postingSilence({ lastPost: last(72), freeze: 'false', freezeChange: { ms: lifted, known: true }, now: NOW })).toBeNull();
    expect(postingSilence({ lastPost: last(72), freeze: 'false', freezeChange: { ms: NOW.getTime() - 41 * H, known: true }, now: NOW })).not.toBeNull();
  });
  it('still fires when the lift time is unknown, and says the alert may be early', () => {
    const got = postingSilence({ lastPost: last(72), freeze: '', freezeChange: { ms: 0, known: false }, now: NOW });
    expect(got?.body).toContain('could not be read');
    expect(postingSilence({ lastPost: last(72), freeze: '', now: NOW })?.body).not.toContain('could not be read');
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
const pr = (daysAgo: number, head = 'tree/draft/2026-12-20') => ({ headRefName: head, createdAt: new Date(NOW.getTime() - daysAgo * 24 * H).toISOString() });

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
  it('counts only the daily draft branch: a reel or story draft does not hide an empty daily run', () => {
    const prs = [pr(1, 'tree/draft/reel-x-2026-12-20'), pr(2, 'tree/draft/story-2026-12-19-x')];
    expect(draftingSilence({ runs: [run(1), run(2)], prs, freeze: '', now: NOW })?.title).toBe(TITLES.drafting);
    expect(draftingSilence({ runs: [run(1), run(2)], prs: [pr(1, 'tree/draft/2026-12-20')], freeze: '', now: NOW })).toBeNull();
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
  it('makes no verdict when the freeze changed inside the two days, or the change time is unknown', () => {
    const runs = [run(1), run(2)];
    expect(draftingSilence({ runs, prs: [], freeze: '', freezeChange: { ms: Date.parse('2026-12-19T00:00:00Z'), known: true }, now: NOW })).toBe('unknown');
    expect(draftingSilence({ runs, prs: [], freeze: '', freezeChange: { ms: 0, known: false }, now: NOW })).toBe('unknown');
    expect(draftingSilence({ runs, prs: [], freeze: '', freezeChange: { ms: Date.parse('2026-12-18T23:59:00Z'), known: true }, now: NOW })?.title).toBe(TITLES.drafting);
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

describe('freeze change time', () => {
  const LEDGER = '| UTC time | Variable | Change | Reason |\n|---|---|---|---|\n| 2026-12-10T01:00:00.000Z | SOCIAL_FREEZE | (unset) -> true | stop |\n| 2026-12-12T01:00:00.000Z | YOUTUBE_ENABLED | (unset) -> true | x |\n';
  let root = '';
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'silence-ledger-'));
    mkdirSync(path.join(root, 'docs', 'ops'), { recursive: true });
    writeFileSync(path.join(root, 'docs', 'ops', 'switch-ledger.md'), LEDGER);
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));
  const env = { FREEZE_READ_TOKEN: 'pat', GITHUB_REPOSITORY: 'o/r' };

  it('reads the newest SOCIAL_FREEZE row of the ledger only', () => {
    expect(ledgerFreezeChange(LEDGER)).toBe(Date.parse('2026-12-10T01:00:00.000Z'));
    expect(ledgerFreezeChange('')).toBe(0);
  });
  it('takes the later of the ledger and the API, and gives the token to that call only', () => {
    const seen: Array<Record<string, string>> = [];
    const got = readFreezeChange({ env, root, run: (_a: string[], o: { env: Record<string, string> }) => { seen.push(o.env); return JSON.stringify({ updated_at: '2026-12-20T10:00:00Z' }); } });
    expect(got).toEqual({ ms: Date.parse('2026-12-20T10:00:00Z'), known: true });
    expect(seen[0].GH_TOKEN).toBe('pat');
  });
  it('is unknown without the token or when the API refuses, and known-unset on 404', () => {
    expect(readFreezeChange({ env: { GITHUB_REPOSITORY: 'o/r' }, root, run: () => '{}' })).toEqual({ ms: Date.parse('2026-12-10T01:00:00.000Z'), known: false });
    expect(readFreezeChange({ env, root, run: () => { throw new Error('gh api failed: HTTP 403'); } }).known).toBe(false);
    const notFound = () => { throw new Error('gh api failed: HTTP 404: Not Found'); };
    // The ledger row (2026-12-10) is old by the real clock only once 14 days have passed; pin both sides.
    const ledgerMs = Date.parse('2026-12-10T01:00:00.000Z');
    const real = Date.now;
    try {
      Date.now = () => ledgerMs + 3 * 24 * H;
      expect(readFreezeChange({ env, root, run: notFound }).known).toBe(false);
      Date.now = () => ledgerMs + 15 * 24 * H;
      expect(readFreezeChange({ env, root, run: notFound }).known).toBe(true);
    } finally {
      Date.now = real;
    }
    rmSync(path.join(root, 'docs', 'ops', 'switch-ledger.md'));
    expect(readFreezeChange({ env, root, run: notFound })).toEqual({ ms: 0, known: true });
  });
});

describe('gh', () => {
  it('pauses between attempts and keeps the poster token out of the child', () => {
    const paused: number[] = [];
    const envs: Array<Record<string, string>> = [];
    let n = 0;
    const spawn = (_c: string, _a: string[], o: { env: Record<string, string> }) => { envs.push(o.env); n += 1; return n < 3 ? { status: 1, stderr: 'blip' } : { status: 0, stdout: 'ok' }; };
    process.env.FREEZE_READ_TOKEN = 'pat';
    try {
      expect(gh(['run', 'list'], { spawn, pause: (ms: number) => paused.push(ms) })).toBe('ok');
    } finally {
      delete process.env.FREEZE_READ_TOKEN;
    }
    expect(paused).toEqual([5000, 15000]);
    expect(envs.every((e) => !('FREEZE_READ_TOKEN' in e))).toBe(true);
  });
  it('does not retry a 404', () => {
    let n = 0;
    expect(() => gh(['api', 'x'], { spawn: () => { n += 1; return { status: 1, stderr: 'HTTP 404: Not Found' }; }, pause: () => {} })).toThrow(/404/);
    expect(n).toBe(1);
  });
  it('throws after the third failure', () => {
    expect(() => gh(['x'], { spawn: () => ({ status: 1, stderr: 'down' }), pause: () => {} })).toThrow(/down/);
  });
});

describe('routing', () => {
  it.each(Object.values(TITLES))('%s routes to a Marjorie row and still reaches the owner', (title) => {
    expect(matchAlertTitle(title)).toBe('social-silence');
    expect(isFounderFacing(title)).toBe(true);
  });
});

describe('main', () => {
  let root = '';
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'silence-root-'));
    mkdirSync(path.join(root, 'social', 'posted'), { recursive: true });
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));
  const KNOWN = { ms: 0, known: true };
  const calls: Array<[string, string, string]> = [];
  const envs: Array<Record<string, string>> = [];
  const upsert = (a: string, t: string, f: string, e: Record<string, string>) => { calls.push([a, t, f]); envs.push(e); return 0; };
  beforeEach(() => { calls.length = 0; envs.length = 0; });

  it('opens the posting alert and closes the rest, with a skip-if-open env', () => {
    writeFileSync(path.join(root, 'social', 'posted', 'a.json'), JSON.stringify({ platform: 'x', postedAt: ago(72) }));
    const code = main({ root, env: {}, now: NOW, alerts: true, upsert, log: () => {}, drafts: () => ({ runs: [run(1), run(2)], prs: [pr(1)] }), freezeChange: () => KNOWN });
    expect(code).toBe(0);
    expect(calls.map(([a, t]) => `${a}:${t}`)).toEqual([`open:${TITLES.posting}`, `close:${TITLES.drafting}`, `close:${TITLES.broken}`]);
    expect(envs[0].ALERT_IF_OPEN).toBe('skip');
  });
  it('a broken leg touches nothing it could not judge and opens the self alert', () => {
    writeFileSync(path.join(root, 'social', 'posted', 'a.json'), JSON.stringify({ platform: 'x', postedAt: ago(2) }));
    const code = main({ root, env: {}, now: NOW, alerts: true, upsert, log: () => {}, drafts: () => { throw new Error('gh down'); }, freezeChange: () => KNOWN });
    expect(code).toBe(1);
    expect(calls.map(([a, t]) => `${a}:${t}`)).toEqual([`close:${TITLES.posting}`, `open:${TITLES.broken}`]);
  });
  it('a day with no green run leaves the drafting alert untouched', () => {
    writeFileSync(path.join(root, 'social', 'posted', 'a.json'), JSON.stringify({ platform: 'x', postedAt: ago(2) }));
    main({ root, env: {}, now: NOW, alerts: true, upsert, log: () => {}, drafts: () => ({ runs: [], prs: [] }), freezeChange: () => KNOWN });
    expect(calls.map(([a, t]) => `${a}:${t}`)).toEqual([`close:${TITLES.posting}`, `close:${TITLES.broken}`]);
  });
  it('reads the overlay folder additively, and an unreadable lift time opens the self alert', () => {
    writeFileSync(path.join(root, 'social', 'posted', 'a.json'), JSON.stringify({ platform: 'x', postedAt: ago(72) }));
    const extra = path.join(root, 'overlay');
    mkdirSync(extra);
    writeFileSync(path.join(extra, 'b.json'), JSON.stringify({ platform: 'instagram', postedAt: ago(3) }));
    main({ root, env: { SILENCE_EXTRA_POSTED: extra, FREEZE_READ_TOKEN: 'pat' }, now: NOW, alerts: true, upsert, log: () => {}, drafts: () => ({ runs: [], prs: [] }), freezeChange: () => ({ ms: 0, known: false }) });
    expect(calls.map(([a, t]) => `${a}:${t}`)).toEqual([`close:${TITLES.posting}`, `open:${TITLES.broken}`]);
    expect(envs.every((e) => !('FREEZE_READ_TOKEN' in e))).toBe(true);
    calls.length = 0;
    main({ root, env: { SILENCE_EXTRA_POSTED: path.join(root, 'missing') }, now: NOW, alerts: true, upsert, log: () => {}, drafts: () => ({ runs: [], prs: [] }), freezeChange: () => KNOWN });
    expect(calls[0]).toEqual(['open', TITLES.posting, expect.any(String)]);
  });
  it('changes nothing without --alerts', () => {
    expect(main({ root, env: {}, now: NOW, alerts: false, upsert, log: () => {}, drafts: () => ({ runs: [], prs: [] }), freezeChange: () => KNOWN })).toBe(0);
    expect(calls).toEqual([]);
  });
});
