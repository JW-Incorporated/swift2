import { describe, expect, it } from 'vitest';
import { loadSeed, main } from './page-inventory.mjs';
import {
  cityPages,
  datePages,
  inventoryMarkdown,
  MIN_TEXT,
  VERDICTS,
  pageInventory,
  releasePages,
  songPages,
  storyPages,
  theoryPages,
  tourPages,
  videoPages,
} from './lib/page-inventory.mjs';

const source = [{ source_url: 'https://example.com/a' }];
const long = 'x'.repeat(MIN_TEXT);
const song = (over = {}) => ({
  slug: 'a',
  trackTitle: 'A Song',
  writers: ['T'],
  note: long,
  sources: source,
  ...over,
});

describe('page inventory floors', () => {
  it('a song page needs a source, a writer and enough of our own text', () => {
    const out = songPages([
      song(),
      song({ slug: 'b', dossier: { whyItMatters: ['y'] } }),
      song({ slug: 'no-source', sources: [] }),
      song({ slug: 'bad-source', sources: [{ source_url: 'not a link' }] }),
      song({ slug: 'no-writer', writers: [] }),
      song({ slug: 'thin', note: 'short' }),
      song(),
    ]);
    expect(out).toMatchObject({ type: 'song', exists: false, candidates: 6, passing: 2 });
    expect(out.note).toMatch(/^1 of them/);
  });

  it('a music video of a listed song goes on the song page; other videos need their own text', () => {
    const out = videoPages(
      [
        { kind: 'music_video', relatedSongs: ['a song'], summary: long, sources: source },
        { kind: 'music_video', relatedSongs: ['Unlisted'], summary: long, sources: source },
        { kind: 'performance', relatedSongs: ['A Song'], summary: 'short', sources: source },
        { kind: 'documentary', relatedSongs: [], summary: long, sources: [] },
      ],
      [song()],
    );
    expect(out).toMatchObject({ candidates: 3, passing: 1 });
    expect(out.note).toMatch(/^1 music videos fold/);
  });

  it('a release needs a sourced tracklist; a theory a source and its claim and evidence', () => {
    expect(
      releasePages([
        { sources: source, tracklist: ['A'] },
        { sources: source, tracklist: [] },
        { sources: source },
        { sources: [], tracklist: ['A'] },
      ]),
    ).toMatchObject({ candidates: 4, passing: 1 });
    expect(
      theoryPages([
        { claim: long, evidence: '', outcome: 'confirmed', sources: source },
        { claim: long, evidence: '', outcome: 'open', sources: source },
        { claim: 'short', evidence: 'short', outcome: 'confirmed', sources: source },
        { claim: long, evidence: long, outcome: 'confirmed', sources: [] },
      ]),
    ).toMatchObject({ candidates: 4, passing: 2, note: '1 with a confirmed outcome' });
  });

  it('a show night is never a page; a city needs three nights on two tours', () => {
    const night = (city: string) => ({ city, country: 'US' });
    const tours = [
      {
        slug: 't1',
        sources: source,
        dates: [
          night('Nashville'),
          night('Nashville'),
          night('Tampa'),
          night('Tampa'),
          night('Tampa'),
        ],
      },
      { slug: 't2', sources: source, dates: [night('nashville'), night('Omaha')] },
      { slug: 't3', sources: [], dates: [night('Omaha')] },
    ];
    expect(tourPages(tours)).toMatchObject({
      candidates: 3,
      passing: 2,
      note: '8 show nights listed on them',
    });
    // Nashville: 3 nights on 2 tours. Tampa: 3 nights on 1 tour. Omaha: 2 nights on 2 tours.
    expect(cityPages(tours)).toMatchObject({ candidates: 3, passing: 1 });
  });

  it('a year needs ten stories and a month five; a story with no year is not counted', () => {
    const moments = [
      ...Array.from({ length: 10 }, (_, i) => ({ year: 2014, month: i < 5 ? 3 : 4 })),
      ...Array.from({ length: 9 }, () => ({ year: 2015, month: 1 })),
      { year: 2016 },
      { month: 2 },
    ];
    const [years, months] = datePages(moments);
    expect(years).toMatchObject({ type: 'year', candidates: 3, passing: 1 });
    expect(months).toMatchObject({ type: 'month', candidates: 3, passing: 3 });
  });

  it('a story counts when it is sourced, long enough and not covered by another', () => {
    const out = storyPages([
      { snippet: long, sourceUrl: 'https://example.com' },
      { snippet: 'short', moment: { context: long, sources: [{ url: 'https://example.com' }] } },
      { snippet: long },
      { snippet: 'short', sourceUrl: 'https://example.com' },
      { snippet: long, sourceUrl: 'https://example.com', coveredBy: 'other' },
    ]);
    expect(out).toMatchObject({ exists: true, candidates: 5, passing: 2 });
  });

  it('adds up what is built and what could be added, and prints one row for each type', () => {
    const inventory = pageInventory({
      moments: [{ year: 2014, month: 1, snippet: long, sourceUrl: 'https://example.com' }],
      tracks: [song()],
      videos: [],
      releases: [{ sources: source, tracklist: ['A'] }],
      theories: [],
      tours: [],
    });
    expect(inventory.existing).toBe(1);
    expect(inventory.addable).toBe(2);
    expect(inventory.heldBack).toBe(0);
    const md = inventoryMarkdown(inventory);
    expect(md).toContain('| song | no | 1 | 1 | build |');
    expect(md).toContain(
      'Built and above the floor: 1. Worth adding from the seed as it stands: 2. Held or ruled out, and not counted: 0.',
    );
    expect(md.split('\n').filter((line) => line.startsWith('| ')).length).toBe(
      inventory.rows.length + 1,
    );
  });

  it('a held or ruled-out page type clears the floor and is still left out of what could be added', () => {
    const night = (city: string) => ({ city, country: 'US' });
    const inventory = pageInventory({
      moments: [],
      tracks: [song()],
      // A standalone video with enough text, and a city with three nights on two tours: both clear their floor.
      videos: [{ kind: 'documentary', relatedSongs: [], summary: long, sources: source }],
      releases: [],
      theories: [],
      tours: [
        { slug: 't1', sources: source, dates: [night('Nashville'), night('Nashville')] },
        { slug: 't2', sources: source, dates: [night('Nashville')] },
      ],
    });
    const of = (type: string) => inventory.rows.find((r: { type: string }) => r.type === type);
    expect(of('video')).toMatchObject({ verdict: 'no', passing: 1 });
    expect(of('city')).toMatchObject({ verdict: 'hold', passing: 1 });
    // One song and two tours are worth building; the video and the city are not counted.
    expect(inventory.addable).toBe(3);
    expect(inventory.heldBack).toBe(2);
    expect(inventoryMarkdown(inventory)).toContain('| city | no | 1 | 1 | hold |');
  });

  it('every row carries a known verdict, and only the story pages are built', () => {
    const { rows } = pageInventory({
      moments: [],
      tracks: [],
      videos: [],
      releases: [],
      theories: [],
      tours: [],
    });
    for (const r of rows) expect(VERDICTS, r.type).toContain(r.verdict);
    expect(
      rows.filter((r: { exists: boolean }) => r.exists).map((r: { type: string }) => r.type),
    ).toEqual(['story']);
    expect(
      rows
        .filter((r: { verdict: string }) => r.verdict === 'build')
        .map((r: { type: string }) => r.type),
    ).toEqual(['song', 'release', 'theory', 'tour', 'year', 'month']);
  });
});

