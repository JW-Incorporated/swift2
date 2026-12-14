// The one exception to "never her private life": what it opens, and for whom.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { SERIES } from '../lib/blank-spaces-series.mjs';
import { OWNER_ONLY_REELS } from '../lib/owner-only-reels.mjs';
import { makePiece } from '../planner/make.mjs';
import { loadArchive } from './archive.mjs';
import { chapterFault, excusedArchive } from './by-hand.mjs';
import { reelFindings } from './check-reel.mjs';
import { addBankTrack } from './music/bank.mjs';
import { renderReel } from './render-reel.mjs';

const FILE = 'scripts/social/studio/by-hand/blank-spaces.json';
const timeline = () => JSON.parse(readFileSync(FILE, 'utf8'));
type Reel = ReturnType<typeof timeline>;
let archive: Awaited<ReturnType<typeof loadArchive>>;
beforeAll(async () => {
  addBankTrack(timeline().track);
  archive = await loadArchive();
}, 60_000);
const check = (reel: Reel, options: { byHand?: boolean } = { byHand: true }) =>
  reelFindings(reel, archive, options).join(' | ');
const changed = (change: (reel: Reel) => void) => {
  const reel = timeline();
  change(reel);
  return reel;
};

it('is the teaser and its series, and no other reel', () => {
  expect(Object.keys(OWNER_ONLY_REELS)).toEqual(['blank-spaces', ...Object.keys(SERIES)]);
  expect(check(timeline())).toBe('');
});

describe('covers nothing but what is written out', () => {
  it.each<[string, (reel: Reel) => void, RegExp]>([
    ['another id', (r) => void (r.id = 'blank-spaces-2'), /no reel "blank-spaces-2" made by hand/],
    [
      'another word',
      (r) => void (r.text[2].lines = ['We call that', 'a *gap.*']),
      /its words are not/,
    ],
    [
      'a word more',
      (r) => void r.text.push({ at: 0, len: 4, lines: ['Hello'], y: 900 }),
      /its words are not/,
    ],
    [
      'another story',
      (r) =>
        void (r.scenes.stare.item =
          'vault-speak-now-speak-now-sells-over-a-million-copies-in-a-single-week'),
      /does not cover it: scene "stare" shows/,
    ],
    [
      'another chapter',
      (r) => void (r.scenes.solo.chapter = 'single-2023'),
      /does not cover it: scene "solo" opens single-2023/,
    ],
    [
      'a chapter it only names',
      (r) => void (r.scenes.joe.chapter = 'rel-hiddleston'),
      /scene "joe" opens rel-hiddleston/,
    ],
    [
      'another stop on the bar',
      (r) => void (r.scenes.joe.first = 'rel-kennedy'),
      /scene "joe" stops at rel-kennedy/,
    ],
    [
      'more of the list',
      (r) => void (r.scenes.rows.from = 'rel-kennedy'),
      /scene "rows" lists the chapters from rel-kennedy/,
    ],
    [
      'another chapter in a claim',
      (r) => void (r.text[1].claims[0].chapter = 'single-2016'),
      /a claim names single-2016/,
    ],
    [
      'another scene',
      (r) => void (r.scenes.joe = { scene: 'search', query: 'snake' }),
      /scene "joe" is a search/,
    ],
    ['other music', (r) => void (r.track = 'shed'), /plays shed/],
  ])('not %s', (_name, change, why) => expect(check(changed(change))).toMatch(why));

  it('excuses one phrase of one story, and no other word in it', () => {
    const [id] = Object.keys(OWNER_ONLY_REELS['blank-spaces'].stories);
    const story = archive.stories.get(id) as { body: string[] };
    const body = [...story.body, 'Her boyfriend laughed.'];
    const added = { ...archive, stories: new Map(archive.stories).set(id, { ...story, body }) };
    expect(reelFindings(timeline(), added, { byHand: true }).join()).toContain('private life');
    const excused = excusedArchive('blank-spaces', archive).stories;
    expect(
      [...excused].filter(([key, value]) => value !== archive.stories.get(key)).map(([key]) => key),
    ).toEqual([id]);
  });

  it('names only a chapter that is over, sourced and without hearsay', () => {
    const good = archive.chapters.get('single-2013');
    expect(chapterFault(good)).toBeNull();
    expect(chapterFault({ ...good, end: null })).toMatch(/not ended/);
    expect(chapterFault({ ...good, sources: [] })).toMatch(/source/);
    expect(chapterFault({ ...good, note: 'Reportedly single.' })).toMatch(/Reportedly/);
    const gone = { ...archive, chapters: new Map() };
    expect(reelFindings(timeline(), gone, { byHand: true }).join()).toContain(
      'not a chapter in the archive',
    );
  });
});

