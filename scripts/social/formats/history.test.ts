// What the planner remembers of drafts that were refused, tidied away or are still open. GitHub is a fake.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RETIRED_PREFIX, retiredComment } from '../retire-stale-drafts.mjs';
import { dayStories } from './choose.mjs';
import { branchOf, historyOf, readHistory, tidiedAway } from './history.mjs';
import { judgedOnScores, mayTryAgain } from './place.mjs';
import { WEEK, roomFor, roomForPick } from './week.mjs';
import { PARAM_BOUNDS } from '../learning/bounds.mjs';
import { REEL_FORMAT, REEL_HARD_WEEKLY_MAX } from '../lib/reel-lane.mjs';
import { loadStrategyParams } from '../lib/strategy-params.mjs';

type Piece = { kind: string; id: string; date: string; counts: boolean; stories: string[]; pair?: string[]; theme?: string; body?: string; judgedDown?: boolean };
const items = { queue: [], posted: [], failed: [] };
const DAY = '2026-12-17';
const carousel = (over: object = {}) => ({ mediaKind: 'carousel', pieceId: `carousel-opening-nights-${DAY}`, scheduledAt: `${DAY}T17:00:00Z`, body: 'old words', slides: [{ kind: 'cover' }], sources: ['vault-a', 'vault-b'], ...over });
const scores = (hook: number) => ({ critique: { judge: { sig: 'x', scores: { hook, value: 5, voice: 5, specificity: 5, mediaEarnsItsPlace: 5, caption: 5 } } } });
const pr = (state: string, ref = `tree/draft/carousel-opening-nights-${DAY}`) => ({ number: 7, ref, state, date: '2026-12-16' });
const remember = (state: string, { item = carousel(), tidied = false }: { item?: object | null; tidied?: boolean } = {}) =>
  (historyOf({ items, branches: [pr(state)], today: '2026-12-17', readDraft: () => item, tidied: () => tidied } as never) as { pieces: Piece[] }).pieces[0];
const { JUDGE_DIMENSIONS } = await import('../lib/judge-rubric.mjs');
// A fixture pool, not the real archive (#7821): loadPool() reads the untracked
// apps/web/public/content bundle, which publish-content-bundle.test.ts renames
// away for a few seconds, so a parallel run of this file saw ENOENT. The rest
// is day-story logic, which needs no real corpus.
const dayStory = (id: string, interest: number) => ({ id, title: `${id} headline`, lead: 'A lead.', eraId: 'midnights', category: 'milestone', date: { year: 2021, month: 1, day: 7 }, interest });
const pool = { archive: [], posts: [], stories: [dayStory('vault-top', 40), dayStory('vault-next', 30)] };

