// The Thursday learning loop (docs/decisions.md 2026-12-17): the bounds kept in
// code, what apply writes, what collect reads, and the workflow wiring.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error — plain .mjs module, no type declarations
import { APPLY_FROM, FIRST_RUN, MAX_CHANGES, checkDecisions, compareRejudge, isoWeek, phaseFor } from './bounds.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { addLesson, plan, setParam, updatePriorities, vetoReasonsFrom } from './apply.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { blindSet, buildWeekly, groupsBlock, piecesOf, siteBlock, socialVisits, weekWindowFor } from './collect.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { renderBestWorst, renderScorecard } from './scorecard.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { parseLessons } from '../lib/lessons.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { validateStrategyParams } from '../lib/strategy-params.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { checkRoutineWorkflows } from '../../check-routine-workflows.mjs';

const ROOT = path.resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(path.join(ROOT, p), 'utf8').replace(/\r\n/g, '\n');
const PARAMS = JSON.parse(read('social/strategy-params.json'));
const LESSONS = read('social/lessons.md');
const NOW = Date.parse('2027-01-07T14:07:00Z');
const WEEK = '2027-W01';
const scores = (s: number[]) => ({ onVoice: s[0], specific: s[1], formula: s[2], notEmbarrassed: s[3] });
const ctx = (over = {}) => ({ nowMs: NOW, week: WEEK, params: PARAMS, mix: null, blindIds: ['a-ig', 'b-ig'], vetoReasons: ['too salesy'], ...over });
const base = { kind: 'param', field: 'reels.maxPerPlatformPerWeek', value: 5, moves: 'pieces.views', checkOn: '2027-01-21', why: 'more reels reached more people' };
const decide = (changes: object[], over = {}) => checkDecisions({ week: WEEK, summary: 'ok', changes, ...over }, ctx());

describe('the dated switch', () => {
  it('does nothing before the first Thursday, reports until APPLY_FROM, then applies', () => {
    expect(FIRST_RUN).toBe('2026-12-31');
    expect(APPLY_FROM).toBe('2027-01-07');
    expect(phaseFor(Date.parse('2026-12-24T14:07:00Z'), 'schedule')).toBe('off');
    expect(phaseFor(Date.parse('2026-12-24T14:07:00Z'), 'workflow_dispatch')).toBe('report');
    expect(phaseFor(Date.parse('2026-12-31T14:07:00Z'), 'schedule')).toBe('report');
    expect(phaseFor(Date.parse('2027-01-06T23:59:59Z'), 'schedule')).toBe('report');
    expect(phaseFor(Date.parse('2027-01-07T00:00:00Z'), 'schedule')).toBe('apply');
  });
  it('labels the week by ISO week', () => {
    expect(isoWeek(Date.parse('2026-12-31T14:07:00Z'))).toBe('2026-W53');
    expect(isoWeek(NOW)).toBe('2027-W01');
    expect(isoWeek(Date.parse('2026-12-17T14:07:00Z'))).toBe('2026-W51');
  });
});