const claimOf = (reel: Reel, match: object) =>
  reel.text
    .flatMap(({ claims = [] }: Reel) => claims)
    .find((claim: Reel) => Object.entries(match).every(([key, value]) => claim[key] === value));

it('never calls a single stretch a blank space: that is the name of the whole map', () => {
  const said = Object.values(OWNER_ONLY_REELS).flatMap(({ texts }) => texts);
  const titles = [timeline(), ...Object.values(SERIES)].map(({ title }) => title);
  expect(titles.filter((title) => /blank space/i.test(title))).toEqual([]);
  expect(said.filter((line) => /blank space/i.test(line))).toEqual([
    'Blank Spaces, named after the song.',
  ]);
  expect(said.filter((line) => line.includes('?'))).toEqual([]);
});

it('counts relationships, single stretches and songs on the timeline of the site', async () => {
  const { RELATIONSHIPS, SINGLE_PERIODS } =
    await import('../../../packages/experience/src/lenses.generated.ts');
  const songs = [...RELATIONSHIPS, ...SINGLE_PERIODS].flatMap((chapter) => chapter.songs);
  expect([RELATIONSHIPS.length, SINGLE_PERIODS.length, songs.length]).toEqual([10, 8, 39]);
  expect(new Set(songs.map(({ title }) => title)).size).toBe(39);
  const fewer = new Map(archive.chapters);
  fewer.delete('rel-jonas');
  const found = reelFindings(timeline(), { ...archive, chapters: fewer }, { byHand: true }).join();
  expect(found).toMatch(/there are 9 relationships/);
  expect(found).toMatch(/there are 37 songs/);
  const says = (count: string, words: string) =>
    check(changed((r) => void (claimOf(r, { count }).says = words)));
  expect(says('solo', '8 single')).toMatch(/there are 8 single stretches/);
  expect(says('solo', '10 relationships')).toMatch(/there are 8 single stretches/);
});

it('gives the lengths of the two chapters it compares as the site does', () => {
  const longer = (id: string, end: string) => {
    const chapter = archive.chapters.get(id) as object;
    const chapters = new Map(archive.chapters).set(id, { ...chapter, end } as never);
    return reelFindings(timeline(), { ...archive, chapters }, { byHand: true }).join();
  };
  expect(longer('rel-hiddleston', '2016-10-06')).toMatch(/rel-hiddleston has 4 months/);
  expect(longer('rel-alwyn', '2022-04-08')).toMatch(/rel-alwyn has 5 years/);
  expect(longer('single-2013', '2016-03-01')).toMatch(/single-2013 has 3 years/);
});

it('says "1989 came out" of a stretch in which it did', () => {
  const { start, end } = archive.chapters.get('single-2013') as { start: string; end: string };
  const { start: out } = archive.eras.find(({ id }: Reel) => id === '1989') as { start: string };
  expect(out > start && out < end).toBe(true);
});

it('stands every line about her private life on a count, or on a story listed for it', () => {
  expect(check(changed((r) => void (claimOf(r, { fact: 'calendar' }).fact = 'itself')))).not.toBe(
    '',
  );
  const other = { says: 'Two years', story: 'vault-red-x', field: 'title' };
  expect(
    check(
      changed(
        (r) => void (r.text.find((t: Reel) => t.lines[1] === '*1989* came out.').claims[0] = other),
      ),
    ),
  ).toMatch(/"Two years" has no proof/);
});

it('refuses a line about her private life that lost its claims', () => {
  const { lifted, bare } = OWNER_ONLY_REELS['blank-spaces'];
  const counted = lifted.filter((line) => !bare.includes(line));
  expect(counted).toHaveLength(4);
  for (const line of counted)
    expect(
      check(
        changed((r) => {
          const at = r.text.find(({ lines }: Reel) => lines.join(' ').replaceAll('*', '') === line);
          delete at.claims;
        }),
      ),
    ).toContain(`"${line}" has no claim behind it`);
});

