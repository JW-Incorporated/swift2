// One outcome alarm per format: 0 drafted or 0 published in the window it owes (check-format-output.mjs).
// The state it is written against, 2026-12-21: photo posts silent for three days, no story ever published,
// 11 video-format drafts and one post, and nothing told the owner.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EVENT_WORKFLOW, FORMATS, LOOK_BACK_DAYS, SELF_REPORTED, TITLES, fetchState, formatOfBranch, formatOfRecord, formatVerdict, main, readPosted, switchedOnAt } from './check-format-output.mjs';
import { QUIET_DAYS as FORMAT_PLANNER_QUIET } from './check-format-planner.mjs';
import { verdictMarker } from '../social/lib/judge-verdict.mjs';
import { QUIET_DAYS as REEL_PLANNER_QUIET } from './check-reel-planner.mjs';
// @ts-expect-error plain .mjs module, no type declarations
import { matchAlertTitle } from '../marjorie/lib/alert-router.mjs';
// @ts-expect-error plain .mjs module, no type declarations
import { isFounderFacing } from '../marjorie/lib/alert-notify.mjs';

const NOW = new Date('2026-12-22T14:35:00Z');
const DAY = 86_400_000;
const ago = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString();
const ON = { SOCIAL_FREEZE: 'false', SOCIAL_VIDEO_ENABLED: 'true', SOCIAL_CAROUSEL_ENABLED: 'true', SOCIAL_STORIES_ENABLED: 'true', SOCIAL_FORMAT_PLANNER_ENABLED: 'true', SOCIAL_REEL_PLANNER_ENABLED: 'true' };
const PARAMS = { media: { allowedKinds: ['photo', 'reel', 'carousel', 'story'] } };
const LEDGER = ['SOCIAL_VIDEO_ENABLED', 'SOCIAL_CAROUSEL_ENABLED', 'SOCIAL_STORIES_ENABLED', 'SOCIAL_FORMAT_PLANNER_ENABLED', 'SOCIAL_REEL_PLANNER_ENABLED'].map((name) => `| ${ago(30)} | ${name} | (unset) -> true | owner |`).join('\n');
const pr = (headRefName: string, days: number, state = 'MERGED') => ({ headRefName, createdAt: ago(days), state });
const post = (format: string, days: number, piece = `${format}-${days}`) => ({ format, piece, ms: NOW.getTime() - days * DAY });
type Given = { prs?: ReturnType<typeof pr>[]; posted?: ReturnType<typeof post>[]; eventRuns?: { createdAt: string; conclusion: string; declined?: boolean }[]; env?: Record<string, string>; ledger?: string; freezeChange?: { ms: number; known: boolean } };
const verdict = (format: string, given: Given = {}) => formatVerdict(format, { prs: [], posted: [], eventRuns: [], env: ON, params: PARAMS, ledger: LEDGER, freezeChange: { ms: 0, known: true }, now: NOW, ...given });

describe('which format a branch or a record is', () => {
  it('sorts every draft branch the lanes open', () => {
    expect(formatOfBranch('tree/draft/2026-12-19')).toBe('photo');
    expect(formatOfBranch('tree/draft/2026-12-17-r2')).toBe('photo');
    expect(formatOfBranch('tree/draft/2026-12-15-redraft')).toBe('photo');
    expect(formatOfBranch('tree/draft/2026-12-18-event-7882')).toBe('news');
    expect(formatOfBranch('tree/draft/reel-blank-spaces-rel-gyllenhaal-2026-12-21')).toBe('reel');
    expect(formatOfBranch('tree/draft/carousel-record-book-2026-12-17')).toBe('carousel');
    expect(formatOfBranch('tree/draft/story-2026-12-20-1989-vs-lover')).toBe('story');
    expect(formatOfBranch('tree/inbox/2026-12-15')).toBeNull();
    expect(formatOfBranch(undefined)).toBeNull();
  });
  it('sorts every posted record', () => {
    expect(formatOfRecord({ mediaKind: 'reel' })).toBe('reel');
    expect(formatOfRecord({ mediaKind: 'carousel' })).toBe('carousel');
    expect(formatOfRecord({ mediaKind: 'story' })).toBe('story');
    expect(formatOfRecord({ mediaKind: 'photo', extraSlot: 'news' })).toBe('news');
    expect(formatOfRecord({ mediaKind: 'photo' })).toBe('photo');
    expect(formatOfRecord({})).toBe('photo');
  });
  it('keeps the drafting windows of the planners, so there is one number for each', () => {
    expect(FORMATS.story.draftDays).toBe(FORMAT_PLANNER_QUIET.story);
    expect(FORMATS.carousel.draftDays).toBe(FORMAT_PLANNER_QUIET.carousel);
    expect(FORMATS.reel.draftDays).toBe(REEL_PLANNER_QUIET);
    for (const spec of Object.values(FORMATS)) expect(LOOK_BACK_DAYS).toBeGreaterThan(Math.max(spec.draftDays, spec.postDays));
  });
});

