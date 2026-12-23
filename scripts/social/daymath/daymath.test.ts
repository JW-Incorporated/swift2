// Day Math (docs/social/day-math.md): the count, its checks, the chooser against the real archive with a fake
// renderer, and its place in the format planner. GitHub is not asked.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { ROOT } from '../../lib/generated-content.mjs';
import { BOOL_SWITCHES, validate } from '../../ops/set-switch.mjs';
import { briefOf } from '../captions/brief.mjs';
import { captionFaults } from '../captions/gate.mjs';
import { checkCarouselDraft, isWarningFinding } from '../check-drafts.mjs';
import { loadPool } from '../formats/choose.mjs';
import { BETWEEN_WEEKDAY, DAY_MATH_SWITCH, MILESTONES, MIN_APART, dayMathBriefs, dayMathOn, pairsOn, roomForDayMath, sinceOn } from '../formats/daymath.mjs';
import { branchOf, fromBranch, fromItem } from '../formats/history.mjs';
import { makeDue, placesDue } from '../formats/make.mjs';
import { weekday } from '../formats/week.mjs';
import { carouselFactIssues } from '../lib/carousel-facts.mjs';
import { slideLines, validateCarouselItem } from '../lib/carousel-item.mjs';
import { carouselFormat } from '../lib/carousel-lane.mjs';
import { archive as fixture, carouselItem } from '../lib/carousel-test-item.ts';
import { DAY_MATH, countOf, dayMathIssues, isDayMath, spanOf } from '../lib/day-math.mjs';
import { LANE_SWITCHES } from '../lib/made-by.mjs';
import { loadStrategyParams } from '../lib/strategy-params.mjs';
import { BAR } from '../planner/formats/on-this-day.mjs';
import { addDays, weekOf } from '../planner/plan.mjs';
import { buildDayMath } from './build.mjs';
import { dayMathPage } from './page.mjs';

type Slide = { kind: string; eraId: string; title: string; kicker?: string; note?: string; story?: string; days?: number; from?: string; to?: string };
type Item = Record<string, unknown> & { pieceId: string; slides: Slide[]; body: string; media: string[]; sources: string[]; scheduledAt: string; expiresAt?: string; timing: string };
type Piece = { kind: string; id: string; date: string; counts: boolean; stories: string[]; theme?: string };
type Story = { id: string; interest: number; relatedIds: string[]; date: { year: number; month: number; day: number } };
type Brief = { pieceId: string; facts: { story: string }[]; body: string; scheduledAt: string; expiresAt?: string; until: string; campaign: string };

beforeEach(() => {
  for (const name of Object.values(LANE_SWITCHES)) vi.stubEnv(name, 'true');
});
afterEach(() => vi.unstubAllEnvs());

let drawn = 0;
const render = async (slides: object[]) => slides.map(() => Buffer.from(`counted picture ${(drawn += 1)}`));
const stories = fixture();
const since = (over: object = {}) => buildDayMath({ pieceId: 'carousel-daymath-2021-05-30', facts: [{ story: 'vault-c', note: true }], body: '3,000 days. the calendar and i are not on speaking terms.', scheduledAt: '2021-05-30T13:00:00.000Z', ...over } as never, { archive: stories, render } as never) as Promise<{ item: Item; pictures: Buffer[] }>;
const between = (over: object = {}) => buildDayMath({ pieceId: 'carousel-daymath-2026-12-29', facts: [{ story: 'vault-b' }, { story: 'vault-c' }], body: 'the math between these two comes to 1,460 days.', scheduledAt: '2026-12-29T17:00:00.000Z', ...over } as never, { archive: stories, render } as never) as Promise<{ item: Item; pictures: Buffer[] }>;
const withSlide = (item: Item, i: number, change: object) => ({ ...item, slides: item.slides.map((s, n) => (n === i ? { ...s, ...change } : s)) });

