// The "Blank Spaces" series (docs/social/blank-spaces-series.md): one reel for each chapter of that thread, in
// the order the owner set. This file is its data and nothing else: what a reel may show and every word it adds is
// written out here, and lib/owner-only-reels.mjs makes the owner's exception for each reel from it.
//
// Leaf module: the approval, the studio and the planner may all read it.

/** Every reel in order, the teaser first. One without an entry in SERIES is planned and cannot be rendered. */
export const SERIES_ORDER = Object.freeze([
  { id: 'blank-spaces', chapter: 'single-2013' },
  { id: 'blank-spaces-rel-gyllenhaal', chapter: 'rel-gyllenhaal' },
  { id: 'blank-spaces-single-2010', chapter: 'single-2010' },
  { id: 'blank-spaces-rel-harris', chapter: 'rel-harris' },
  { id: 'blank-spaces-rel-styles', chapter: 'rel-styles' },
  { id: 'blank-spaces-single-2008', chapter: 'single-2008' },
  { id: 'blank-spaces-rel-alwyn', chapter: 'rel-alwyn' },
  { id: 'blank-spaces-single-2012', chapter: 'single-2012' },
  { id: 'blank-spaces-rel-mayer', chapter: 'rel-mayer' },
  { id: 'blank-spaces-rel-hiddleston', chapter: 'rel-hiddleston' },
  { id: 'blank-spaces-single-2011', chapter: 'single-2011' },
  { id: 'blank-spaces-rel-lautner', chapter: 'rel-lautner' },
  { id: 'blank-spaces-single-early', chapter: 'single-early' },
  { id: 'blank-spaces-rel-jonas', chapter: 'rel-jonas' },
  { id: 'blank-spaces-single-2023', chapter: 'single-2023' },
  { id: 'blank-spaces-rel-kelce', chapter: 'rel-kelce' },
]);

/** Monday, Wednesday and Friday: three a week and never two days running. */
const SERIES_DAYS = [1, 3, 5];
const DAY_MS = 86_400_000;

/** `[{ id, chapter, day }]` from the first series day on or after `from` ("2026-12-21"). It queues nothing. */
export function seriesSchedule(from) {
  const out = [];
  for (let at = Date.parse(`${from}T00:00:00Z`); out.length < SERIES_ORDER.length; at += DAY_MS)
    if (SERIES_DAYS.includes(new Date(at).getUTCDay()))
      out.push({ ...SERIES_ORDER[out.length], day: new Date(at).toISOString().slice(0, 10) });
  return out;
}

/**
 * One entry per finished reel, by id.
 *
 * `name`: who the site's own card names; nobody else's name may be on screen. `song`: the chip the finger points
 * at. `zoom`: how large the site is shown, so that the open card still fits the safe area. `track`, `seed`: its
 * music. `accent`, `ink`: the era's colour and the dark ground behind the words. `grade`: how much brighter
 * than on the page the site is shown, 1.5 without it.
 * `photos`: pictures of her, by story, with where the camera looks. `hook` (two lines of thought), `bar`, `card`,
 * `turn`, `crumb` (two): the words, each `{ lines, size?, claims? }`. `next`: the chapter the crumb speaks of.
 * `sources`: what stands behind the dates of a chapter the site gives no source for.
 * `films`: sha256 of each finished file that may be queued; a new render adds its own.
 */