describe('formatVerdict', () => {
  it('every draftable format alarms on 0 drafted and on 0 published, each in its own window', () => {
    for (const format of ['photo', 'reel', 'carousel', 'story']) {
      const { draftDays, postDays } = FORMATS[format as keyof typeof FORMATS];
      const branch = { photo: 'tree/draft/2026-12-01', reel: 'tree/draft/reel-a', carousel: 'tree/draft/carousel-a', story: 'tree/draft/story-a' }[format] as string;
      expect(verdict(format, { prs: [pr(branch, draftDays - 0.5)], posted: [post(format, postDays - 0.5)] }).state, format).toBe('clear');
      const noDraft = verdict(format, { prs: [pr(branch, draftDays + 0.5)], posted: [post(format, postDays - 0.5)] });
      expect(noDraft.state, format).toBe('problem');
      expect(noDraft.lines, format).toEqual([expect.stringContaining(`0 drafted in the last ${draftDays} days`)]);
      const noPost = verdict(format, { prs: [pr(branch, draftDays - 0.5)], posted: [post(format, postDays + 0.5)] });
      expect(noPost.lines, format).toEqual([expect.stringContaining(`0 published in the last ${postDays} days`)]);
      expect(verdict(format).lines, format).toHaveLength(2);
    }
  });

  it('2026-12-21 as it was: reels drafted but only one out, stories never out, photos silent', () => {
    const prs = [pr('tree/draft/2026-12-19', 3.1, 'CLOSED'), pr('tree/draft/reel-a', 7, 'CLOSED'), pr('tree/draft/reel-b', 5, 'MERGED'), pr('tree/draft/reel-c', 2, 'CLOSED'), pr('tree/draft/reel-d', 1, 'OPEN'), pr('tree/draft/story-a', 7, 'CLOSED'), pr('tree/draft/story-b', 3, 'CLOSED')];
    const posted = [post('photo', 4.6), post('reel', 3.8)];
    const photo = verdict('photo', { prs, posted });
    expect(photo.lines.map((l) => l.split('. ')[0])).toEqual(['0 drafted in the last 3 days', '0 published in the last 3 days']);
    expect(verdict('reel', { prs, posted })).toMatchObject({ state: 'clear', funnel: 'The last 15 days: 4 drafted (1 merged, 2 closed unmerged, 1 open), 1 published.' });
    const story = verdict('story', { prs, posted });
    expect(story.lines.map((l) => l.split('. ')[0])).toEqual(['0 published in the last 7 days']);
    expect(story.body).toContain('**Stories**');
    expect(story.body).toContain('2 drafted (0 merged, 2 closed unmerged, 0 open), 0 published');
    expect(story.body).toContain("read the judge's comment");
  });

  it('a reel that keeps being drafted and never posts is a fault after its week', () => {
    const prs = [1, 2, 3, 4, 5].map((d) => pr(`tree/draft/reel-${d}`, d, 'CLOSED'));
    expect(verdict('reel', { prs, posted: [post('reel', 7.2)] }).lines).toEqual([expect.stringContaining('0 published in the last 7 days')]);
  });

  it('two records of one piece are one piece, and another format never hides a silent one', () => {
    const posted = [post('reel', 1, 'r1'), post('reel', 1, 'r1'), post('news', 0.5), post('story', 20)];
    expect(verdict('photo', { prs: [pr('tree/draft/2026-12-21', 1)], posted }).lines).toEqual([expect.stringContaining('0 published in the last 3 days')]);
    expect(verdict('reel', { prs: [pr('tree/draft/reel-a', 1)], posted }).funnel).toContain('1 published');
  });

  it('news owes a draft only when a story was handed over, and a post only when a draft had its two days', () => {
    expect(verdict('news').state).toBe('clear');
    const asked = [{ createdAt: ago(3), conclusion: 'success' }];
    expect(verdict('news', { eventRuns: asked }).lines).toEqual([expect.stringContaining('0 drafted in the last 7 days')]);
    expect(verdict('news', { eventRuns: [{ createdAt: ago(0.5), conclusion: 'success' }] }).state).toBe('clear'); // handed over today
    expect(verdict('news', { eventRuns: [{ createdAt: ago(3), conclusion: 'failure' }] }).state).toBe('clear'); // a red run has its own alarm
    // A week in which Tree declined every story he was handed: each run ended green, and no draft is owed.
    const declines = [6, 5, 4, 3, 2, 1.5].map((days) => ({ createdAt: ago(days), conclusion: 'success', declined: true }));
    expect(verdict('news', { eventRuns: declines })).toMatchObject({ state: 'clear', lines: [] });
    expect(verdict('news', { eventRuns: [...declines, { createdAt: ago(2), conclusion: 'success', declined: false }] }).lines).toEqual([expect.stringContaining('0 drafted in the last 7 days')]);
    const drafted = [pr('tree/draft/2026-12-19-event-7900', 3)];
    expect(verdict('news', { eventRuns: asked, prs: drafted }).lines).toEqual([expect.stringContaining('0 published in the last 7 days')]);
    expect(verdict('news', { eventRuns: asked, prs: drafted, posted: [post('news', 2.9)] }).state).toBe('clear');
    expect(verdict('news', { eventRuns: asked, prs: [pr('tree/draft/2026-12-21-event-7957', 1)] }).state).toBe('clear'); // too young to have posted
  });

  it('owes nothing while frozen, while its lane is off, or before it was on for a whole window', () => {
    expect(verdict('story', { env: { ...ON, SOCIAL_FREEZE: 'true' } }).state).toBe('off');
    expect(verdict('photo', { env: { ...ON, SOCIAL_FREEZE: 'true' } }).state).toBe('off');
    expect(verdict('story', { env: { ...ON, SOCIAL_STORIES_ENABLED: 'false' } }).state).toBe('off');
    expect(verdict('reel', { env: { ...ON, SOCIAL_REEL_PLANNER_ENABLED: '' } }).state).toBe('off');
    expect(verdict('reel', { env: { ...ON, SOCIAL_VIDEO_ENABLED: 'false' } }).state).toBe('off');
    // The planner of swipe posts and stories is not the reels' switch: the series opens reel drafts without it.
    expect(verdict('reel', { env: { ...ON, SOCIAL_FORMAT_PLANNER_ENABLED: 'false' } }).lines).toHaveLength(2);
    expect(FORMATS.reel.switches).toEqual(['SOCIAL_REEL_PLANNER_ENABLED', 'SOCIAL_VIDEO_ENABLED']);
    expect(verdict('story', { env: { ...ON, SOCIAL_FORMAT_PLANNER_ENABLED: 'false' } }).state).toBe('off');
    expect(verdict('carousel', { env: { ...ON, SOCIAL_FORMAT_PLANNER_ENABLED: 'false' } }).state).toBe('off');
    expect(formatVerdict('reel', { prs: [], posted: [], env: ON, params: { media: { allowedKinds: ['photo'] } }, ledger: LEDGER, now: NOW }).state).toBe('off');
    const since = (days: number) => `| ${ago(days)} | SOCIAL_CAROUSEL_ENABLED | false -> true | owner |`;
    expect(verdict('carousel', { ledger: since(8) }).state).toBe('clear'); // on for 8 days: neither 9 nor 14 are over
    expect(verdict('carousel', { ledger: since(10) }).lines).toEqual([expect.stringContaining('0 drafted in the last 9 days')]);
    expect(verdict('carousel', { ledger: since(15) }).lines).toHaveLength(2);
    expect(verdict('photo', { ledger: '' }).lines).toHaveLength(2); // photos have no switch: always owed
  });

  it('a freeze lifted inside a window is not silence: the verdict is not made', () => {
    const lifted = { ms: NOW.getTime() - 2 * DAY, known: true };
    expect(verdict('photo', { freezeChange: lifted }).state).toBe('unknown');
    expect(verdict('photo', { freezeChange: { ms: NOW.getTime() - 5 * DAY, known: true } }).state).toBe('problem');
    expect(verdict('story', { freezeChange: { ms: NOW.getTime() - 6 * DAY, known: true }, posted: [] }).lines.map((l) => l.split('. ')[0])).toEqual(['0 drafted in the last 5 days']);
    expect(verdict('photo', { freezeChange: { ms: 0, known: false } }).body).toContain('could not be read');
    expect(verdict('photo').body).not.toContain('could not be read');
  });
});

