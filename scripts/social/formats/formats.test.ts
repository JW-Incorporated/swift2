// The planner of stories and carousels against the real archive, with a fake renderer. GitHub is a fake too.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { pathToFileURL } from 'node:url';
import { ROOT } from '../../lib/generated-content.mjs';
import { SEED_ROOT } from '../../lib/seed-moments.mjs';
import { buildCarousel } from '../carousel/build.mjs';
import { checkCarouselDraft } from '../check-drafts.mjs';
import { ERA_NAMES } from '../lib/carousel-facts.mjs';
import { carouselsEnabled } from '../lib/carousel-lane.mjs';
import { staleReason } from '../lib/draft-prs.mjs';
import { LANE_SWITCHES, mayOpen } from '../lib/made-by.mjs';
import { reelsEnabled } from '../lib/reel-lane.mjs';
import { storyFormat } from '../lib/story-lane.mjs';
import { storyAlt, storyIssues } from '../lib/story-facts.mjs';
import { ERA_THINGS, picksFor, questionsFor } from '../lib/story-picks.mjs';
import { reelItem } from '../lib/reel-test-item.ts';
import { loadStrategyParams } from '../lib/strategy-params.mjs';
import { isTreeDraftRef } from '../lib/tree-draft-ref.mjs';
import { addDays, weekOf } from '../planner/plan.mjs';
import { refused } from '../planner/world.mjs';
import { happy } from '../planner/topics.mjs';
import { MIN_THEMES, QUIET_DAYS, STATE_PREFIX as WATCHED_PREFIX } from '../../watchdog/check-format-planner.mjs';
import { QUOTE_MAX, captionOf, namesOf } from './captions.mjs';
import { carouselBriefs, dayStories, FACTS, loadPool, namesOtherEra, pairsFor, storiesOf, storyBriefs } from './choose.mjs';
import { branchOf } from './history.mjs';
import { STATE_PREFIX, makeDue, placesDue, stateName } from './make.mjs';
import { withCaption } from '../captions/write.mjs';
import { putPiece, reelsToOpen } from './place.mjs';
import { THEMES } from './themes.mjs';
import { WEEK, opensInTime, tooLate } from './week.mjs';

const plan = vi.hoisted(() => ({ accepted: true }));
vi.mock('../lib/reel-policy.mjs', async (original) => {
  const real = await original<object>();
  return { ...real, get REEL_PLAN_ACCEPTED() { return plan.accepted; } };
});
beforeEach(() => {
  plan.accepted = true;
  for (const name of Object.values(LANE_SWITCHES)) vi.stubEnv(name, 'true');
});
afterEach(() => vi.unstubAllEnvs());

type Piece = { kind: string; id: string; date: string; counts: boolean; stories: string[]; pair?: string[]; title?: string; theme?: string };
type Brief = { kind: string; story?: string; eras?: string[]; pieceId: string; facts: { story: string }[]; captions: string[] };
const real = loadStrategyParams(ROOT);
// Four reels a week here, whatever the file says today: the file's number moves (the Thursday loop, docs/decisions.md 2026-12-21) and these tests are about the rule.
const params = { ...real, media: { ...real.media, allowedKinds: ['photo', 'reel', 'carousel', 'story'] }, reels: { ...real.reels, maxPerPlatformPerWeek: 4 } };
const pool = { ...(await loadPool()), posts: [] };
const ctx = (pieces: Piece[] = []) => ({ ...pool, params, history: { pieces } }) as never;
const piece = (over: Partial<Piece>): Piece => ({ kind: 'story', id: 'x', date: '2026-12-14', counts: true, stories: [], ...over });
let drawn = 0;
const render = async (slides: object[]) => slides.map(() => Buffer.from(`picture ${(drawn += 1)}`));
const items = { queue: [], posted: [], failed: [] };
const MONDAY = '2026-12-14';
const folder = () => mkdtempSync(join(tmpdir(), 'formats-'));
const make = (over: object = {}) => {
  const [root, out] = [folder(), folder()];
  const history = { pieces: [] as Piece[] };
  return makeDue({ root, out, today: '2027-01-06', now: Date.parse('2027-01-06T09:17:00Z'), params, items, pool, history, render, log: () => {}, ...over } as never).then((r) => ({ ...r, root, out, history }));
};