describe('page inventory over the real seed', () => {
  it('reads every folder, and what could be added stays smaller than what is built', async () => {
    const seed = await loadSeed();
    for (const key of ['moments', 'tracks', 'videos', 'releases', 'theories', 'tours'] as const) {
      expect(seed[key].length, key).toBeGreaterThan(0);
    }
    const inventory = pageInventory(seed);
    const of = (type: string) => inventory.rows.find((r: { type: string }) => r.type === type);
    expect(of('story').passing).toBeGreaterThan(800);
    expect(of('song').passing).toBeGreaterThan(200);
    expect(of('tour').candidates).toBe(6);
    // The seed supports a fraction more pages, not a multiple: fewer could be added than are built.
    expect(inventory.addable).toBeLessThan(inventory.existing);
    // Held and ruled-out types are in the rows and out of the total.
    const built = (verdict: string) =>
      inventory.rows
        .filter((r: { verdict: string }) => r.verdict === verdict)
        .reduce((n: number, r: { passing: number }) => n + r.passing, 0);
    expect(inventory.addable).toBe(built('build'));
    expect(inventory.heldBack).toBe(built('hold') + built('no'));
    expect(inventory.heldBack).toBeGreaterThan(0);
  });

  it('the CLI prints the table, or JSON on --json', async () => {
    const lines: string[] = [];
    expect(await main({ argv: [], log: (l: string) => lines.push(l) })).toBe(0);
    expect(lines[0]).toContain('| Page type | Built |');
    await main({ argv: ['--json'], log: (l: string) => lines.push(l) });
    expect(JSON.parse(lines[1]).rows.length).toBe(9);
  });
});