describe('switchedOnAt, readPosted, fetchState', () => {
  it('takes the newest "-> true" row of the named switches only', () => {
    const ledger = '| 2026-12-14T15:45:13.378Z | SOCIAL_VIDEO_ENABLED | (unset) -> true | a |\n| 2026-12-16T00:00:00.000Z | SOCIAL_VIDEO_ENABLED | true -> false | b |\n| 2026-12-18T00:00:00.000Z | SOCIAL_VIDEO_ENABLED | false -> true | c |\n| 2026-12-20T00:00:00.000Z | OTHER | false -> true | d |';
    expect(switchedOnAt(ledger, ['SOCIAL_VIDEO_ENABLED'])).toBe(Date.parse('2026-12-18T00:00:00.000Z'));
    expect(switchedOnAt(ledger, [])).toBe(0);
    expect(switchedOnAt('', ['SOCIAL_VIDEO_ENABLED'])).toBe(0);
  });
  it('asks GitHub for the draft PRs of the look-back and the event runs, and refuses anything but lists', () => {
    const asked: string[][] = [];
    const run = (args: string[]) => { asked.push(args); return args[0] === 'pr' ? JSON.stringify([pr('tree/draft/reel-a', 1)]) : '[]'; };
    expect(fetchState({ run, now: NOW }).prs).toHaveLength(1);
    expect(asked[0]).toEqual(expect.arrayContaining(['--state', 'all', '--search', 'head:tree/draft/ created:>=2026-12-07']));
    expect(asked[1]).toEqual(expect.arrayContaining(['--workflow', EVENT_WORKFLOW]));
    expect(() => fetchState({ run: () => '{}', now: NOW })).toThrow('no list');
  });
  it('reads the judge\'s last word on each draft for the funnel, and goes on without it when that cannot be read', () => {
    const asked: string[] = [];
    // Only the judge's own comments count, and of those the last pass.
    const marker = (ok: boolean) => verdictMarker(1, [{ file: 'social/queue/a.json', ok, holds: ok ? [] : ['peer:engaging'], why: ok ? '' : 'x' }]);
    const answers = () => [{ user: { login: 'someone' }, created_at: ago(0.5), body: marker(true) }, { user: { login: 'github-actions[bot]' }, created_at: ago(1), body: marker(false) }];
    const run = (fail: boolean) => (args: string[]) => {
      if (args[0] !== 'api') return args[0] === 'pr' ? JSON.stringify([{ ...pr('tree/draft/reel-a', 1, 'OPEN'), number: 8010 }, { ...pr('tree/draft/else', 1), number: 1 }]) : '[]';
      asked.push(args[1]);
      if (fail) throw new Error('gh api failed: HTTP 502\nmore');
      return JSON.stringify(answers());
    };
    const state = fetchState({ run: run(false), now: NOW, repo: 'o/r', log: () => {} });
    expect(state.verdicts).toEqual([{ pr: 8010, file: 'social/queue/a.json', ok: false, holds: ['peer:engaging'], why: 'x' }]);
    // One call per draft it has listed already, and none for a branch of no lane.
    expect(asked).toEqual(['repos/o/r/issues/8010/comments?per_page=100']);
    const reel = verdict('reel', { ...state, posted: [{ ...post('reel', 1, 'r'), platform: 'tiktok' }, { ...post('reel', 1, 'r'), platform: 'instagram' }] });
    expect(reel.detail).toEqual([
      'Pieces published, by platform: Instagram 1, Facebook 0, TikTok 1, YouTube 0.',
      'Judge and peer review: 1 of these drafts judged, 0 passed, 1 held in whole or in part.',
      'Held on (drafts per check): peer review: engaging 1.',
      "Open with a hold as the judge's last word, so they will not post as they stand: #8010.",
    ]);
    const said: string[] = [];
    const without = fetchState({ run: run(true), now: NOW, repo: 'o/r', log: (line: string) => said.push(line) });
    expect(without).toMatchObject({ prs: [{ number: 8010 }, { number: 1 }], verdicts: null });
    expect(said).toEqual(["format-output: the judge's verdicts were not read (gh api failed: HTTP 502); the funnel goes without them"]);
    expect(verdict('reel', without).detail.at(-1)).toBe('What the judge decided could not be read this time.');
    expect(fetchState({ run: run(false), now: NOW, repo: '', log: () => {} }).verdicts).toBeNull();
  });
  it('a post on TikTok or YouTube is shown under the funnel and is not what the alarm counts', () => {
    const only = (platform: string) => [{ ...post('reel', 1, 'r'), platform }];
    const prs = [pr('tree/draft/reel-a', 1)];
    for (const platform of ['tiktok', 'youtube']) {
      const v = verdict('reel', { prs, posted: only(platform) });
      expect(v.lines).toEqual([expect.stringContaining('0 published in the last 7 days')]);
      expect(v.body).toContain(`\n\n- ${v.detail[0]}\n\nThis alert closes itself`);
      expect(v.detail[0]).toMatch(platform === 'tiktok' ? /TikTok 1, YouTube 0/ : /TikTok 0, YouTube 1/);
    }
    expect(verdict('reel', { prs, posted: only('instagram') })).toMatchObject({ state: 'clear', body: '' });
  });
  it('tells a run that declined from one that owed a draft, by Tree\'s own comment on the intake issue after the run began', () => {
    const title = (n: number) => `Tree event draft · intake #${n}`;
    const runs = [
      { createdAt: ago(3), conclusion: 'success', displayTitle: title(7900) }, // declined after it began
      { createdAt: ago(2), conclusion: 'success', displayTitle: title(7901) }, // drafted, or lost: no decline
      { createdAt: ago(1), conclusion: 'success', displayTitle: title(7902) }, // an old decline, then run again
      { createdAt: ago(1), conclusion: 'success', displayTitle: title(7903) }, // a stranger wrote the words
      { createdAt: ago(1), conclusion: 'failure', displayTitle: title(7904) },
      { createdAt: ago(1), conclusion: 'success', displayTitle: 'Tree event draft' },
      { createdAt: ago(20), conclusion: 'success', displayTitle: title(7800) }, // before the look-back: not asked about
    ];
    const decline = (days: number, association = 'MEMBER') => ({ body: 'tree: declined for social — not about her', created_at: ago(days), user: { login: 'someone' }, author_association: association });
    const comments: Record<string, object[]> = { 7900: [decline(2.9)], 7901: [{ ...decline(1.9), body: 'looks good' }], 7902: [decline(5)], 7903: [decline(0.9, 'NONE')] };
    const asked: string[] = [];
    const run = (args: string[]) => {
      if (args[0] === 'pr') return '[]';
      if (args[0] === 'run') return JSON.stringify(runs);
      const issue = /issues\/(\d+)\/comments/.exec(args[1])![1];
      asked.push(args[1]);
      return JSON.stringify(comments[issue] ?? []);
    };
    const { eventRuns } = fetchState({ run, now: NOW, repo: 'o/r' });
    expect(eventRuns.map((r: { declined: boolean }) => r.declined)).toEqual([true, false, false, false, false, false, false]);
    expect(asked).toEqual([7900, 7901, 7902, 7903].map((n) => `repos/o/r/issues/${n}/comments?per_page=100`));
    expect(verdict('news', { eventRuns: eventRuns.slice(0, 1) }).state).toBe('clear');
    expect(() => fetchState({ run: (args: string[]) => (args[0] === 'api' ? '{}' : run(args)), now: NOW, repo: 'o/r' })).toThrow('no comments for intake #7900');
  });
});

