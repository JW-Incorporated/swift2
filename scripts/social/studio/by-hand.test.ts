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
        void (r.scenes.grammys.item =
          'vault-speak-now-speak-now-sells-over-a-million-copies-in-a-single-week'),
      /does not cover it: scene "grammys" shows/,
    ],
    [
      'another chapter',
      (r) => void (r.scenes.chapter.chapter = 'single-2023'),
      /does not cover it: scene "chapter" opens single-2023/,
    ],
    [
      'another chapter in a claim',
      (r) => void (r.text[4].claims[0].chapter = 'single-2016'),
      /a claim names single-2016/,
    ],
    [
      'another scene',
      (r) => void (r.scenes.chapter = { scene: 'search', query: 'snake' }),
      /scene "chapter" is a search/,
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

it('says "nobody" on her own words, published while the chapter ran', () => {
  const { proof, lifted } = OWNER_ONLY_REELS['blank-spaces'];
  const { start, end } = archive.chapters.get('single-2013') as { start: string; end: string };
  expect(lifted.some((line) => line.includes(proof.says))).toBe(true);
  expect(proof.url).toMatch(/^https:/);
  expect(proof.date > start && proof.date < end).toBe(true);
  expect(check(changed((r) => void (r.text[1].claims[0].says = 'nobody')))).toMatch(/has no proof/);
  expect(check(changed((r) => void (r.text[1].claims = [])))).toMatch(/claims must be a list/);
  expect(check(changed((r) => void delete r.text[1].claims))).toMatch(/has no claim behind it/);
});

it('prints the years of a chapter only as they are, and lets it back no other number', () => {
  const years = (says: string) =>
    check(
      changed((r) => {
        const line = r.text.find(({ lines }: { lines: string[] }) => lines[0].startsWith('2011'));
        line.lines = [says];
        line.claims[0].says = says;
      }),
    );
  expect(years('2011 – 2013')).toMatch(/single-2011 runs from 2011 to 2012/);
  expect(years('three Grammys')).toMatch(/single-2011 runs from 2011 to 2012/);
});

it('counts the blank spaces on the timeline of the site, and lets the line say nothing else', async () => {
  const { SINGLE_PERIODS } = await import('../../../packages/experience/src/lenses.generated.ts');
  expect(SINGLE_PERIODS).toHaveLength(8);
  const line = timeline().text.find(({ claims }: Reel) => claims?.[0].count === 'solo');
  expect(line.lines.join(' ')).toBe('*Eight* blank spaces on her timeline.');
  const says = (words: string) =>
    check(
      changed((r) => {
        const it = r.text.find(({ claims }: Reel) => claims?.[0].count === 'solo');
        it.lines = [words];
        it.claims[0].says = words;
      }),
    );
  expect(says('nine blank spaces')).toMatch(/there are 8 blank spaces/);
  expect(says('eight breakups')).toMatch(/there are 8 blank spaces/);
});

it('says "another one" only of the solo chapter its song is filed in', () => {
  const claim = (change: object) =>
    check(
      changed((r) => {
        const it = r.text.find(({ claims }: Reel) => claims?.[0].song);
        Object.assign(it.claims[0], change);
      }),
    );
  expect(claim({})).toBe('');
  expect(claim({ chapter: 'single-2013' })).toMatch(
    /Teardrops on My Guitar is not filed in single-2013/,
  );
  expect(claim({ chapter: 'single-2008' })).toMatch(
    /single-2008 has no official or established source/,
  );
  expect(claim({ chapter: 'rel-alwyn' })).toMatch(/rel-alwyn/);
  expect(claim({ song: 'Our Song' })).toMatch(/the text does not name Our Song/);
  expect(claim({ says: 'one' })).toMatch(/only "another one"/);
});

it('names the oldest chapter without opening it', () => {
  const open = (chapter: string) =>
    check(changed((r) => void (r.scenes.chapter.chapter = chapter)));
  expect(open('single-2013')).toBe('');
  expect(open('single-early')).toMatch(/opens single-early/);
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
            scenes: { ...r.scenes, chapter: r.scenes[scene] },
            text: [text],
          }),
        ),
        {},
      );
    const harmless = { at: 0, len: 6, lines: ['Another one'], y: 300, size: 100 };
    const claims = [
      {
        says: 'Another one',
        story: 'vault-speak-now-mean-wins-two-grammys-the-same-night',
        chapter: 'single-2011',
      },
    ];
    expect(only('grammys', { ...harmless, claims })).toMatch(/a claim names a chapter/);
    expect(only('chapter', harmless)).toMatch(/open only to a reel made by hand/);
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