describe('stories', () => {
  const dated = Array.from({ length: 120 }, (_, i) => addDays(MONDAY, i)).find((d) => dayStories(d, ctx()).length > 0)!;
  it('a day with a story worth telling gets its best one', () => {
    const briefs = storyBriefs(dated, ctx()) as unknown as Brief[];
    expect(briefs[0]).toMatchObject({ kind: 'day', story: dayStories(dated, ctx())[0].id });
  });
  it('does not tell a story again within 60 days, wherever it was', () => {
    const [best] = dayStories(dated, ctx());
    const told = [piece({ kind: 'made', date: addDays(dated, -59), counts: false, stories: [best.id] })];
    expect(dayStories(dated, ctx(told)).map((s) => s.id)).not.toContain(best.id);
    expect(dayStories(dated, ctx([{ ...told[0], date: addDays(dated, -60) }])).map((s) => s.id)).toContain(best.id);
  });
  it('a pair rests 30 days in either order, and no era comes twice running', () => {
    const [pair] = pairsFor(MONDAY, ctx());
    const before = (days: number, eras: string[]) => pairsFor(MONDAY, ctx([piece({ date: addDays(MONDAY, -days), pair: eras }), piece({ date: addDays(MONDAY, -1), pair: ['x', 'y'] })])).map((p) => [...p].sort().join());
    expect(before(29, [...pair].reverse())).not.toContain([...pair].sort().join());
    expect(before(30, pair)).toContain([...pair].sort().join());
    expect(pairsFor(MONDAY, ctx([piece({ date: addDays(MONDAY, -1), pair })])).flat()).not.toContain(pair[0]);
  });
  it('half a year holds at most one a day, five a week and two questions a week, on two weekdays, and tells every anniversary', () => {
    const pieces: Piece[] = [];
    const titles: string[] = [];
    for (let i = 0; i < 182; i += 1) {
      const date = addDays(MONDAY, i);
      const [brief] = storyBriefs(date, ctx(pieces)) as unknown as (Brief & { title: string })[];
      const good = dayStories(date, ctx(pieces)).length > 0;
      if (good && pieces.filter((p) => weekOf(p.date) === weekOf(date)).length < WEEK.story) expect(brief.kind).toBe('day');
      if (!good && ![0, 3].includes(new Date(date).getUTCDay())) expect(brief).toBeUndefined();
      if (!brief) continue;
      if (brief.eras) titles.push(brief.title);
      pieces.push(piece({ id: `story-${date}`, date, stories: brief.story ? [brief.story] : [], ...(brief.eras ? { pair: brief.eras, title: brief.title } : {}) }));
    }
    const perWeek = (list: Piece[]) => Math.max(...Object.values(Object.groupBy(list, (p) => weekOf(p.date))).map((w) => w!.length));
    expect(perWeek(pieces)).toBeLessThanOrEqual(WEEK.story);
    expect(perWeek(pieces.filter((p) => p.pair))).toBe(WEEK.pick);
    expect(new Set(titles).size).toBe(titles.length);
    // In no ten weeks the same song, thing or frame of a question more than twice.
    const asked = pieces.filter((p) => p.pair).map((p) => ({ date: p.date, parts: picksFor(p.pair as never).find((q) => q.title === p.title)!.parts }));
    for (const { date } of asked) {
      const heard = asked.filter((q) => q.date >= date && q.date < addDays(date, 70)).flatMap((q) => q.parts);
      for (const part of heard) expect(heard.filter((h) => h === part).length, `${part} from ${date}`).toBeLessThanOrEqual(2);
    }
    // The alarm waits longer than the longest pause that the plan itself makes.
    const gaps = pieces.slice(1).map((p, i) => (Date.parse(p.date) - Date.parse(pieces[i].date)) / 86_400_000);
    expect(Math.max(...gaps)).toBeLessThan(QUIET_DAYS.story);
  });
  it('a question names something real of both eras, out of at least twenty for each pair', async () => {
    expect(Object.keys(ERA_THINGS).sort()).toEqual([...ERA_NAMES.keys()].sort());
    const tracks = new Map<string, string[]>();
    for (const name of readdirSync(join(SEED_ROOT, 'tracks')).filter((n) => n.endsWith('.mjs') && !n.startsWith('_'))) {
      const rows = ((await import(pathToFileURL(join(SEED_ROOT, 'tracks', name)).href)).default?.tracks ?? []) as { trackTitle: string }[];
      const era = ({ 'the-life-of-a-showgirl': 'tloas', 'tortured-poets': 'ttpd' } as Record<string, string>)[name.slice(0, -4)] ?? name.slice(0, -4);
      tracks.set(era, rows.map((r) => r.trackTitle.replace(/\s*[([].*$/, '')));
    }
    const told = pool.archive.map((s: { title: string; lead: string }) => `${s.title} ${s.lead}`).join('\n');
    for (const [era, { songs, things }] of Object.entries(ERA_THINGS)) {
      for (const song of songs) expect(tracks.get(era), `${era}: ${song}`).toContain(song);
      for (const [name, proof] of things) expect(told.includes(proof), `${era}: ${name}`).toBe(true);
    }
    for (const pair of pairsFor(MONDAY, ctx())) expect(new Set(questionsFor(pair)).size).toBeGreaterThanOrEqual(20);
    expect(questionsFor(['red', '1989'])).toContain('The scarf or the seagulls?');
    const slide = { kind: 'pick', eraId: 'red', otherEraId: '1989', title: 'The scarf or the snake bodysuit?', options: ['Red', '1989'], note: 'Reply with your pick' };
    expect(storyIssues({ slides: [slide], altText: [storyAlt(slide)], sources: [] }, { archive: [] })).toEqual([expect.stringContaining('questionsFor')]);
  });
  it('lost, snubbed and sour anniversaries are in neither format', () => {
    for (const title of ['She goes 0-for-6 at the Grammys', 'A night of zero wins', 'The snub that started it all', 'Red loses Album of the Year', 'Shut out at the AMAs']) {
      expect(happy({ title, lead: '' }) && !refused({ id: 'x', title, summary: '', body: '', sources: [] }), title).toBe(false);
    }
    expect(pool.stories.filter((s: { title: string; lead: string }) => !happy(s))).toEqual([]);
  });
  it('a day that has or had a draft gets no second one', () => {
    expect(storyBriefs(dated, ctx([piece({ date: dated, counts: false })]))).toEqual([]);
  });
});

describe('carousels', () => {
  it('a caption names a story of its own carousel: a short headline in quotes, or the thing of a long one', () => {
    const { briefs } = carouselBriefs('2026-12-17', ctx()) as unknown as { briefs: Brief[] };
    for (const { facts, captions } of briefs) {
      const names = namesOf(facts.map((f) => pool.archive.find((s: { id: string }) => s.id === f.story)!));
      for (const body of captions) expect(names.some((name) => body.includes(name)), body).toBe(true);
      for (const name of names) expect(name.length).toBeLessThanOrEqual(QUOTE_MAX + 2);
    }
    expect(namesOf([{ title: 'A new crystal bodysuit, and a dress covered in lyrics' }, { title: 'A third Album of the Year' }, { title: 'A long headline without anything that has a name of its own' }])).toEqual(['the crystal bodysuit', '“A third Album of the Year”']);
  });
  it('"Live, and we felt it" holds neither a dress nor a chart', () => {
    const theme = THEMES.find((t) => t.id === 'live-moments')!;
    expect(theme.categories).not.toContain('fashion');
    expect(theme.categories).not.toContain('business');
    expect(storiesOf(theme, '2026-12-17', ctx()).length).toBeGreaterThanOrEqual(FACTS.min);
  });
  it('a headline that names the album of another era is no picture of this one', () => {
    for (const [title, eraId, other] of [["Red (Taylor's Version) opens at No. 1", 'evermore', true], ['Lover, the waltz she wrote alone', 'reputation', true], ["folklore's sister arrives", 'evermore', true], ['evermore meets folklore', 'evermore', false], ['Renegade: guesting on Big Red Machine', 'evermore', false], ['A Taylor Swift tax', 'tloas', false]] as const) expect(namesOtherEra({ title, eraId }), title).toBe(other);
    for (const theme of THEMES.filter((t) => !('dressed' in t))) expect(storiesOf(theme, '2026-12-17', ctx()).filter(namesOtherEra), theme.id).toEqual([]);
  });
  it('"She loves a surprise" holds no dress', () => {
    const theme = THEMES.find((t) => t.id === 'surprises')!;
    expect(theme.categories).not.toContain('fashion');
    expect(theme.not!.test('A magenta Jessica Jones gown for the surprise-song set')).toBe(true);
  });
  it('a theme the judge turned down comes back after two weeks, with its stories and other words; after the owner said no only after ten', () => {
    const theme = THEMES.find((t) => t.id === 'opening-nights')!;
    const stories = storiesOf(theme, '2026-12-17', ctx());
    const brief = (days: number, judgedDown: boolean) => {
      const date = addDays('2026-12-17', -days);
      const old = { ...piece({ kind: 'carousel', theme: theme.id, date, counts: false, stories: stories.map((s) => s.id) }), body: captionOf(theme, stories, 5), judgedDown };
      return (carouselBriefs('2026-12-17', ctx([old])).briefs as unknown as Brief[]).find((b) => b.pieceId.startsWith('carousel-opening-nights'));
    };
    expect(brief(13, true)).toBeUndefined();
    expect(brief(69, false)).toBeUndefined();
    const again = brief(14, true)!;
    expect(again.facts.map((f) => f.story)).toEqual(stories.map((s) => s.id));
    const before = captionOf(theme, stories, 5).split('\n\n').slice(0, 3);
    for (const body of again.captions) for (const line of before) expect(body.split('\n\n')).not.toContain(line);
  });
  it('half a year of weeks never runs out of themes', () => {
    const pieces: Piece[] = [];
    for (let week = 0; week < 26; week += 1) {
      const date = addDays('2026-12-17', week * 7);
      const { briefs } = carouselBriefs(date, ctx(pieces)) as unknown as { briefs: Brief[] };
      expect(briefs.length, date).toBeGreaterThanOrEqual(MIN_THEMES);
      pieces.push(piece({ kind: 'carousel', id: briefs[0].pieceId, date, theme: briefs[0].pieceId.slice(9, -11), stories: briefs[0].facts.map((f) => f.story) }));
    }
  });
  it('at least ten themes are full today, each story once, told in order, and a poor theme is named', () => {
    const { briefs, skipped } = carouselBriefs('2026-12-17', ctx()) as unknown as { briefs: Brief[]; skipped: { theme: string; why: string }[] };
    expect(briefs.length).toBeGreaterThanOrEqual(10);
    expect(briefs.length + skipped.length).toBe(THEMES.length);
    for (const s of skipped) expect(s.why).toMatch(/^only \d good stories/);
    for (const { facts } of briefs) expect(new Set(facts.map((f) => f.story)).size).toBe(facts.length);
    for (const { facts } of briefs) expect(facts.length).toBeGreaterThanOrEqual(FACTS.min);
  });
  it('a theme rests ten weeks, also one that was refused; a story 60 days', () => {
    const ids = (pieces: Piece[]) => (carouselBriefs('2026-12-17', ctx(pieces)).briefs as unknown as Brief[]).map((b) => b.pieceId);
    const theme = 'opening-nights';
    const old = (days: number) => [piece({ kind: 'carousel', theme, counts: false, date: addDays('2026-12-17', -days) })];
    expect(ids([])).toContain(`carousel-${theme}-2026-12-17`);
    expect(ids(old(69))).not.toContain(`carousel-${theme}-2026-12-17`);
    expect(ids(old(70)).at(-1)).toBe(`carousel-${theme}-2026-12-17`); // used last, so its turn comes last
    const [first] = storiesOf(THEMES[0], '2026-12-17', ctx());
    expect(storiesOf(THEMES[0], '2026-12-17', ctx([piece({ stories: [first.id] })])).map((s) => s.id)).not.toContain(first.id);
  });
  it('every theme with every caption passes the real draft check', async () => {
    const root = folder();
    const { briefs } = carouselBriefs('2026-12-17', ctx()) as unknown as { briefs: Brief[] };
    for (const brief of briefs) {
      const theme = THEMES.find((t) => brief.pieceId.startsWith(`carousel-${t.id}-`))!;
      for (let n = 0; n < 240; n += 5) {
        const { item, pictures } = await buildCarousel({ ...brief, body: captionOf(theme, brief.facts.map((f) => pool.archive.find((s: { id: string }) => s.id === f.story)!), n) } as never, { archive: pool.archive, render } as never);
        for (const [i, media] of (item.media as string[]).entries()) {
          mkdirSync(join(root, 'apps/web/public', media, '..'), { recursive: true });
          writeFileSync(join(root, 'apps/web/public', media), pictures[i]);
        }
        const findings = await checkCarouselDraft({ file: `social/queue/${item.pieceId}.json`, data: { ...item, madeBy: 'planner' } }, { allQueue: [], allFailed: [], params, root, archive: pool.archive } as never);
        expect(findings, `${theme.id} ${n}`).toEqual([]);
      }
    }
  });
});

describe('a run', () => {
  it('on a Wednesday makes the story and the carousel of the next day, each with its files, signed as the planner\'s and without scores', async () => {
    const { made, dropped, out } = await make();
    expect(dropped).toEqual([]);
    expect(made.map((i: { pieceId: string }) => i.pieceId)).toEqual(['story-2027-01-07', expect.stringMatching(/^carousel-.+-2027-01-07$/)]);
    for (const item of made as unknown as { pieceId: string; media: string[] }[]) {
      expect(item).toMatchObject({ madeBy: 'planner' });
      for (const field of ['critique', 'approval', 'claims', 'until']) expect(item).not.toHaveProperty(field);
      expect(readdirSync(join(out, item.pieceId)).sort()).toEqual(['item.json', ...item.media.map((m) => m.split('/').at(-1)!)].sort());
      expect(isTreeDraftRef(branchOf(item))).toBe(true);
    }
  });
  it('a second run right after it finds nothing to do', async () => {
    const { history } = await make();
    const due = placesDue({ today: '2027-01-06', now: Date.parse('2027-01-06T09:30:00Z'), params, pool, history, log: () => {} } as never);
    expect(due.filter((p: { briefs: () => unknown[] }) => p.briefs().length)).toEqual([]);
  });
  it('a refused carousel is not replaced in the same week', () => {
    const friday = (pieces: Piece[]) => (placesDue({ today: '2027-01-07', now: Date.parse('2027-01-07T09:17:00Z'), params, pool, history: { pieces }, log: () => {} } as never) as { kind: string; briefs: () => unknown[] }[]).filter((p) => p.kind === 'carousel').flatMap((p) => p.briefs()).length;
    expect(friday([])).toBeGreaterThan(0);
    expect(friday([piece({ kind: 'carousel', theme: 'fan-days', date: '2027-01-07', counts: false })])).toBe(0);
  });
  it('no run of a day comes too late for tomorrow\'s story any more; a place that is really out of time still stands in the state', () => {
    const state = (time: string, pieces: Piece[] = []) => {
      const plan = { today: '2027-01-06', now: Date.parse(`2027-01-06T${time}Z`), params, pool, history: { pieces }, log: () => {} } as never;
      return stateName(plan, placesDue(plan) as never);
    };
    expect(state('11:47:00')).not.toContain('missed');
    // Until 2026-12-21 a day was kept for the owner's tick, and a run after 14:00 lost tomorrow's story.
    for (const time of ['14:30:00', '23:59:00']) expect(state(time)).not.toContain('missed');
    expect([tooLate('2027-01-07T16:00:00Z', Date.parse('2027-01-07T11:00:00Z')), tooLate('2027-01-07T16:00:00Z', Date.parse('2027-01-07T11:00:01Z'))]).toEqual([false, true]);
    const lost = [{ missed: () => true }];
    expect(stateName({ today: '2027-01-06', params, pool, history: { pieces: [] } } as never, lost as never)).toMatch(/\.missed\.themes-\d+$/);
  });
  it('the second run of the day comes while there is still time, and only one of the two runs at a time', () => {
    const file = parse(readFileSync(join(ROOT, '.github/workflows/social-format-planner.yml'), 'utf8'));
    expect(file.on.schedule.map((s: { cron: string }) => s.cron)).toEqual(['17 9 * * *', '47 11 * * *']);
    expect(file['run-name']).toContain("github.event.schedule == '47 11 * * *' && 'second'");
    expect(file.jobs.make.if).toContain("inputs.mode == 'second'");
    expect(file.concurrency.group).toContain("inputs.mode == 'rehearse' && 'rehearse' || 'make'");
    const rows = JSON.parse(readFileSync(join(ROOT, 'scripts/ops/clock-table.json'), 'utf8')).filter((r: { workflow: string }) => r.workflow === 'social-format-planner.yml');
    expect(rows.map((r: { runName: string; inputs: { mode: string } }) => [r.runName, r.inputs.mode])).toEqual([['social-format-planner (make)', 'make'], ['social-format-planner (second)', 'second']]);
  });
  it('makes nothing while the owner has not accepted the plan, except in a rehearsal', async () => {
    plan.accepted = false;
    expect((await make()).made).toEqual([]);
    // Two stories, the week's carousel and a Day Math piece (docs/social/day-math.md).
    expect((await make({ rehearse: true, params: real })).made.map((i: { pieceId: string; mediaKind: string }) => (i.pieceId.startsWith('carousel-daymath-') ? 'daymath' : i.mediaKind))).toEqual(['story', 'story', 'carousel', 'daymath']);
  });
  it('a story that leaves the judge, the veto and the poster no time is not made; the afternoon before is in time', async () => {
    const ids = (made: { pieceId: string }[]) => made.map((i) => i.pieceId);
    // Until 2026-12-21 a day was kept for the owner's tick, and this run made no story.
    expect(ids((await make({ now: Date.parse('2027-01-06T14:30:00Z') })).made as never)).toContain('story-2027-01-07');
    const { made, dropped } = await make({ now: Date.parse('2027-01-07T11:30:00Z') }); // four and a half hours before its end
    expect(dropped).toEqual([]); // not even tried, so the run stays green
    expect(ids(made as never)).not.toContain('story-2027-01-07');
  });
  it('words that do not fit are drawn again without the notes; another fault takes the next piece', async () => {
    const tight = async (slides: { note?: string; kind: string }[]) => { if (slides.some((s) => s.kind === 'fact' && s.note)) throw new Error('slide 2: the words do not fit: x'); return render(slides); };
    const carousel = (await make({ render: tight })).made.at(-1) as unknown as { slides: { kind: string; note?: string }[] };
    expect(carousel.slides.filter((s) => s.kind === 'fact' && s.note)).toEqual([]);
    let calls = 0;
    const once = async (slides: object[]) => { if ((calls += 1) === 2) throw new Error('broken'); return render(slides); };
    const r = await make({ render: once });
    expect([r.made.length, r.dropped.length]).toEqual([2, 1]);
  });
  it('makes nothing of a kind whose lane the poster has off', async () => {
    const kinds = async () => (await make()).made.map((i: { mediaKind: string }) => i.mediaKind);
    vi.stubEnv('SOCIAL_STORIES_ENABLED', '');
    expect(await kinds()).toEqual(['carousel']);
    vi.stubEnv('SOCIAL_STORIES_ENABLED', 'true');
    vi.stubEnv('SOCIAL_CAROUSEL_ENABLED', 'false');
    expect(await kinds()).toEqual(['story']);
    // The same switches, and nothing else, as the lanes themselves read.
    for (const on of ['true', '']) {
      const env = Object.fromEntries(Object.values(LANE_SWITCHES).map((name) => [name, on]));
      expect([mayOpen('reel', params, env), mayOpen('carousel', params, env), mayOpen('story', params, env)]).toEqual([reelsEnabled(env, params), carouselsEnabled(env, params), storyFormat().enabled(env, params)]);
    }
  });
  it('a place that stays empty although something was tried is named, so that the run ends red', async () => {
    const { made, empty } = await make({ render: async (slides: { kind: string }[]) => { if (slides.length === 1) throw new Error('broken'); return render(slides); } });
    expect(made).toHaveLength(1);
    expect(empty).toEqual(['story for 2027-01-07']);
    expect((await make()).empty).toEqual([]);
  });
  it('opens no draft that the clean-up would close before its approval is over', async () => {
    const pr = { number: 1, labels: [], queuePaths: ['x'], failingChecks: [] };
    const closes = (created: number, at: number) => staleReason({ ...pr, createdAt: new Date(created).toISOString() }, [{ data: {} }], at) !== null;
    let opened = 0;
    for (let hour = 0; hour < 72; hour += 1) {
      const now = Date.parse('2027-01-05T00:00:00Z') + hour * 3_600_000;
      for (const place of placesDue({ today: new Date(now).toISOString().slice(0, 10), now, params, pool, history: { pieces: [] }, log: () => {} } as never) as { briefs: () => { until: string }[] }[]) {
        for (const { until } of place.briefs().slice(0, 1)) {
          opened += 1;
          expect(closes(now, Date.parse(until) - 60_000), `${new Date(now).toISOString()} until ${until}`).toBe(false);
        }
      }
    }
    expect(opened).toBeGreaterThan(40);
    expect(opensInTime('2027-01-07T16:00:00Z', Date.parse('2027-01-05T14:59:00Z'))).toBe(false);
  });
  it('says in its state what it may make and how many themes it has', () => {
    const plan = { today: '2026-12-16', params, pool, history: { pieces: [] } } as never;
    vi.stubEnv('SOCIAL_CAROUSEL_ENABLED', '');
    expect(stateName(plan)).toMatch(/^formats-state\.story-on\.carousel-off\.themes-1\d$/);
    expect(STATE_PREFIX).toBe(WATCHED_PREFIX);
  });
  it('a missing browser ends the run instead of emptying the list', async () => {
    await expect(make({ render: async () => { throw new Error("browserType.launch: Executable doesn't exist"); } })).rejects.toThrow('launch');
  });
});

describe('opening a draft', () => {
  const put = (dir: string, id: string, over: object = {}) => {
    const root = folder();
    return putPiece({ dir, id, root, params, items, now: Date.parse('2027-01-06T10:00:00Z'), archive: pool.archive, ...over } as never).then((pr) => ({ pr, root }));
  };
  /** As the job `words` leaves them. */
  const written = (out: string, made: unknown) => {
    for (const item of made as { pieceId: string; body: string; mediaKind: string }[]) if (item.mediaKind === 'carousel') writeFileSync(join(out, item.pieceId, 'item.json'), JSON.stringify(withCaption(item, { body: item.body, calls: 1 } as never)));
  };
  it('refuses a carousel or a reel that still has the stand-in caption of its planner', async () => {
    const { out, made } = await make();
    await expect(put(out, (made.at(-1) as unknown as { pieceId: string }).pieceId)).rejects.toThrow('stand-in caption');
  });
  it('puts one item and its pictures into the checkout, on a branch the judge takes', async () => {
    const { out, made } = await make();
    written(out, made);
    for (const { pieceId, media } of made as unknown as { pieceId: string; media: string[] }[]) {
      const { pr, root } = await put(out, pieceId);
      expect(pr.paths.split(' ')).toEqual([`social/queue/${pieceId}.json`, ...media.map((m) => `apps/web/public${m}`)]);
      for (const file of pr.paths.split(' ')) expect(existsSync(join(root, file))).toBe(true);
      expect(isTreeDraftRef(pr.branch)).toBe(true);
      expect(`${pr.title}${pr.body}`).not.toContain('\n');
    }
  });
  it('opens nothing of a lane that is off', async () => {
    const { out, made } = await make();
    vi.stubEnv('SOCIAL_STORIES_ENABLED', '');
    await expect(put(out, (made[0] as unknown as { pieceId: string }).pieceId)).rejects.toThrow('may not become a draft yet');
  });
  it('refuses a piece with scores, an approval, a changed picture or a path of its own choice', async () => {
    const { out, made } = await make();
    const id = (made[0] as unknown as { pieceId: string }).pieceId;
    const file = join(out, id, 'item.json');
    const item = JSON.parse(readFileSync(file, 'utf8'));
    for (const [change, why] of [[{ critique: { scores: {} } }, 'scores'], [{ approval: {} }, 'approval'], [{ media: ['/social/library/../../../../.github/x.yml'] }, 'outside the library'], [{ body: 'other' }, 'must be the words']] as const) {
      writeFileSync(file, JSON.stringify({ ...item, ...change }));
      await expect(put(out, id)).rejects.toThrow(why);
    }
    writeFileSync(file, JSON.stringify(item));
    writeFileSync(join(out, id, `${id}.jpg`), 'another picture');
    await expect(put(out, id)).rejects.toThrow('not the picture');
    await expect(put(out, '../x')).rejects.toThrow('not the name of a piece');
  });

  const reels = (...ids: string[]) => {
    const dir = folder();
    for (const [i, id] of ids.entries()) {
      const video = Buffer.from(`video ${id}`);
      writeFileSync(join(dir, `${id}.mp4`), video);
      writeFileSync(join(dir, `${id}.jpg`), 'poster');
      const base = reelItem();
      writeFileSync(join(dir, `${id}.json`), JSON.stringify(withCaption({ ...base, reelId: id, targets: ['instagram'], media: [`/social/library/reels/${id}.jpg`], scheduledAt: '2026-12-16T20:00:00Z', video: { ...base.video, sha256: createHash('sha256').update(video).digest('hex') } }, { body: `${base.body} ${i}`, calls: 1 } as never)));
    }
    return dir;
  };
  const list = (dir: string, pieces: Piece[] = [], over: object = {}) => reelsToOpen({ dir, history: { pieces }, params, now: Date.parse('2026-12-16T10:00:00Z'), log: () => {}, ...over } as never);
  it('opens at most four reels a week, none twice, and none without the yes to the plan', () => {
    const dir = reels('a', 'b', 'c', 'd', 'e');
    expect(list(dir)).toEqual(['a', 'b', 'c', 'd']);
    expect(list(dir, [piece({ kind: 'reel', id: 'a', date: '2026-12-01', counts: false })])).not.toContain('a');
    vi.stubEnv('SOCIAL_VIDEO_ENABLED', '');
    expect(list(dir)).toEqual([]);
    vi.stubEnv('SOCIAL_VIDEO_ENABLED', 'true');
    plan.accepted = false;
    expect(list(dir)).toEqual([]);
  });
  it('draws a refused, closed reel a second time, in the place of its first draft and under a branch of its own', async () => {
    const dir = reels('a', 'b');
    const first = (id: string) => piece({ kind: 'reel', id, date: '2026-12-16', counts: true, drafts: 1, pr: { number: 9, state: 'CLOSED' } } as never);
    const refused = vi.fn(({ id }: { id: string }) => id === 'a');
    expect(list(dir, [first('a'), first('b')], { refused })).toEqual(['a']);
    expect(refused).toHaveBeenCalledWith({ number: 9, id: 'a' });
    expect(list(dir, [first('a')], { refused })).toEqual(['a', 'b']);
    // A week that holds four counted reels already still has the place of the one that is drawn again.
    const four = ['x', 'y', 'z'].map((id) => piece({ kind: 'reel', id, date: '2026-12-16', counts: true }));
    expect(list(dir, [first('a'), ...four], { refused })).toEqual(['a']);
    expect(list(dir, [first('a'), ...four])).toEqual([]);
    // A second try that is left out gives nothing back: the place of the first draft stays held.
    const pieces = [first('a'), ...four];
    list(dir, pieces, { refused, now: Date.parse('2027-02-01T00:00:00Z') });
    expect(pieces[0].counts).toBe(true);
    const { pr } = await put(dir, 'a', { store: vi.fn(), retry: true });
    expect(pr.branch).toBe('tree/draft/reel-a-retry');
    expect(pr.title).toContain('second try');
  });
  it('stores the video only after every check, and says who made it', async () => {
    const dir = reels('a');
    const store = vi.fn();
    const { pr, root } = await put(dir, 'a', { store });
    expect(store).toHaveBeenCalledTimes(1);
    expect(pr.branch).toBe('tree/draft/reel-a');
    expect(JSON.parse(readFileSync(join(root, 'social/queue/a.json'), 'utf8')).madeBy).toBe('planner');
    store.mockClear();
    writeFileSync(join(dir, 'a.mp4'), 'another video');
    await expect(put(dir, 'a', { store })).rejects.toThrow('not the video');
    plan.accepted = false;
    await expect(put(reels('b'), 'b', { store })).rejects.toThrow('may not become a draft yet');
    expect(store).not.toHaveBeenCalled();
  });
});

describe('social-format-planner.yml', () => {
  const text = readFileSync(join(ROOT, '.github/workflows/social-format-planner.yml'), 'utf8');
  const { jobs } = parse(text);
  const table = JSON.parse(readFileSync(join(ROOT, 'scripts/ops/clock-table.json'), 'utf8')) as { workflow: string; runName: string; inputs: object }[];
  it('is off without its switch, and a rehearsal opens nothing', () => {
    for (const job of [jobs.make, jobs.reels]) expect(job.if).toMatch(/^vars\.SOCIAL_FORMAT_PLANNER_ENABLED == 'true' && /);
    expect(jobs.open.if).toContain("inputs.mode != 'rehearse'");
    expect(jobs.words.needs).toEqual(['make', 'reels']);
    expect(jobs.words.if).toContain("inputs.mode != 'rehearse'");
    expect(jobs.open.needs).toBe('words');
    expect(jobs.reels.if).toContain("workflow_run.conclusion == 'success'");
    expect(jobs.reels.if).toContain("endsWith(github.event.workflow_run.display_title, '(make)')");
  });
  // The expressions of the workflow, worked out as GitHub would: `==`, `&&`, `||` and `endsWith` mean the same in JS.
  const flow = parse(text);
  const worked = (expr: string, { event = 'workflow_dispatch', mode = '', run = '', ref = 'refs/heads/main', on = 'true', ended = {} as object } = {}) => new Function('vars', 'github', 'inputs', 'endsWith', `return ${expr.replace(/^\$\{\{|\}\}$/g, '')}`)(
    { SOCIAL_FORMAT_PLANNER_ENABLED: on },
    { event_name: event, ref, repository: 'o/r', event: { schedule: event === 'schedule' ? '17 9 * * *' : '', workflow_run: event === 'workflow_run' ? { head_branch: 'main', head_repository: { full_name: 'o/r' }, conclusion: 'success', display_title: 'social-reel-planner (make)', id: 7, ...ended } : {} } },
    { mode, run },
    (s: string, end: string) => String(s).endsWith(end),
  );
  const inner = (s: string) => /\$\{\{(.*)\}\}/.exec(s)![1];
  it('the reel planner starts the pass that opens its reels: a run the home clock started sends no workflow_run', () => {
    const { reels, make, open } = jobs;
    const handed = { mode: 'reels', run: '51330068407' };
    expect(flow.on.workflow_dispatch.inputs.mode.options).toEqual(['rehearse', 'make', 'second', 'reels']);
    expect(Boolean(worked(reels.if, handed))).toBe(true);
    expect(Boolean(worked(make.if, handed))).toBe(false);
    expect(`social-format-planner (${worked(inner(flow['run-name']), handed)})`).toBe('social-format-planner (reels)');
    expect(worked(inner(flow.concurrency.group), handed)).toBe('reels');
    expect(worked(inner(reels.env.RUN_ID), handed)).toBe('51330068407');
    expect(worked(inner(reels.env.HANDED), handed)).toBe('51330068407');
    const probe = (open.steps as { name?: string; if?: string }[]).find((s) => s.name?.startsWith('ffprobe'))!;
    expect(Boolean(worked(probe.if!, handed))).toBe(true);
    // Not on a branch, not with the switch off, and no other mode opens reels.
    expect([{ ...handed, ref: 'refs/heads/x' }, { ...handed, on: 'false' }, { mode: 'make' }, { mode: 'second' }, { mode: 'rehearse' }, { event: 'schedule' }].map((c) => Boolean(worked(reels.if, c)))).toEqual([false, false, false, false, false, false]);
    expect([worked(inner(flow.concurrency.group), { mode: 'make' }), worked(inner(flow.concurrency.group), { mode: 'rehearse' }), worked(inner(flow.concurrency.group), { event: 'schedule' })]).toEqual(['make', 'rehearse', 'make']);
    expect(Boolean(worked(probe.if!, { mode: 'make' }))).toBe(false);
  });
  it('a run that the cron started still brings its reels when it ends, and an id that came by dispatch is checked before it is read', () => {
    const ended = (over: object) => ({ event: 'workflow_run', ended: over });
    expect([{}, { conclusion: 'failure' }, { display_title: 'social-reel-planner (rehearse)' }, { head_branch: 'x' }, { head_repository: { full_name: 'fork/r' } }].map((c) => Boolean(worked(jobs.reels.if, ended(c))))).toEqual([true, false, false, false, false]);
    expect(worked(inner(jobs.reels.env.RUN_ID), ended({}))).toBe(7);
    // A run that ended has GitHub's own verdict (the `if` above). One that is still open has none, so the step asks.
    expect(worked(inner(jobs.reels.env.HANDED), ended({}))).toBe('');
    const read = (jobs.reels.steps as { id?: string; run?: string }[]).find((s) => s.id === 'reels')!.run!;
    const check = read.slice(read.indexOf('if [ -n "$HANDED" ]'), read.indexOf('SINCE='));
    expect(check).toContain('[[ "$HANDED" =~ ^[0-9]+$ ]]');
    expect(check).toContain('.path == ".github/workflows/social-reel-planner.yml" and .head_branch == "main" and (.display_title | endswith("(make)"))');
    expect(check).toContain('select(.name == "make") | .conclusion');
    expect(check).toMatch(/if \[ "\$REAL" != "\$HANDED" \] \|\| \[ "\$MADE" != success \]; then\n\s+echo "::warning::[^\n]+\n\s+RUN_ID=''/);
    expect(read.indexOf('RUN_ID=\'\'')).toBeLessThan(read.indexOf('echo "$RUN_ID"'));
  });
  it('the clock starts a real run, under the name that its gap check and the watchdog look for', () => {
    expect(table.find((e) => e.workflow === 'social-format-planner.yml')).toMatchObject({ runName: 'social-format-planner (make)', inputs: { mode: 'make' } });
    expect(text).toContain("|| inputs.mode || 'make' }})");
  });
  it('asks what is due before it installs a browser, and the browser job has no token that can push', () => {
    const steps = jobs.make.steps as { run?: string; if?: string }[];
    const at = (word: string) => steps.findIndex((s) => s.run?.includes(word));
    expect(at('--due')).toBeLessThan(at('playwright install'));
    expect(steps[at('playwright install')].if).toContain('due');
    expect(JSON.stringify([jobs.make, jobs.reels])).not.toContain('secrets.');
    expect(jobs.make.permissions).toEqual({ contents: 'read', actions: 'read', issues: 'read', 'pull-requests': 'read' });
  });
  it('the job that has the key of the model can write nothing, writes alone, and counts its calls even when it fails', () => {
    const { words, open } = jobs;
    expect(words.permissions).toEqual({ contents: 'read', actions: 'read', 'pull-requests': 'read' });
    expect(words.concurrency).toEqual({ group: 'social-caption-writer', 'cancel-in-progress': false });
    const secrets = (job: object) => [...new Set(JSON.stringify(job).match(/secrets\.\w+/g))].sort();
    expect(secrets(words)).toEqual(['secrets.CLAUDE_CODE_OAUTH_TOKEN', 'secrets.CLAUDE_CODE_OAUTH_TOKEN_BACKUP']);
    expect(secrets(open)).toEqual(['secrets.SOCIAL_POSTER_PAT']);
    const count = words.steps.find((s: { name?: string }) => s.name === 'Count the calls of this run');
    expect(count.if).toMatch(/^always\(\)/);
    expect(count.with.name).toMatch(/^caption-calls\./);
    // Only the pieces with a caption are opened, and one that waits makes the run red after them.
    expect(open.strategy.matrix.id).toContain('needs.words.outputs.ids');
    expect(jobs.waiting).toMatchObject({ needs: 'words', permissions: {} });
    expect(jobs.waiting.steps[0].run).toContain('exit 1');
  });
  it('opens drafts that are not armed, and never approves, posts or merges', () => {
    expect(jobs.open.steps.find((s: { uses?: string }) => s.uses?.includes('commit-and-pr')).with['auto-merge']).toBe('false');
    expect(text).not.toMatch(/post-queue|social-poster\.yml|tree-approve|pr merge|APPROVAL_KEY/);
  });
});