describe('main', () => {
  let root = '';
  const calls: string[] = [];
  const envs: Record<string, string>[] = [];
  const upsert = (action: string, title: string, _file: string, env: Record<string, string>) => { calls.push(`${action}:${title}`); envs.push(env); return 0; };
  const put = (dir: string, name: string, record: object) => { mkdirSync(dir, { recursive: true }); writeFileSync(path.join(dir, name), JSON.stringify(record)); };
  beforeEach(() => {
    root = mkdtempSync(path.join(tmpdir(), 'format-output-'));
    calls.length = 0;
    envs.length = 0;
    mkdirSync(path.join(root, 'social', 'posted'), { recursive: true });
    mkdirSync(path.join(root, 'docs', 'ops'), { recursive: true });
    writeFileSync(path.join(root, 'docs', 'ops', 'switch-ledger.md'), LEDGER);
    writeFileSync(path.join(root, 'social', 'strategy-params.json'), JSON.stringify(PARAMS));
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));
  const fresh = [pr('tree/draft/2026-12-21', 1), pr('tree/draft/reel-a', 1), pr('tree/draft/carousel-a', 1), pr('tree/draft/story-a', 1)];
  const go = (over: object = {}) => main({ root, env: { ...ON, FREEZE_READ_TOKEN: 'pat' }, now: NOW, alerts: true, upsert, log: () => {}, state: () => ({ prs: fresh, eventRuns: [] }), freezeChange: () => ({ ms: 0, known: true }), ...over });

  it('opens one alert per silent format, closes the others and the one about itself, and never hands on the token', () => {
    const posted = path.join(root, 'social', 'posted');
    put(posted, 'a-ig.json', { platform: 'instagram', mediaKind: 'photo', campaign: 'a', postedAt: ago(1) });
    put(posted, 'r--instagram.json', { platform: 'instagram', mediaKind: 'reel', reelId: 'r', postedAt: ago(2) });
    put(posted, 'c--instagram.json', { platform: 'instagram', mediaKind: 'carousel', pieceId: 'c', postedAt: ago(2) });
    put(posted, 'yt.json', { platform: 'youtube', mediaKind: 'story', postedAt: ago(1) });
    put(posted, 'torn.json', {});
    expect(go()).toBe(0);
    expect(calls).toEqual([`close:${TITLES.photo}`, `close:${TITLES.news}`, `close:${TITLES.reel}`, `close:${TITLES.carousel}`, `open:${TITLES.story}`, `close:${TITLES.broken}`]);
    expect(envs[4].ALERT_MENTION_FOUNDER).toBe('1');
    // A standing alert is not commented again every day, as with the silence alarms.
    expect(envs.every((e) => e.ALERT_IF_OPEN === 'skip')).toBe(true);
    expect(envs.every((e) => !('FREEZE_READ_TOKEN' in e))).toBe(true);
    // The daily log is where the funnel stands when nothing is wrong: a line per format, with its platforms.
    const said: string[] = [];
    go({ log: (line: string) => said.push(line) });
    expect(said.find((line) => line.startsWith('format-output: reel clear'))).toContain('1 published. Pieces published, by platform: Instagram 1, Facebook 0, TikTok 0, YouTube 0.');
  });
  it('counts a post that is only on the ledger overlay', () => {
    const extra = path.join(root, 'overlay');
    put(extra, 's--instagram.json', { platform: 'instagram', mediaKind: 'story', postedAt: ago(1) });
    go({ env: { ...ON, SILENCE_EXTRA_POSTED: extra } });
    expect(calls).toContain(`close:${TITLES.story}`);
    calls.length = 0;
    go({ env: { ...ON, SILENCE_EXTRA_POSTED: path.join(root, 'missing') } });
    expect(calls).toContain(`open:${TITLES.story}`);
    expect(readPosted(extra).get('s--instagram.json')).toMatchObject({ format: 'story', platform: 'instagram' });
  });
  it('what it cannot read touches no format alert, opens the one about itself and fails', () => {
    // It says so itself and tells the workflow step it did, so that step does not open the same title again.
    expect(go({ state: () => { throw new Error('gh down'); } })).toBe(SELF_REPORTED);
    expect(calls).toEqual([`open:${TITLES.broken}`]);
    // When even that alert could not be written, the step has to: an ordinary failure.
    expect(go({ state: () => { throw new Error('gh down'); }, upsert: () => 1 })).toBe(1);
    // An alert of a format that could not be written is a failure too, and no word about the check itself.
    expect(go({ upsert: (action: string, title: string) => (title === TITLES.story ? 1 : 0) })).toBe(1);
  });
  it('a verdict that cannot be made leaves that alert alone, and without --alerts nothing is opened', () => {
    go({ freezeChange: () => ({ ms: NOW.getTime() - DAY, known: true }) });
    expect(calls).toEqual([`close:${TITLES.news}`, `close:${TITLES.broken}`]);
    calls.length = 0;
    expect(go({ alerts: false })).toBe(0);
    expect(calls).toEqual([]);
  });
});