it('opens, stops and lists only where the exception says', () => {
  for (const [scene, key, why] of [
    ['joe', 'first', 'stops at'],
    ['rows', 'from', 'lists the chapters from'],
  ] as const)
    for (const id of ['rel-jonas', 'rel-kennedy', 'single-2016'])
      expect(check(changed((r) => void (r.scenes[scene][key] = id)))).toContain(
        `scene "${scene}" ${why} ${id}`,
      );
});

it('counts calendar months as the label on the site does, from both ends', () => {
  const his = archive.chapters.get('rel-hiddleston') as object;
  const moved = (dates: object) => {
    const chapters = new Map(archive.chapters).set('rel-hiddleston', { ...his, ...dates } as never);
    return reelFindings(timeline(), { ...archive, chapters }, { byHand: true }).join();
  };
  expect(moved({})).toBe('');
  expect(moved({ start: '2016-06-30', end: '2016-09-01' })).toBe('');
  expect(moved({ start: '2016-05-31' })).toMatch(/rel-hiddleston has 4 months/);
  expect(moved({ end: '2016-08-31' })).toMatch(/rel-hiddleston has 2 months/);
});

describe('the planner', () => {
  it('cannot pass the hand-made reel, whole or under another name', () => {
    expect(check(timeline(), {})).toMatch(/renders only with --by-hand/);
    const renamed = check(
      changed((r) => void (r.id = 'planned')),
      {},
    );
    expect(renamed).toMatch(/touches her private life/);
    expect(renamed).toMatch(/single-2013 is from a thread about her private life/);
  });

  it('cannot use one piece of it either', () => {
    const only = (scene: string, text: object) =>
      check(
        changed((r) =>
          Object.assign(r, {
            id: 'planned',
            scenes: Object.fromEntries(
              Object.keys(r.scenes).map((name) => [name, r.scenes[scene]]),
            ),
            text: [text],
          }),
        ),
        {},
      );
    const harmless = { at: 0, len: 6, lines: ['Another one'], y: 300, size: 100 };
    const claims = [
      {
        says: 'Another one',
        chapter: 'single-2011',
        fact: 'itself',
      },
    ];
    expect(only('stare', { ...harmless, claims })).toMatch(/a claim names a chapter/);
    const counted = {
      ...harmless,
      lines: ['39 songs'],
      claims: [{ says: '39 songs', count: 'songs' }],
    };
    expect(only('stare', counted)).toMatch(/a claim names a chapter or counts them/);
    expect(only('solo', harmless)).toMatch(/single-2013 .*open only to a reel made by hand/);
    expect(only('joe', harmless)).toMatch(/rel-hiddleston .*open only to a reel made by hand/);
    expect(only('rows', harmless)).toMatch(/rel-harris .*open only to a reel made by hand/);
    expect(only('stare', harmless)).toMatch(/scene "stare": .*touches/);
  });

  it('never asks for the exception, and the renderer refuses it for any other file', async () => {
    let asked: object = {};
    const render = async (options: object) => {
      asked = options;
      throw new Error('seen');
    };
    await expect(
      makePiece(
        { reel: timeline() } as never,
        { outDir: '.', workDir: (await import('node:os')).tmpdir(), render } as never,
      ),
    ).rejects.toThrow('seen');
    expect(asked).toHaveProperty('reelFile');
    expect(asked).not.toHaveProperty('byHand');
    const { mkdtempSync } = await import('node:fs');
    const outDir = mkdtempSync(`${(await import('node:os')).tmpdir()}/by-hand-`);
    const other = 'scripts/social/studio/reels/the-snake.json';
    const start = { outDir, baseUrl: 'http://localhost:9', refilm: [], workers: 1, proof: 1 };
    await expect(
      renderReel({ ...start, reelFile: other, byHand: 'blank-spaces' } as never),
    ).rejects.toThrow(/not the hand-made reel/);
    await expect(
      renderReel({ ...start, reelFile: other, byHand: 'the-snake' } as never),
    ).rejects.toThrow(/not the hand-made reel/);
  });
});