describe('bounds kept in code', () => {
  it('accepts a change inside its range and weekly step', () => {
    expect(decide([base]).accepted).toHaveLength(1);
  });
  it('refuses a step too big, a field that is a switch, and a value past the ceiling', () => {
    expect(decide([{ ...base, value: 7 }]).refused[0].reason).toMatch(/at most 1/);
    expect(decide([{ ...base, field: 'media.allowedKinds', value: ['photo'] }]).refused[0].reason).toMatch(/not one Thursday may move/);
    expect(decide([{ ...base, field: 'carousels.maxPerPlatformPerWeek', value: 3 }]).refused[0].reason).toMatch(/outside/);
  });
  it(`refuses the whole file over ${MAX_CHANGES} changes, for the wrong week, or over 3 tickets`, () => {
    const four = ['photo', 'reel', 'carousel', 'story'].map((mediaKind) => ({ ...base, kind: 'channel-count', platform: 'instagram', mediaKind, value: 1 }));
    expect(decide(four).problems[0]).toMatch(/at most 3/);
    expect(decide(four).accepted).toHaveLength(0);
    expect(decide([base], { week: '2026-W53' }).problems[0]).toMatch(/not this week/);
    const t = { title: 'x', body: 'y' };
    expect(decide([], { tickets: [t, t, t, t] }).problems[0]).toMatch(/build tickets/);
  });
  it('never adds or drops a channel', () => {
    const count = { ...base, kind: 'channel-count', mediaKind: 'photo' };
    expect(decide([{ ...count, platform: 'x', value: 0 }]).refused[0].reason).toMatch(/from 1 to 7/);
    expect(decide([{ ...count, platform: 'tiktok', value: 2 }]).refused[0].reason).toMatch(/not a channel/);
    expect(decide([{ ...count, mediaKind: 'reel', platform: 'instagram', value: 5 }]).refused[0].reason).toMatch(/from 0 to 4/);
  });
  it('nudges the mix only while Sunday says not enough data', () => {
    const nudge = { ...base, kind: 'mix-nudge', from: 'site-cut', to: 'clue-file' };
    expect(checkDecisions({ week: WEEK, summary: 's', changes: [nudge] }, ctx({ mix: { outcome: 'changed' } })).refused[0].reason).toMatch(/mix is its call/);
    expect(checkDecisions({ week: WEEK, summary: 's', changes: [nudge] }, ctx({ mix: { outcome: 'not enough data' } })).accepted).toHaveLength(1);
  });
  it('takes a quote only word for word from an owner veto, one change per field, and checks one to six weeks ahead', () => {
    const lesson = { ...base, kind: 'lesson', title: 'Say less', soI: 'Cut the pitch.', evidence: 'two vetoes', quote: 'too salesy!' };
    expect(decide([lesson]).refused[0].reason).toMatch(/word for word/);
    expect(decide([{ ...lesson, quote: 'too salesy' }]).accepted).toHaveLength(1);
    expect(decide([base, { ...base, value: 3 }]).refused[0].reason).toMatch(/second param/);
    expect(decide([{ ...base, checkOn: '2027-01-08' }]).refused[0].reason).toMatch(/one to six weeks/);
  });
  it('re-judges only pieces of the blind set', () => {
    expect(decide([], { rejudge: [{ id: 'elsewhere', scores: scores([4, 4, 4, 4]) }] }).problems[0]).toMatch(/blind set/);
    expect(decide([], { rejudge: [{ id: 'a-ig', scores: scores([4, 4, 4, 4]) }] }).problems).toEqual([]);
  });
  it('counts a flipped verdict or a gap of 2 as a disagreement', () => {
    const r = compareRejudge([{ id: 'a', scores: scores([5, 4, 4, 4]) }, { id: 'b', scores: scores([3, 4, 4, 4]) }, { id: 'c', scores: scores([5, 5, 5, 5]) }], { a: scores([4, 4, 4, 4]), b: scores([4, 4, 4, 4]), c: scores([5, 3, 5, 5]) });
    expect(r.compared).toBe(3);
    expect(r.disagreements.map((d: { id: string }) => d.id)).toEqual(['b', 'c']);
    expect(r.disagreements[1].apart[0]).toEqual({ dimension: 'specific', fable: 5, opus: 3 });
  });
});