export const SERIES = Object.freeze({
  'blank-spaces-rel-gyllenhaal': {
    title: 'Three months, ten minutes',
    chapter: 'rel-gyllenhaal',
    next: 'single-2010',
    name: 'Jake Gyllenhaal',
    song: 'All Too Well (10 Minute Version)',
    zoom: 1.5,
    track: 'bank.gentle-piano.20',
    accent: '#f0c948',
    ink: '52,8,14',
    photos: {
      hook: { era: 'speak-now', item: 'vault-speak-now-the-speak-now-world-tour-opens-in-singapore', x: 0.5, y: 0.15 },
      turn: { era: 'evermore', item: 'vault-evermore-spotted-leaving-the-vmas-in-a-midnights-teasing-star-romper', x: 0.5, y: 0.2 },
      // The answer to the crumb, for who looks closely.
      crumb: { era: 'speak-now', item: 'vault-speak-now-speak-now-sells-over-a-million-copies-in-a-single-week', x: 0.45, y: 0.5, zoom: 1.25 },
    },
    hook: [
      { lines: ['*3* *months* on', 'the timeline.'], claims: [{ says: '3 months', chapter: 'rel-gyllenhaal', fact: 'months' }] },
      {
        lines: ['*10* *minutes*', 'in the song.'],
        claims: [{ says: '10 minutes', story: 'vault-evermore-all-too-well-10-minute-version-becomes-the-longest-song-ever', field: 'summary' }],
      },
    ],
    bar: { lines: ['Blink and', 'you *miss* *it.*'] },
    card: { lines: ['*Three* songs, though.'], size: 92, claims: [{ says: 'Three songs', chapter: 'rel-gyllenhaal', fact: 'songs' }] },
    turn: {
      lines: ['10:13. And it', 'went to *No.* *1.*'],
      claims: [
        { says: '10:13', story: 'vault-evermore-all-too-well-10-minute-version-becomes-the-longest-song-ever', field: 'body' },
        { says: 'No. 1', story: 'vault-evermore-all-too-well-10-minute-version-becomes-the-longest-song-ever', field: 'title' },
      ],
    },
    crumb: [{ lines: ['Next: a blank space', "that's a *whole* *album.*"], size: 92 }, { lines: ['Which album', 'is it?'] }],
    sources: {
      'rel-gyllenhaal': [
        { name: 'CBS News', url: 'https://www.cbsnews.com/news/taylor-swift-and-jake-gyllenhaal-split-report', says: 'the split, reported in the first days of January 2011' },
        { name: 'Entertainment Tonight', url: 'https://www.etonline.com/taylor-swifts-dating-history-a-timeline-of-her-most-famous-relationships-207470', says: 'the dates' },
      ],
    },
    films: ['9fb96c05b6b79ecfdb2f3bcf9a4c8b5f298d308d6f2f603949446a258154c349', '44463ea85a034e8554f6c316de687632b70dcfeb16a1ddee76e0927cd369fa81', '21fda29a5a5456aa4156747fd5807532b53f0c1c3855ea559bd664c636e5a0b5'],
  },
  'blank-spaces-rel-harris': {
    title: 'The song with the fake name',
    chapter: 'rel-harris',
    next: 'rel-styles',
    name: 'Calvin Harris',
    song: 'This Is What You Came For',
    zoom: 1.9,
    track: 'bank.sunny-strum.28',
    accent: '#7fd4f7',
    ink: '4,34,56',
    photos: {
      hook: { era: '1989', item: 'vault-1989-pulls-her-entire-catalog-from-spotify', x: 0.5, y: 0.3 },
      turn: { era: 'red', item: 'vault-red-welcome-to-new-york-with-the-proceeds-going-to-the-citys-sch', x: 0.5, y: 0.3 },
      crumb: { era: '1989', item: 'vault-1989-the-1989-world-tour-closes-in-melbourne-85-shows-250-7-milli', x: 0.52, y: 0.4 },
    },
    hook: [
      {
        lines: ['*15* *months.*', 'One song.'],
        claims: [
          { says: '15 months', chapter: 'rel-harris', fact: 'months' },
          { says: 'One song', chapter: 'rel-harris', fact: 'songs' },
        ],
      },
      {
        lines: ['She signed it with', 'a *fake* *name.*'],
        size: 100,
        // "under the name Nils Sjöberg ... She picked the pseudonym"
        claims: [{ says: 'name', story: 'vault-1989-nils-sj-berg-unmasked-she-secretly-wrote-calvin-harriss-bigg', field: 'body' }],
      },
    ],
    bar: { lines: ['Tap the', 'big *blue* block.'] },
    card: { lines: ['Yes. *That* song.'], size: 104 },
    turn: {
      lines: ['Songwriter:', '*Nils* *Sjöberg.*'],
      claims: [
        { says: 'Songwriter', story: 'vault-1989-nils-sj-berg-unmasked-she-secretly-wrote-calvin-harriss-bigg', field: 'summary' },
        { says: 'Nils Sjöberg', story: 'vault-1989-nils-sj-berg-unmasked-she-secretly-wrote-calvin-harriss-bigg', field: 'title' },
      ],
    },
    crumb: [{ lines: ['Next: the *shortest*', 'stretch on the bar.'], size: 96 }, { lines: ['Guess', '*who.*'] }],
    sources: {
      'rel-harris': [
        { name: 'CBS News', url: 'https://www.cbsnews.com/news/calvin-harris-confirms-taylor-swift-split', says: 'he confirmed the end himself on June 2, 2016' },
      ],
    },
    films: ['1ecd67be365219494b09358311222da299683f63307c386de8bd819f0b82e9d7', '5d912c2acf735dca43734390d0c126396d615e4e717f57f33e53368e983007a2', '7729496316e96a18a62d66a7ac38a8622bd1c2d53a855b7937d4590db3b59916'],
  },
  'blank-spaces-rel-alwyn': {
    title: 'The one that does not fit on the screen',
    chapter: 'rel-alwyn',
    next: 'single-2012',
    name: 'Joe Alwyn',
    song: 'Sweet Nothing',
    zoom: 1.3,
    track: 'bank.moody-guitar-beat.24',
    grade: 1.15,
    accent: '#c9b8ff',
    ink: '22,20,34',
    photos: {
      hook: { era: 'reputation', item: 'vault-reputation-she-leaves-big-machine-for-republic-and-owns-her-masters-goi', x: 0.5, y: 0.35 },
      turn: [
        { era: 'reputation', item: 'vault-reputation-a-disco-ball-balmain-look-for-the-2018-amas' },
        { era: 'lover', item: 'vault-lover-shes-billboards-first-ever-woman-of-the-decade' },
        { era: 'folklore', item: 'vault-folklore-folklore-makes-her-the-first-artist-to-top-both-charts-at-on' },
        { era: 'evermore', item: 'vault-evermore-folklore-makes-her-the-first-woman-to-win-album-of-the-year-', crossEra: 'Only the photo is shown, from the evermore months.' },
        { era: 'midnights', item: 'vault-midnights-midnights-debuts-at-no-1-on-the-billboard-200' },
      ],
      crumb: { era: 'lover', item: 'vault-lover-head-to-toe-plaid-at-the-miss-americana-sundance-premiere', x: 0.5, y: 0.35 },
    },
    hook: [
      { lines: ['This one *doesn’t*', '*fit* on the screen.'], size: 100, claims: [{ says: 'This one', chapter: 'rel-alwyn', fact: 'itself' }] },
    ],
    bar: { lines: ['We *tried.*'] },
    card: { lines: ['*Six* songs filed here.'], size: 92, claims: [{ says: 'Six songs', chapter: 'rel-alwyn', fact: 'songs' }] },
    turn: {
      lines: ['*Six* years.', '*Five* new albums.'],
      size: 106,
      claims: [
        { says: 'Six years', chapter: 'rel-alwyn', fact: 'years' },
        { says: 'Five new albums', chapter: 'rel-alwyn', fact: 'albums' },
      ],
    },
    crumb: [
      {
        lines: ['Next: *two* months,', '*two* songs.'],
        size: 106,
        claims: [
          { says: 'two months', chapter: 'single-2012', fact: 'months' },
          { says: 'two songs', chapter: 'single-2012', fact: 'songs' },
        ],
      },
      { lines: ['Which', '*two* songs?'], claims: [{ says: 'two songs', chapter: 'single-2012', fact: 'songs' }] },
    ],
    sources: {
      'rel-alwyn': [
        { name: 'Entertainment Tonight', url: 'https://www.etonline.com/joe-alwyn-breaks-his-silence-on-taylor-swift-breakup-i-have-made-peace-with-that-227482', says: 'his own words to The Times: over six and a half years; the end reported on April 8, 2023' },
      ],
      'single-2012': [
        { name: 'E! News', url: 'https://www.eonline.com/news/357246/taylor-swift-and-conor-kennedy-breakup-anatomy-of-a-split', says: 'where it begins, October 2012' },
        { name: 'Yahoo Entertainment', url: 'https://www.yahoo.com/entertainment/music/articles/taylor-swift-dating-history-jake-172100349.html', says: 'where it ends, December 2012' },
      ],
    },
    films: ['029d27bed935dd7107d20a1786cf649ef2533f0de22c82bd037c164cf5de0ff3', 'd1fd1fd49fefbcdb9016f3086346998bd7e4893f4d015cd4a643723eae0a4384', 'a4bd8294b8bbdb8b5f0a8b83cb1a4496a0b62662c9829aa721862b2471674253'],
  },
});