describe('the count', () => {
  const day = (year: number, month: number, d: number) => ({ year, month, day: d });
  it('counts whole years and months first, and the days that are left', () => {
    expect(spanOf(day(2007, 11, 7), day(2027, 1, 6))).toEqual({ years: 19, months: 1, days: 30 });
    expect(spanOf(day(2024, 1, 31), day(2024, 3, 1))).toEqual({ years: 0, months: 1, days: 1 }); // January 31 plus a month is February 29
    expect(spanOf(day(2020, 2, 29), day(2021, 2, 28))).toEqual({ years: 1, months: 0, days: 0 }); // a leap day has its year on February 28
    expect(spanOf(day(2020, 2, 29), day(2021, 3, 1))).toEqual({ years: 1, months: 0, days: 1 });
  });
  it('says the count to the day a post goes out, and between two stories', () => {
    const [, b, c] = stories;
    expect(countOf(c, '2021-05-30')).toEqual({ days: 3000, today: true, from: 'vault-c', to: '2021-05-30', words: { cover: '3,000 days ago today', kicker: 'March 13, 2013 to May 30, 2021', title: '3,000 days', note: 'That is 8 years, 2 months and 17 days. Counted day by day from the date in our archive.' } });
    expect(countOf(b, c)).toMatchObject({ days: 1460, today: false, from: 'vault-b', to: 'vault-c', words: { cover: '1,460 days apart', kicker: 'March 14, 2009 to March 13, 2013', note: 'That is 3 years, 11 months and 27 days. Counted day by day from the dates in our archive.' } });
  });
  it('adds the thirteen only when it divides the count', () => {
    expect(countOf(stories[2], '2018-08-23')!.words.note).toBe('That is 5 years, 5 months and 10 days. Counted day by day from the date in our archive. And 1,989 is 13 × 153.');
    expect(countOf(stories[2], '2013-03-26')!.words.note).not.toContain('13 ×'); // thirteen days are thirteen days
  });
  it('makes no count without two exact days in the right order', () => {
    const [monthOnly, b, c] = stories;
    expect(countOf(monthOnly, c)).toBeNull();
    expect(countOf(c, b)).toBeNull();
    expect(countOf(c, '2013-03-13')).toBeNull();
    expect(countOf(c, '2021-02-30')).toBeNull();
    expect(countOf({ ...b, kind: 'live' }, c)).toBeNull(); // a live item carries the day it was seen
  });
});