describe('apply', () => {
  it('adds a lesson on top and keeps the ledger and its comment as they were', () => {
    const { text, id } = addLesson(LESSONS, { title: 'Lead with the photo', soI: 'Do it.', youSaid: '"x"', evidence: 'e', date: '2027-01-07' });
    const at = LESSONS.search(/^### L\d+ — /m);
    expect(text.startsWith(LESSONS.slice(0, at))).toBe(true);
    expect(text.endsWith(LESSONS.slice(at))).toBe(true);
    expect(parseLessons(text).active[0]).toMatchObject({ id, title: 'Lead with the photo', status: 'active' });
  });
  it('writes a param with the reason first and the file still valid', () => {
    const next = setParam(PARAMS, base, { date: '2027-01-07', week: WEEK });
    expect(next.reels.maxPerPlatformPerWeek).toBe(5);
    expect(next.reels.why.startsWith('2027-01-07 (Thursday review 2027-W01): maxPerPlatformPerWeek 4 → 5.')).toBe(true);
    expect(validateStrategyParams(next)).toEqual([]);
    expect(setParam(PARAMS, { field: 'openers.bannedOpeners', value: ['so'], why: 'w' }, { date: 'd', week: WEEK }).openers.bannedOpeners.at(-1)).toBe('so');
  });
  it('keeps the checks still due and records each new one', () => {
    const p = updatePriorities({ checks: [{ checkOn: '2027-01-01' }, { checkOn: '2027-02-01' }] }, [{ kind: 'channel-count', platform: 'x', mediaKind: 'photo', value: 5, moves: 'visits.x', checkOn: '2027-01-21' }], { week: WEEK, date: '2027-01-07' });
    expect(p.channelCounts).toEqual({ x: { photo: 5 } });
    expect(p.checks.map((c: { checkOn: string }) => c.checkOn)).toEqual(['2027-02-01', '2027-01-21']);
  });
  it('plans only the four allowed paths, a lesson per disagreement and one calibration ticket', () => {
    const decisions = { week: WEEK, summary: 'one change', changes: [base], tickets: [{ title: 'Count clicks per piece', body: 'Why: no per-piece visits.' }], rejudge: [{ id: 'a-ig', scores: scores([2, 4, 4, 4]), lesson: { title: 'Stay first person', soI: 'Keep the fan voice.' } }] };
    const result = plan({ decisions, blind: { pieces: [{ id: 'a-ig' }] }, nowMs: NOW, opusById: { 'a-ig': scores([4, 4, 4, 4]) }, vetoReasons: [], runUrl: 'https://example.invalid/run' });
    expect(Object.keys(result.files).sort()).toEqual(['social/learning/log/2027-W01.json', 'social/learning/priorities.json', 'social/lessons.md', 'social/strategy-params.json']);
    expect(parseLessons(result.files['social/lessons.md']).active[0].title).toBe('Stay first person');
    expect(result.issues.map((i: { title: string }) => i.title)).toEqual(['Thursday learning: Count clicks per piece', 'Thursday learning: judge calibration 2027-W01 (1 of 1 differ)']);
  });
  it('plans nothing when the file breaks a bound as a whole', () => {
    const result = plan({ decisions: { week: '2020-W01', summary: 's' }, blind: { pieces: [] }, nowMs: NOW, opusById: {}, vetoReasons: [] });
    expect(result.files).toEqual({});
    expect(result.log.problems.length).toBeGreaterThan(0);
  });
  it('reads only owner veto reasons as quotable', () => {
    expect(vetoReasonsFrom([{ action: 'reject', reason: 'no' }, { action: 'approve', reason: 'yes' }, { action: 'reject', reason: 'none given' }])).toEqual(['no']);
  });
  it('writes nothing in the report-only weeks', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'thursday-'));
    writeFileSync(path.join(dir, 'd.json'), JSON.stringify({ week: '2026-W53', summary: 's', changes: [{ ...base, checkOn: '2027-01-14' }] }));
    writeFileSync(path.join(dir, 'b.json'), JSON.stringify({ pieces: [] }));
    const before = read('social/strategy-params.json');
    const out = execFileSync('node', ['scripts/social/learning/apply.mjs', '--decisions', path.join(dir, 'd.json'), '--blind', path.join(dir, 'b.json'), '--now', '2026-12-31T14:07:00Z'], { cwd: ROOT, encoding: 'utf8', env: { ...process.env, GITHUB_OUTPUT: path.join(dir, 'out'), GITHUB_STEP_SUMMARY: '', GITHUB_EVENT_NAME: 'schedule' } });
    expect(out).toContain('report only, nothing written');
    expect(out).toContain('accepted param');
    expect(read('social/strategy-params.json')).toBe(before);
    expect(readFileSync(path.join(dir, 'out'), 'utf8')).toContain('phase=report');
  });
});