describe('the route to the owner', () => {
  it.each(Object.values(TITLES))('%s has a Marjorie row and still reaches the owner', (title) => {
    expect(matchAlertTitle(title)).toBe('social-silence');
    expect(isFounderFacing(title)).toBe(true);
  });
  it('watchdog.yml runs it daily with every switch it reads, after the step that leaves the ledger overlay', () => {
    const yml = readFileSync(path.join(__dirname, '..', '..', '.github', 'workflows', 'watchdog.yml'), 'utf8');
    const at = yml.indexOf('- name: Format output alarm');
    const step = yml.slice(at).split('\n\n')[0];
    expect(at).toBeGreaterThan(yml.indexOf('- name: Social silence alarms'));
    expect(step).toContain('node scripts/watchdog/check-format-output.mjs --alerts');
    expect(step).toContain('SILENCE_EXTRA_POSTED="$RUNNER_TEMP/social-silence-ledger/social/posted"');
    expect(step).toContain(`SELF_TITLE="${TITLES.broken}"`);
    // Exit SELF_REPORTED fails the step without a second alert; anything else opens it once and never comments on a standing one.
    expect(step).toContain(`if [ "$CODE" -eq ${SELF_REPORTED} ]; then exit 1; fi`);
    expect(step).toContain('ALERT_IF_OPEN=skip scripts/watchdog/upsert-alert.sh open "$SELF_TITLE"');
    expect(step.indexOf(`-eq ${SELF_REPORTED} ]`)).toBeLessThan(step.indexOf('upsert-alert.sh open'));
    const switches = new Set(Object.values(FORMATS).flatMap((f) => f.switches));
    for (const name of ['SOCIAL_FREEZE', 'FREEZE_READ_TOKEN', ...switches]) expect(step, name).toContain(`${name}: \${{`);
  });
});