describe('the piece', () => {
  it('one story and its day: cover, story, count, end, dated to the end of that day', async () => {
    const { item, pictures } = await since();
    expect(slideLines(item as never)).toEqual([
      '1. Day Math | 3,000 days ago today',
      '2. March 13, 2013 | The Red Tour opens in Omaha | A sold-out crowd got 17 songs.',
      '3. March 13, 2013 to May 30, 2021 | 3,000 days | That is 8 years, 2 months and 17 days. Counted day by day from the date in our archive.',
      '4. The small details are the good part.',
    ]);
    expect([item.mediaKind, item.timing, item.expiresAt, item.sources, pictures.length]).toEqual(['carousel', 'dated', '2021-05-31T00:00:00.000Z', ['vault-c'], 4]);
    expect([validateCarouselItem(item), carouselFactIssues(item as never, stories as never), isDayMath(item)]).toEqual([[], [], true]);
  });
  it('two stories: five slides, evergreen, in the era of each', async () => {
    const { item } = await between();
    expect(item.slides.map((s) => [s.kind, s.eraId])).toEqual([['cover', 'fearless'], ['fact', 'fearless'], ['fact', 'red'], ['count', 'red'], ['end', 'red']]);
    expect([item.timing, item.expiresAt, item.slides[3].days, item.slides.at(-1)!.note]).toEqual(['evergreen', undefined, 1460, 'These stories, with their sources, are in our archive.']);
    expect([validateCarouselItem(item), carouselFactIssues(item as never, stories as never)]).toEqual([[], []]);
  });
  it('is refused with a story that has no exact day, a second one that is earlier, or three', async () => {
    await expect(since({ facts: [{ story: 'vault-a' }] })).rejects.toThrow('exact day');
    await expect(between({ facts: [{ story: 'vault-c' }, { story: 'vault-b' }] })).rejects.toThrow('a count needs');
    await expect(between({ facts: [{ story: 'vault-b' }, { story: 'vault-c' }, { story: 'vault-d' }] })).rejects.toThrow('a count needs');
  });
  it('a count nobody computed cannot pass: every word of it is made again', async () => {
    const { item } = await since();
    const issues = (changed: object) => carouselFactIssues(changed as never, stories as never).join(' | ');
    expect(issues(withSlide(item, 2, { days: 2999 }))).toContain('the count is 3000 days, not 2999');
    expect(issues(withSlide(item, 2, { title: '3,001 days' }))).toContain('its title must read "3,000 days"');
    expect(issues(withSlide(item, 2, { note: 'That is nine years.' }))).toContain('its note must read');
    expect(issues(withSlide(item, 2, { to: '2021-05-31' }))).toContain('the count must run from vault-c to 2021-05-30');
    expect(issues(withSlide(item, 0, { title: '3,000 days ago' }))).toContain('the cover: it must read "Day Math" and "3,000 days ago today"');
    expect(issues(withSlide(item, 0, { note: 'She planned it.' }))).toContain('the cover');
  });
  it('"today" is only true on its day: a later day, a longer life or no end date is refused', async () => {
    const { item } = await since();
    expect(dayMathIssues({ ...item, scheduledAt: '2021-05-31T13:00:00.000Z', expiresAt: '2021-06-01T00:00:00.000Z' }, [stories[2]]).join(' ')).toContain('the count is 3001 days');
    expect(dayMathIssues({ ...item, expiresAt: '2021-05-31T04:00:00.000Z' }, [stories[2]]).join(' ')).toContain('must be dated and end by 2021-05-31T00:00:00.000Z');
    expect(dayMathIssues({ ...item, timing: 'evergreen', expiresAt: undefined }, [stories[2]]).join(' ')).toContain('must be dated');
  });
  it('a story whose date was corrected after the approval is not sent', async () => {
    const { item } = await since();
    const corrected = stories.map((s) => (s.id === 'vault-c' ? { ...s, date: { ...s.date!, day: 14 } } : s));
    await expect(carouselFormat({ archive: async () => corrected } as never).load(item as never)).rejects.toThrow(/a story changed after the approval: .*the date must read "March 14, 2013".*the count is 2999 days, not 3000/);
  });
  it('the caption may say the count, with a name of its story, and no other number', async () => {
    const { item } = await since();
    const issues = (body: string) => carouselFactIssues({ ...item, body } as never, stories as never);
    expect(issues('3,000 days since omaha and it feels like a week')).toEqual([]);
    expect(issues('8 years, 2 months and 17 days since omaha')).toEqual([]);
    expect(issues('4,000 days since omaha')).toContain('the caption: the number 4000 is in none of the stories');
    // Without a count nothing changes for a carousel: the number of another story is still refused.
    expect(carouselFactIssues(carouselItem({ body: '3,000 days since omaha' }) as never, stories as never).join(' ')).toContain('the number 3000 is in none of the stories');
  });
  it('the shape: a count stands once, right before the end, and only then four slides are enough', async () => {
    const { item } = await since();
    const { item: five } = await between();
    expect(validateCarouselItem({ ...item, slides: item.slides.map((s) => (s.kind === 'count' ? { ...s, days: 0 } : s)) }).join(' ')).toContain('a "count" needs days');
    const moved = { ...five, slides: [five.slides[0], five.slides[3], five.slides[1], five.slides[2], five.slides[4]] };
    expect(validateCarouselItem(moved).join(' ')).toContain('one "count" right before the end');
    const four = carouselItem();
    const short = { ...four, slides: [...four.slides.slice(0, 3), four.slides[4]], media: four.media.slice(0, 4), altText: [...four.altText.slice(0, 3), four.altText[4]], sources: four.sources.slice(0, 2) };
    expect(validateCarouselItem(short).join(' ')).toContain('slides: 5 to 8 are required.');
  });
  it('draws only the words it was given, the era and the site', async () => {
    const { item } = await between();
    for (const index of item.slides.keys()) {
      const text = dayMathPage(item.slides as never, index).replace(/<style>[\s\S]*?<\/style>|<svg[\s\S]*?<\/svg>|<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/[“”]/g, '"').replace(/’/g, "'");
      const slide = item.slides[index];
      const given = [slide.kicker, slide.title, slide.note, 'Long Live', 'Fan-made · longlivets.com', 'longlivets.com', 'Fearless', 'Red', '·', 'to'].filter(Boolean).join(' ');
      for (const word of text.split(/\s+/).filter(Boolean)) expect(given, `slide ${index + 1}: "${word}"`).toContain(word);
    }
  });
});