describe('the history', () => {
  it('the stories of an open, a refused and a tidied draft rest, read from its queue item', () => {
    for (const state of ['OPEN', 'MERGED', 'CLOSED']) expect(remember(state)).toMatchObject({ stories: ['vault-a', 'vault-b'], theme: 'opening-nights', body: 'old words' });
    expect(remember('CLOSED', { item: null })).toMatchObject({ stories: [], theme: 'opening-nights', date: DAY });
  });
  it('so a day story that was refused is not told by another format either', () => {
    const date = '2027-01-07';
    const ctx = (pieces: Piece[]) => ({ ...pool, params: {}, history: { pieces } }) as never;
    const [best] = dayStories(date, ctx([]));
    expect(best.id).toBe('vault-top');
    expect(dayStories(date, ctx([remember('CLOSED', { item: carousel({ sources: [best.id] }) })])).map((s) => s.id)).toEqual(['vault-next']);
  });
  it('the clean-up frees neither the place in the week nor the day; the owner\'s no frees the place', () => {
    const room = (piece: Piece) => roomFor('carousel', DAY, { pieces: [piece] } as never, {});
    expect(room(remember('CLOSED', { tidied: true }))).toBe(0);
    expect(room(remember('CLOSED'))).toBe(1);
    expect(room(remember('OPEN'))).toBe(0);
    const pick = historyOf({ items, branches: [pr('CLOSED', 'tree/draft/story-2026-12-16-red-vs-1989')], today: DAY, tidied: () => true } as never);
    expect(pick.pieces[0]).toMatchObject({ kind: 'story', date: '2026-12-16', pair: ['red', '1989'], counts: true });
    expect(roomForPick(DAY, pick)).toBe(1);
  });
  it('the lower number of strategy-params counts for reels too', () => {
    const room = (reels: object) => roomFor('reel', DAY, { pieces: [] } as never, { reels } as never);
    expect([room({ maxPerPlatformPerWeek: 2 }), room({ maxPerPlatformPerWeek: 7 }), room({ maxPerPlatformPerWeek: 9 }), room({})]).toEqual([2, 7, 7, 7]);
  });
  it('has no reel number of its own below the poster\'s: strategy-params is the one that counts (2026-12-21: a second 4 here)', () => {
    expect(WEEK.reel).toBe(REEL_HARD_WEEKLY_MAX);
    expect(PARAM_BOUNDS['reels.maxPerPlatformPerWeek'].max).toBe(REEL_HARD_WEEKLY_MAX);
    const real = loadStrategyParams();
    expect(roomFor('reel', DAY, { pieces: [] } as never, real)).toBe(real.reels.maxPerPlatformPerWeek);
    expect(REEL_FORMAT.perWeek(real)).toBe(real.reels.maxPerPlatformPerWeek);
  });
  it('tells the judge\'s refusal from the owner\'s', () => {
    const [first] = JUDGE_DIMENSIONS;
    const low = carousel(scores(5));
    (low as unknown as ReturnType<typeof scores>).critique.judge.scores = Object.fromEntries(JUDGE_DIMENSIONS.map((d: string) => [d, d === first ? 3 : 5])) as never;
    expect(remember('CLOSED', { item: low, tidied: true }).judgedDown).toBe(true);
    expect(remember('OPEN', { item: low }).judgedDown).toBe(true);
    // Closed by a person: his no outranks the score.
    expect(remember('CLOSED', { item: low }).judgedDown).toBeUndefined();
    expect(remember('CLOSED', { item: carousel(scores(5)), tidied: true }).judgedDown).toBeUndefined();
  });
  it('a reel counts its drafts, so that a second try is the last', () => {
    const REEL = 'site-era-speak-now-2026-12-16';
    const reel = (...states: string[]) => (historyOf({ items, branches: states.map((state, i) => ({ number: 10 + i, ref: `tree/draft/reel-${REEL}${i ? '-retry' : ''}`, state, date: '2026-12-16' })), today: DAY } as never) as { pieces: Piece[] }).pieces;
    expect(reel('CLOSED')).toMatchObject([{ kind: 'reel', id: REEL, drafts: 1, pr: { number: 10, state: 'CLOSED' } }]);
    // The second try is the same piece: one entry, two drafts.
    expect(reel('CLOSED', 'OPEN')).toMatchObject([{ id: REEL, drafts: 2, pr: { state: 'OPEN' } }]);
    expect(reel('CLOSED', 'CLOSED')).toHaveLength(1);
    expect(branchOf({ mediaKind: 'reel', reelId: REEL }, { retry: true } as never)).toBe(`tree/draft/reel-${REEL}-retry`);
    expect(branchOf({ mediaKind: 'reel', reelId: REEL })).toBe(`tree/draft/reel-${REEL}`);
  });
  it('a reel is tried a second time only when the judge refused it, the clean-up closed it and nobody else did', () => {
    const first = { kind: 'reel', id: 'r', drafts: 1, pr: { number: 3, state: 'CLOSED' } };
    const yes = () => true;
    expect(mayTryAgain(first, yes)).toBe(true);
    expect(mayTryAgain(first, () => false)).toBe(false); // the owner's no, or a hold as a duplicate
    expect(mayTryAgain({ ...first, drafts: 2 }, yes)).toBe(false); // there was a second try already
    expect(mayTryAgain({ ...first, retry: true }, yes)).toBe(false);
    expect(mayTryAgain({ ...first, pr: { number: 3, state: 'OPEN' } }, yes)).toBe(false);
    expect(mayTryAgain({ ...first, pr: { number: 3, state: 'MERGED' } }, yes)).toBe(false);
    expect(mayTryAgain(undefined, yes)).toBe(false);
    expect(mayTryAgain({ kind: 'reel', id: 'r', counts: true }, yes)).toBe(false); // from queue/posted/failed
  });
  it('a duplicate hold or a "speaks as her" hold is no score to try again on', () => {
    const low = (review?: object) => ({ critique: { judge: { sig: 'x', scores: Object.fromEntries(JUDGE_DIMENSIONS.map((d: string) => [d, 3])), ...(review ? { review } : {}) } } });
    expect(judgedOnScores(low())).toBe(true);
    expect(judgedOnScores(low({ sameAsPast: false, speaksAsTaylor: false }))).toBe(true);
    expect(judgedOnScores(low({ duplicateHit: 'x', sameAsPast: null }))).toBe(false);
    expect(judgedOnScores(low({ sameAsPast: true }))).toBe(false);
    expect(judgedOnScores(low({ speaksAsTaylor: true }))).toBe(false);
  });
  it('believes a clean-up only from our own comments', () => {
    const by = (comment: object) => tidiedAway({ number: 7, repo: 'o/r', gh: () => JSON.stringify([{ body: retiredComment('open 49h'), ...comment }]) });
    expect(by({ user: { type: 'Bot' }, author_association: 'NONE' })).toBe(true);
    expect(by({ user: { type: 'User' }, author_association: 'OWNER' })).toBe(true);
    expect(by({ user: { type: 'User' }, author_association: 'NONE' })).toBe(false);
    expect(by({ body: 'reject: not this one', user: { type: 'Bot' } })).toBe(false);
    expect(RETIRED_PREFIX).toBe('retired:');
  });
  it('stops when GitHub does not answer', () => {
    const root = mkdtempSync(join(tmpdir(), 'history-'));
    expect(() => readHistory({ root, today: DAY, reels: [], repo: 'o/r', gh: () => { throw new Error('HTTP 502'); } })).toThrow('502');
    const onlyList = (args: string[]) => { if (args[0] === 'pr') return JSON.stringify([{ number: 7, headRefName: `tree/draft/carousel-opening-nights-${DAY}`, state: 'CLOSED', createdAt: '2026-12-16T09:00:00Z' }]); throw new Error('HTTP 502'); };
    expect(() => readHistory({ root, today: DAY, reels: [], repo: 'o/r', gh: onlyList })).toThrow('502');
  });
});
