// The "Blank Spaces" series: what its exception opens, what stays shut, and its calendar.
import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { SERIES, SERIES_ORDER, seriesSchedule, seriesTrack } from '../../lib/blank-spaces-series.mjs';
import { OWNER_ONLY_REELS, ownerOnlyFault } from '../../lib/owner-only-reels.mjs';
import { loadArchive } from '../archive.mjs';
import { reelFindings } from '../check-reel.mjs';
import { loadTree } from '../../../lib/seed-moments.mjs';
import { enlarged, libraryPhoto, photoSizes } from '../scenes/stories.mjs';
import { seriesReel } from './series.mjs';

const ids = Object.keys(SERIES);
let archive: Awaited<ReturnType<typeof loadArchive>>;
// A day the series runs on. A chapter that has not ended is counted to `today`, and without one to the real
// clock: the words of rel-kelce are true only up to 2027-09-23, so every test here that does not name its day
// would turn red on 2027-09-24. The tests about that day name it themselves.
const TODAY = '2026-12-21';
beforeAll(async () => {
  archive = { ...(await loadArchive()), today: TODAY };
}, 60_000);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Reel = any;
const check = (id: string, change: (reel: Reel) => void = () => {}, byHand = true) => {
  const reel = structuredClone(seriesReel(id)) as Reel;
  change(reel);
  return reelFindings(reel, archive, { byHand }).join(' | ');
};

describe.each(ids)('%s', (id) => {
  it('passes every check, and only by hand', () => {
    expect(check(id)).toBe('');
    expect(check(id, undefined, false)).toMatch(/renders only with --by-hand/);
    expect(check(id, (r) => void (r.id = 'planned'), false)).toMatch(/open only to a reel made by hand/);
  });

  it.each<[string, (reel: Reel) => void, RegExp]>([
    ['another word', (r) => void (r.text[0].lines = ['Hello']), /its words are not/],
    ['another chapter', (r) => void (r.scenes.chapter.chapter = 'rel-kennedy'), /opens rel-kennedy/],
    ['the chapter the crumb speaks of', (r) => void (r.scenes.chapter.chapter = SERIES[id as keyof typeof SERIES].next ?? 'rel-mayer'), /scene "chapter" opens/],
    ['another photo', (r) => void (r.scenes.hook.item = 'vault-1989-1989-becomes-her-third-million-copy-opening-week'), /scene "hook" shows/],
    ['another seed', (r) => void (r.seed = 3), /plays /],
    ['another photo of the story', (r) => void (r.scenes.hook.picture = 'site-fearless-7ce5a7e000'), /shows the photo site-fearless-7ce5a7e000/],
  ])('does not cover %s', (_name, change, why) => expect(check(id, change)).toMatch(why));
});

it('does not cover another track', () => {
  expect(check('blank-spaces-rel-alwyn', (r) => void (r.track = 'shed'))).toMatch(/plays shed/);
});

describe('a tall photo shown whole', () => {
  it('reaches the scene where the series asks for it, and nowhere else', () => {
    expect(seriesReel('blank-spaces-rel-jonas').scenes.hook.whole).toBe(true);
    expect(seriesReel('blank-spaces-rel-lautner').scenes.hook.whole).toBe(true);
    expect(seriesReel('blank-spaces-rel-kelce').scenes.hook.whole).toBeUndefined();
  });

  it('is a yes or a no', () => {
    expect(check('blank-spaces-rel-jonas', (r) => void (r.scenes.hook.whole = 'yes'))).toMatch(/whole is "yes", must be true or false/);
  });
});