describe('the chooser, on the real archive', async () => {
  const real = loadStrategyParams(ROOT);
  const params = (perWeek: number) => ({ ...real, media: { ...real.media, allowedKinds: ['photo', 'reel', 'carousel', 'story'] }, carousels: { ...real.carousels, maxPerPlatformPerWeek: perWeek } });
  const pool = { ...(await loadPool()), posts: [] };
  const ctx = (pieces: Piece[] = [], perWeek = 2) => ({ ...pool, params: params(perWeek), history: { pieces } }) as never;
  const piece = (over: Partial<Piece>): Piece => ({ kind: 'carousel', id: 'x', date: '2027-01-04', counts: true, stories: [], ...over });
  const iso = ({ year, month, day }: Story['date']) => `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const good = (pool.stories as Story[]).filter((s) => s.interest >= BAR).sort((a, b) => b.interest - a.interest);
  const year = Array.from({ length: 365 }, (_, i) => addDays('2027-01-04', i));
  const items = { queue: [], posted: [], failed: [] };

  it('a story is offered on the day it is a milestone number of days old, and on no other', () => {
    const story = good[0];
    const date = addDays(iso(story.date), 3000);
    const picks = sinceOn(date, ctx()) as { stories: Story[]; count: { days: number } }[];
    expect(picks.map((p) => [p.stories[0].id, p.count.days])).toContainEqual([story.id, 3000]);
    expect((sinceOn(addDays(date, 1), ctx()) as { stories: Story[] }[]).map((p) => p.stories[0].id)).not.toContain(story.id);
    for (const day of year) for (const pick of sinceOn(day, ctx()) as { stories: Story[]; count: { days: number } }[]) expect(MILESTONES).toContain(pick.count.days);
  });
  it('leaves out a story that was told in the last 60 days, in any format', () => {
    const date = addDays(iso(good[0].date), 3000);
    const told = ctx([piece({ kind: 'story', date: addDays(date, -20), stories: [good[0].id] })]);
    expect((sinceOn(date, told) as { stories: Story[] }[]).map((p) => p.stories[0].id)).not.toContain(good[0].id);
  });
  it('two linked stories come on a Tuesday without a milestone in the rest of its week, far enough apart, and rest a year', () => {
    const tuesdays = year.filter((d) => weekday(d) === BETWEEN_WEEKDAY && !Array.from({ length: 6 }, (_, i) => addDays(d, i)).some((day) => sinceOn(day, ctx()).length));
    const [first] = dayMathBriefs(tuesdays[0], ctx()) as unknown as Brief[];
    expect([first.campaign, first.facts.length, first.expiresAt]).toEqual(['daymath:between', 2, undefined]);
    for (const pair of pairsOn(tuesdays[0], ctx()) as { stories: Story[]; count: { days: number } }[]) {
      expect(pair.count.days).toBeGreaterThanOrEqual(MIN_APART);
      expect(pair.stories[0].relatedIds.includes(pair.stories[1].id) || pair.stories[1].relatedIds.includes(pair.stories[0].id)).toBe(true);
    }
    expect(dayMathBriefs(addDays(tuesdays[0], 1), ctx())).toEqual([]); // a Wednesday without a milestone
    const told = ctx([piece({ theme: DAY_MATH, date: addDays(tuesdays[0], -200), stories: first.facts.map((f) => f.story) })]);
    for (const pair of pairsOn(tuesdays[0], told) as { stories: Story[] }[]) for (const s of pair.stories) expect(first.facts.map((f) => f.story)).not.toContain(s.id);
  });
  it('a year of it: one draft a week at most, a better day later in the week wins, and it does not run dry', () => {
    const pieces: Piece[] = [];
    for (const day of year) {
      const [brief] = dayMathBriefs(day, ctx(pieces)) as unknown as Brief[];
      if (!brief) continue;
      const mine = (sinceOn(day, ctx(pieces)) as { score: number }[])[0];
      if (mine) for (let later = addDays(day, 1); weekOf(later) === weekOf(day); later = addDays(later, 1)) expect((sinceOn(later, ctx(pieces)) as { score: number }[])[0]?.score ?? 0, `${day} against ${later}`).toBeLessThanOrEqual(mine.score);
      expect(brief.pieceId).toBe(`carousel-daymath-${day}`);
      pieces.push(piece({ id: brief.pieceId, theme: DAY_MATH, date: day, stories: brief.facts.map((f) => f.story) }));
    }
    expect(new Set(pieces.map((p) => weekOf(p.date))).size).toBe(pieces.length);
    expect(pieces.length).toBeGreaterThanOrEqual(12);
  });
  it('is a carousel for the poster: it needs room under its number and leaves the week its own carousel', () => {
    const [mon, sat] = ['2027-01-04', '2027-01-09'];
    const themed = piece({ theme: 'opening-nights', date: '2027-01-07' });
    const room = (date: string, pieces: Piece[], perWeek: number) => roomForDayMath(date, { pieces } as never, params(perWeek) as never);
    expect([room(mon, [], 1), room(sat, [], 1), room(sat, [themed], 1)]).toEqual([0, 1, 0]); // with one a week: only a place the week's carousel left empty
    expect([room(mon, [], 2), room(mon, [themed], 2), room(sat, [themed], 2)]).toEqual([1, 1, 1]);
    expect(room(mon, [], 9)).toBe(1); // the poster never takes more than two
    expect(room(sat, [piece({ theme: DAY_MATH, date: mon, counts: false })], 2)).toBe(0); // one draft a week, also a refused one
    expect(room(sat, [themed, piece({ id: 'y', theme: 'record-book', date: '2027-01-08' })], 2)).toBe(0);
  });
  it('its draft is remembered as a carousel with the theme "daymath"', async () => {
    const { item } = await since();
    expect(branchOf(item as never)).toBe('tree/draft/carousel-daymath-2021-05-30');
    expect(fromBranch({ ref: 'tree/draft/carousel-daymath-2021-05-30', date: '2021-05-29' })).toMatchObject({ kind: 'carousel', theme: DAY_MATH, date: '2021-05-30' });
    expect(fromItem(item as never)).toMatchObject({ kind: 'carousel', theme: DAY_MATH, stories: ['vault-c'] });
  });

  const folder = () => mkdtempSync(join(tmpdir(), 'daymath-'));
  const milestone = year.find((d) => weekday(d) === 3 && dayMathBriefs(d, ctx()).length > 0)!; // a Wednesday
  const run = (over: object = {}) => {
    const today = addDays(milestone, -1);
    return makeDue({ root: folder(), out: folder(), today, now: Date.parse(`${today}T09:17:00Z`), params: params(2), items, pool, history: { pieces: [] as Piece[] }, render, log: () => {}, ...over } as never) as Promise<{ made: Item[]; dropped: { name: string }[] }>;
  };
  const maths = (made: Item[]) => made.filter((i) => i.pieceId.startsWith('carousel-daymath-'));

  it('the planner makes none while its switch is off, or is only nearly "true"', async () => {
    expect(maths((await run()).made)).toEqual([]);
    vi.stubEnv(DAY_MATH_SWITCH, 'TRUE');
    expect([dayMathOn(), maths((await run()).made)]).toEqual([false, []]);
  });
  it('with the switch on, the planner makes it the day before, checked like any carousel', async () => {
    vi.stubEnv(DAY_MATH_SWITCH, 'true');
    const { made, dropped } = await run();
    expect(dropped.filter((d) => d.name.startsWith('carousel-daymath-'))).toEqual([]);
    const [item] = maths(made);
    expect([item.pieceId, item.madeBy, item.timing, item.scheduledAt]).toEqual([`carousel-daymath-${milestone}`, 'planner', 'dated', `${milestone}T13:00:00.000Z`]);
    expect(MILESTONES).toContain(item.slides.at(-2)!.days);
    // Two days before is too early: the clean-up would close the draft before its day.
    expect(maths((await run({ today: addDays(milestone, -2), now: Date.parse(`${addDays(milestone, -2)}T09:17:00Z`) })).made)).toEqual([]);
  });
  it('not without the carousel lane, and not without room under the number the poster holds to', async () => {
    vi.stubEnv(DAY_MATH_SWITCH, 'true');
    expect(maths((await run({ params: params(1) })).made)).toEqual([]);
    vi.stubEnv('SOCIAL_CAROUSEL_ENABLED', 'false');
    expect(maths((await run()).made)).toEqual([]);
  });
  it('the week keeps its own carousel when a Day Math piece came first', () => {
    vi.stubEnv(DAY_MATH_SWITCH, 'true');
    const carousels = (pieces: Piece[]) => (placesDue({ today: '2027-01-06', now: Date.parse('2027-01-06T09:17:00Z'), params: params(2), pool, history: { pieces }, log: () => {} } as never) as { kind: string; briefs: () => unknown[] }[]).filter((p) => p.kind === 'carousel').flatMap((p) => p.briefs()).length;
    expect(carousels([piece({ theme: DAY_MATH, date: '2027-01-05' })])).toBe(carousels([]));
    expect(carousels([])).toBeGreaterThan(0);
    expect(carousels([piece({ theme: 'opening-nights', date: '2027-01-05' })])).toBe(0);
  });
  it('a rehearsal shows one without any switch', async () => {
    expect(maths((await run({ rehearse: true, params: real })).made)).toHaveLength(1);
  });
  it('every piece of a year passes the real draft check, stand-in caption included', async () => {
    const root = folder();
    const seen = new Set<string>();
    for (const day of year) {
      for (const brief of dayMathBriefs(day, ctx(), { alone: true }) as unknown as Brief[]) {
        const key = `${brief.campaign} ${brief.facts.map((f) => f.story).join(' ')}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const { item, pictures } = await buildDayMath(brief as never, { archive: pool.archive, render } as never);
        for (const [i, media] of (item.media as string[]).entries()) {
          mkdirSync(join(root, 'apps/web/public', media, '..'), { recursive: true });
          writeFileSync(join(root, 'apps/web/public', media), pictures[i]);
        }
        const findings = await checkCarouselDraft({ file: `social/queue/${item.pieceId}.json`, data: { ...item, madeBy: 'planner' } }, { allQueue: [], allFailed: [], params: params(2), root, archive: pool.archive, now: Date.parse(`${addDays(day, -1)}T09:17:00Z`) } as never);
        expect(findings.filter((f: string) => !isWarningFinding(f)), `${day} ${key}`).toEqual([]);
      }
    }
    expect(seen.size).toBeGreaterThan(20);
  });
  it('the caption writer is given the count with each story, and may stand a line on it', async () => {
    const story = good[0];
    const day = addDays(iso(story.date), 3000);
    const { item } = await buildDayMath({ pieceId: `carousel-daymath-${day}`, facts: [{ story: story.id }], body: 'x', scheduledAt: `${day}T13:00:00.000Z` } as never, { archive: pool.archive, render } as never);
    const brief = await briefOf(item as never, { archive: pool.archive, page: async () => null } as never) as { shown: string; sources: { text: string }[]; screen: string[] };
    expect(brief.shown).toContain('counts days');
    expect(brief.sources[0].text).toMatch(/\nDay count \(made by code from the stored dates, not by a person\): 3,000 days, from .+ until .+\. That is \d+ years/);
    const faults = await captionFaults({ lines: [{ text: 'no way that was 3,000 days ago', from: '3,000 days' }] } as never, { brief, archive: pool.archive, now: Date.parse(`${day}T09:00:00Z`) } as never);
    expect(faults.filter((f: string) => /number|passage|states something|never sees/.test(f))).toEqual([]);
    const wrong = await captionFaults({ lines: [{ text: 'no way that was 4,000 days ago', from: '3,000 days' }] } as never, { brief, archive: pool.archive, now: Date.parse(`${day}T09:00:00Z`) } as never);
    expect(wrong.join(' ')).toContain('the number "4000" is in none of the stories');
  });
});

describe('the switch', () => {
  it('is on the allowlist both ways, and the workflow hands it to the planner', () => {
    expect(BOOL_SWITCHES.has(DAY_MATH_SWITCH)).toBe(true);
    expect([validate(DAY_MATH_SWITCH, 'true', 'the owner said yes'), validate(DAY_MATH_SWITCH, 'false', 'off')]).toEqual([null, null]);
    const file = parse(readFileSync(join(ROOT, '.github/workflows/social-format-planner.yml'), 'utf8'));
    expect(file.env[DAY_MATH_SWITCH]).toBe('${{ vars.SOCIAL_DAY_MATH_ENABLED }}');
  });
});