/** What the teaser plays; the rest of it is in owner-only-reels.mjs. */
export const TEASER_TRACK = 'bank.moody-guitar-beat.24';

/** The track of the teaser or a series reel by the name it is queued under, which may have a date behind it. For the planner's memory. */
export const seriesTrack = (reelId) => {
  // The longest name first: every reel of the series begins with the teaser's.
  const ids = SERIES_ORDER.map(({ id }) => id).sort((a, b) => b.length - a.length);
  const id = ids.find((name) => reelId === name || String(reelId).startsWith(`${name}-`));
  return id === 'blank-spaces' ? TEASER_TRACK : SERIES[id]?.track;
};

/** On every last picture: where this is, and who made it. */
export const SERIES_FOOT = ['longlivets.com', 'made by fans'];

export const plain = (lines) => lines.join(' ').replaceAll('*', '');

/** Every word the reel adds, in the order studio/by-hand/series.mjs lays them out. */
const wordsOf = ({ hook, bar, card, turn, crumb }) => [
  ...[...hook, bar, card, turn, ...crumb].map(({ lines }) => plain(lines)),
  ...SERIES_FOOT,
];

/** The exception of one series reel, in the form of lib/owner-only-reels.mjs. */
export const seriesException = ({ chapter, next, name, track, seed, photos, hook, sources, films, ...words }) => ({
  track,
  seed,
  tells: [...new Set([...hook, words.bar, words.card, words.turn, ...words.crumb].flatMap(({ claims = [] }) => claims.flatMap(({ story }) => story ?? [])))],
  stories: Object.fromEntries(Object.values(photos).flat().map(({ item }) => [item, null])),
  chapters: [chapter, next],
  opens: [chapter],
  name,
  sources,
  texts: wordsOf({ hook, ...words }),
  lifted: [],
  hook: hook.map(({ lines }) => plain(lines)).join(' '),
  films,
});