describe('another photo of a story', () => {
  it('is one of its own photos in our library, never the one its card shows', async () => {
    const { moments } = await loadTree('supabase/seed');
    for (const { photos } of Object.values(SERIES))
      for (const { item, picture } of Object.values(photos).flat() as { item: string; picture?: string }[]) {
        if (!picture) continue;
        const story = moments.find((m: { id: string }) => m.id === item).item;
        const own = story.moment.photos as { url: string; kind?: string }[];
        // The card shows the story's thumbnail when it has one, else its first or primary photo.
        const card = story.thumbnailUrl ?? (own.find(({ kind }) => kind === 'primary') ?? own[0])!.url;
        const { source } = libraryPhoto(picture);
        expect(own.map(({ url }) => url)).toContain(source);
        expect(source).not.toBe(card);
      }
  }, 60_000);

  it('is refused when the library does not hold it', () => {
    expect(() => libraryPhoto('site-nothing-0000000000')).toThrow(/holds no photo/);
    expect(libraryPhoto('site-fearless-7ce5a7e000').mediaPath).toMatch(/^\/social\/library\/photos\//);
  });
});

describe('a photo under the hook', () => {
  it('may be enlarged 1.4 times in every reel of the series', () => {
    for (const id of ids) expect(seriesReel(id).scenes.hook.sharp).toBe(1.4);
    expect(enlarged(1080, 1920)).toBe(1);
    expect(enlarged(617, 600)).toBeGreaterThan(1.4);
    expect(enlarged(800, 1240)).toBeLessThan(1.4);
    expect(enlarged(1296, 730)).toBeGreaterThan(1.4);
  });

  it('is looked for at a larger size only where the site links a small copy of a Wikimedia file', () => {
    const wiki = 'https://upload.wikimedia.org/wikipedia/commons/thumb/f/fd/A_(b).jpg/';
    expect(photoSizes(`${wiki}500px-A_(b).jpg`)).toEqual([1920, 1280, 500].map((px) => `${wiki}${px}px-A_(b).jpg`));
    expect(photoSizes(`${wiki}1280px-A_(b).jpg`)).toHaveLength(2);
    for (const url of ['https://upload.wikimedia.org/wikipedia/commons/f/fd/A.jpg', 'https://example.com/thumb/a/500px-A.jpg'])
      expect(photoSizes(url)).toEqual([url]);
  });
});

it('shows every stretch at one size, and speaks last of the one that follows it on the bar', () => {
  const size = (id: string) => {
    const { shots, scenes } = seriesReel(id) as Reel;
    return shots.find(({ scene }: Reel) => scene === 'chapter').cam[1].zoom * scenes.chapter.zoom;
  };
  for (const id of ids) expect(size(id)).toBeCloseTo(size(ids[0]!));
  const bar = [...archive.chapters.values()].sort((a, b) => a.start.localeCompare(b.start)).map(({ id }) => id);
  const made = new Set(SERIES_ORDER.map(({ chapter }) => chapter));
  for (const { chapter, next } of Object.values(SERIES)) {
    const after = bar[bar.indexOf(chapter) + 1];
    expect(next).toBe(after && made.has(after) ? after : null);
  }
});

it('counts months, years, songs and albums itself', () => {
  const months = archive.chapters.get('rel-harris') as { end: string };
  const longer = new Map(archive.chapters).set('rel-harris', { ...months, end: '2016-09-01' } as never);
  const found = reelFindings(seriesReel('blank-spaces-rel-harris'), { ...archive, chapters: longer }, { byHand: true });
  expect(found.join()).toMatch(/15 months/);
});

it('may be posted only while the count of a chapter that has not ended is still true', () => {
  const open = Object.entries(SERIES).filter(([, { chapter }]) => !archive.chapters.get(chapter)?.end);
  expect(open.map(([id]) => id)).toEqual(['blank-spaces-rel-kelce']);
  for (const [id, { until }] of open as [string, { until?: string }][]) {
    expect(until).toBeDefined();
    const last = { ...archive, today: until } as never;
    const next = { ...archive, today: new Date(Date.parse(`${until}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10) } as never;
    expect(reelFindings(seriesReel(id), last, { byHand: true }).join()).toBe('');
    expect(reelFindings(seriesReel(id), next, { byHand: true }).join()).not.toBe('');
    const item = { mediaKind: 'reel', reelId: `${id}-2027-01-04`, title: 'x', body: 'x', video: { sha256: 'a' } };
    expect(ownerOnlyFault({ ...item, scheduledAt: `${until}T20:00:00Z` })).toBeNull();
    expect(ownerOnlyFault({ ...item, scheduledAt: '2027-09-24T20:00:00Z' })).toMatch(/true only up to 2027-09-23/);
    expect(ownerOnlyFault(item)).toMatch(/true only up to/);
  }
});

it('counts a chapter that has not ended to the day, and never as if it had', () => {
  const later = { ...archive, today: '2027-09-24' } as never;
  expect(reelFindings(seriesReel('blank-spaces-rel-kelce'), later, { byHand: true }).join()).toMatch(/rel-kelce has 4 years/);
  const before = { ...archive, today: '2026-09-23' } as never;
  expect(reelFindings(seriesReel('blank-spaces-rel-kelce'), before, { byHand: true }).join()).toMatch(/rel-kelce has 2 years/);
  for (const words of ['Together forever.', 'It ended well.', 'For good, now.'])
    expect(check('blank-spaces-rel-kelce', (r) => void (r.text.at(-3).lines = [words]))).toMatch(/of a chapter that has not ended/);
  expect(check('blank-spaces-rel-harris', (r) => void (r.text.at(-3).lines = ['It ended well.']))).not.toMatch(/has not ended/);
});

it('says the fake name on a story of the archive that calls it one', () => {
  const { hook, turn } = SERIES['blank-spaces-rel-harris'];
  const stands = [hook[1]!, turn].flatMap(({ claims }) => claims.map((claim) => (claim as { story: string }).story));
  expect(new Set(stands).size).toBe(1);
  const story = archive.stories.get(stands[0]!) as unknown as { body: string | string[] };
  expect([story.body].flat().join(' ')).toMatch(/under the name Nils Sjöberg[\s\S]*pseudonym/);
  expect(check('blank-spaces-rel-harris', (r) => void (r.text.find((t: Reel) => t.lines[0] === 'Songwriter:').claims[1].field = 'summary'))).toMatch(/does not say that/);
});

it('never opens the two chapters the owner left out, and no reel plays what the one before it played', () => {
  const chapters = SERIES_ORDER.map(({ chapter }) => chapter);
  expect(chapters[0]).toBeNull();
  expect(new Set(chapters).size).toBe(16);
  expect(chapters).not.toContain('rel-kennedy');
  expect(chapters).not.toContain('single-2016');
  expect(chapters).not.toContain('rel-mayer');
  expect(SERIES_ORDER.map(({ id }) => id)).toEqual(expect.arrayContaining(ids));
  const ready = SERIES_ORDER.filter(({ id }) => Object.hasOwn(OWNER_ONLY_REELS, id));
  const pieces = ready.map(({ id }) => OWNER_ONLY_REELS[id as keyof typeof OWNER_ONLY_REELS].track.split('.')[1]);
  pieces.slice(1).forEach((piece, n) => expect(piece).not.toBe(pieces[n]));
});

it('knows what a queued reel of the series plays, by its name', () => {
  expect(seriesTrack('blank-spaces-2026-12-21')).toBe(OWNER_ONLY_REELS['blank-spaces'].track);
  expect(seriesTrack('blank-spaces-rel-harris-v3')).toBe(SERIES['blank-spaces-rel-harris'].track);
  const planned = SERIES_ORDER.find(({ id }) => id !== 'blank-spaces' && !Object.hasOwn(SERIES, id));
  if (planned) expect(seriesTrack(planned.id)).toBeUndefined();
  expect(seriesTrack('site-search-1989-2026-12-14')).toBeUndefined();
});

it('runs three a week from the teaser on, never two days running', () => {
  const plan = seriesSchedule('2026-12-19');
  expect(plan[0]).toEqual({ id: 'blank-spaces', chapter: null, day: '2026-12-21' });
  expect(plan).toHaveLength(16);
  const days = plan.map(({ day }) => Date.parse(day) / 86_400_000);
  days.slice(1).forEach((day, i) => expect(day - days[i]).toBeGreaterThanOrEqual(2));
  days.slice(3).forEach((day, i) => expect(day - days[i]).toBe(7));
});

it('says no length of Harry Styles, nor of the stretch before him, while the sources disagree on when he began', () => {
  for (const id of ['blank-spaces-single-2012', 'blank-spaces-rel-styles']) {
    const reel = SERIES[id as keyof typeof SERIES] as Reel;
    const said = [...reel.hook, reel.bar, reel.card, reel.turn, reel.crumb];
    const own = said.flatMap(({ claims = [] }: Reel) => claims).filter((claim: Reel) => claim.chapter === id.replace('blank-spaces-', ''));
    expect(said.flatMap(({ claims = [] }: Reel) => claims).length).toBeGreaterThan(2);
    expect(own.filter(({ fact }: Reel) => fact === 'months' || fact === 'years')).toEqual([]);
    expect(JSON.stringify(reel.sources)).toMatch(/October 2012/);
  }
  const before = SERIES['blank-spaces-single-2012' as keyof typeof SERIES] as Reel;
  expect([...before.hook, before.bar, before.card, before.turn].flatMap(({ lines }: Reel) => lines).join(' ')).not.toMatch(/single|solo/i);
});

it('gives the days of the plan, from the teaser on Friday 18 December, as the doc lists them', () => {
  const plan = Object.fromEntries(seriesSchedule('2026-12-18').map(({ id, day }) => [id, day]));
  const doc = readFileSync('docs/social/blank-spaces-series.md', 'utf8');
  const MONTHS = { Dec: '2026-12', Jan: '2027-01' } as Record<string, string>;
  const rows = [...doc.matchAll(/^\| \d+ \| (\S+)[^|]*\| \w{3} (\d+) (Dec|Jan) \|/gm)];
  expect(rows).toHaveLength(SERIES_ORDER.length);
  for (const [, chapter, date, month] of rows) {
    const id = chapter === 'the' ? 'blank-spaces' : `blank-spaces-${chapter}`;
    expect(plan[id]).toBe(`${MONTHS[month!]}-${date!.padStart(2, '0')}`);
  }
  expect(plan['blank-spaces-single-2011']).toBe('2026-12-23');
  expect(plan['blank-spaces-rel-hiddleston']).toBe('2026-12-28');
  expect(plan['blank-spaces-single-2010']).toBe('2027-01-13');
});