describe('collect', () => {
  const w = weekWindowFor(Date.parse('2026-12-31T14:07:00Z'));
  it('takes the seven whole days before the Thursday', () => {
    expect([w.start, w.end]).toEqual(['2026-12-24T00:00:00.000Z', '2026-12-31T00:00:00.000Z']);
  });
  it('counts visits by channel when the counter records one, and falls back to a total when it does not', () => {
    const old = socialVisits({ rows: [{ campaign: 'thread', pageviews: 3 }, { campaign: 'launch', pageviews: 2 }], note: 'n' });
    expect(old).toMatchObject({ total: 5, byChannel: null, byFamily: { thread: 3, launch: 2 } });
    expect(old.note).toMatch(/not split by channel/);
    const fresh = socialVisits({ rows: [{ campaign: 'thread', channel: 'instagram', pageviews: 3 }, { campaign: 'thread', utm_source: 'myspace', pageviews: 1 }, { campaign: 'launch:facebook', pageviews: 2 }], note: 'n' });
    expect(fresh.byChannel).toEqual({ instagram: 3, other: 1, facebook: 2 });
    expect(socialVisits({ rows: null, note: 'no creds' })).toMatchObject({ total: null, byChannel: null, note: 'no creds' });
  });
  it('sums search referrers and says when traffic is missing', () => {
    expect(siteBlock({ visitors: 9, pageviews: 20, topReferrers: [{ referrer: 'www.google.com', pageviews: 4 }, { referrer: 'instagram.com', pageviews: 3 }, { referrer: 'duckduckgo.com', pageviews: 1 }] }).searchPageviews).toBe(5);
    expect(siteBlock(null, 'no token')).toMatchObject({ visitors: null, searchPageviews: null, note: 'no token' });
  });
  it('shows no data, never zero, when the PC sent no group counts', () => {
    expect(groupsBlock([], w)).toMatchObject({ offered: null, days: 0 });
    expect(groupsBlock([{ date: '2026-12-26', offered: 4, pressed: 2, removals: 0, warnings: 0 }, { date: '2026-12-31', offered: 9 }], w)).toMatchObject({ offered: 4, pressed: 2, days: 1 });
  });
  it('keeps the numbers of the week with null for a number not given', () => {
    const rows = piecesOf([{ platform: 'instagram', postId: '1', postedAt: '2026-12-25T10:00:00Z', views: 80, reach: 60 }, { platform: 'instagram', postId: '2', postedAt: '2026-12-20T10:00:00Z', views: 5 }], [{ platform: 'instagram', platformPostId: '1', url: 'https://u', mediaKind: 'reel' }], w);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ url: 'https://u', mediaKind: 'reel', views: 80, follows: null });
  });
  it('builds the blind set without the judge scores, one piece per campaign, at most 10', () => {
    const posted = Array.from({ length: 14 }, (_, i) => ({ id: `p${i}`, item: { platform: 'instagram', campaign: `c${i % 12}`, body: 'b', postedAt: `2026-12-${String(17 + (i % 12)).padStart(2, '0')}T10:00:00Z`, critique: { judge: { scores: scores([4, 4, 4, 4]) } } } }));
    const set = blindSet(posted, Date.parse('2026-12-31T14:07:00Z'));
    expect(set).toHaveLength(10);
    expect(new Set(set.map((p: { id: string }) => p.id)).size).toBe(10);
    expect(JSON.stringify(set)).not.toMatch(/critique|scores|onVoice/);
  });
  it('writes the weekly schema', () => {
    const weekly = buildWeekly({ nowMs: Date.parse('2026-12-31T14:07:00Z'), growth: null, visits: null, records: [], posted: [], pipeline: null, groups: [] });
    expect(Object.keys(weekly)).toEqual(['_readme', 'schema', 'week', 'window', 'generatedAt', 'visits', 'site', 'posts', 'followers', 'pieces', 'pipeline', 'pipelineNote', 'groups', 'warnings']);
    expect(weekly.week).toBe('2026-W53');
    const text = renderScorecard(weekly);
    expect(text).toContain('Site visits from social: **not measured**');
    expect(text).toContain('Groups: no data');
    expect(renderBestWorst(weekly)).toBe('');
  });
});

describe('workflow wiring', () => {
  const wf = read('.github/workflows/routine-fable-thursday-learning.yml');
  const job = (name: string) => {
    const start = wf.indexOf(`\n  ${name}:\n`);
    const next = wf.slice(start + 1).search(/\n {2}[a-z]+:\n/);
    return next === -1 ? wf.slice(start) : wf.slice(start, start + 1 + next);
  };
  it('runs Thursdays with collect, scorecard, run and apply, and passes the routine checker', () => {
    expect(wf).toContain('cron: "7 14 * * 4"');
    for (const name of ['when', 'collect', 'scorecard', 'run', 'apply']) expect(wf).toContain(`\n  ${name}:\n`);
    expect(checkRoutineWorkflows({ '.github/workflows/routine-fable-thursday-learning.yml': wf }).problems).toEqual([]);
    expect(read('.github/workflows/bot-failure-triage.yml')).toContain('      - routine-fable-thursday-learning\n');
  });
  it('posts the scorecard from the numbers alone, on the weekly brief webhook, in the main-only environment', () => {
    const s = job('scorecard');
    expect(s).toContain('needs: collect\n');
    expect(s).toContain('environment: social-brief');
    expect(s).toContain('SOCIAL_APPROVAL_WEBHOOK_URL: ${{ secrets.DISCORD_SOCIAL_CHANNEL_WEBHOOK_URL }}');
  });
  it('gives the agent no write tool and no token, on a switchable Fable model, with a cap', () => {
    const r = job('run');
    expect(r).toContain("model: ${{ inputs.model || 'claude-fable-5-2' }}");
    expect(wf).toContain('- claude-fable-5\n');
    expect(r).toContain('disallowed_tools: "Write Edit NotebookEdit Task"');
    expect(r).toContain('max_budget_usd: 12');
    expect(r).not.toMatch(/SOCIAL_POSTER_PAT|checkout_token_secret/);
  });
  it('applies from main, stages only the three allowed paths, and only in the apply phase', () => {
    const a = job('apply');
    expect(a).toContain('ref: main');
    expect(a).toContain('paths: social/lessons.md social/strategy-params.json social/learning\n');
    expect(a.match(/if: steps\.apply\.outputs\.phase == 'apply'/g)?.length).toBe(3);
    expect(read('docs/agents/runner-prompts/fable-thursday-learning.md')).toContain('.scratch/out/thursday-decisions.json');
  });
});
