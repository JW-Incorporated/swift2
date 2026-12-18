// The "Blank Spaces" series (docs/social/blank-spaces-series.md): the teaser with the whole map, then one reel for
// each chapter of it: who, when, how long to scale, and the songs filed there. This file is its data and nothing else: what a reel may show and every word it adds is
// written out here, and lib/owner-only-reels.mjs makes the owner's exception for each reel from it.
//
// Leaf module: the approval, the studio and the planner may all read it.

/** Every reel in order, the teaser with the whole map first. `rel-kennedy`, `single-2016` and `rel-mayer` have none: neither of them has said in public that they dated. Where it can, a reel is followed by the one next to it on the bar. One without an entry in SERIES is planned and cannot be rendered. */
export const SERIES_ORDER = Object.freeze([
  { id: 'blank-spaces', chapter: null },
  { id: 'blank-spaces-rel-gyllenhaal', chapter: 'rel-gyllenhaal' },
  { id: 'blank-spaces-single-2011', chapter: 'single-2011' },
  { id: 'blank-spaces-rel-harris', chapter: 'rel-harris' },
  { id: 'blank-spaces-rel-hiddleston', chapter: 'rel-hiddleston' },
  { id: 'blank-spaces-rel-alwyn', chapter: 'rel-alwyn' },
  { id: 'blank-spaces-single-2023', chapter: 'single-2023' },
  { id: 'blank-spaces-rel-kelce', chapter: 'rel-kelce' },
  { id: 'blank-spaces-rel-jonas', chapter: 'rel-jonas' },
  { id: 'blank-spaces-single-2008', chapter: 'single-2008' },
  { id: 'blank-spaces-rel-lautner', chapter: 'rel-lautner' },
  { id: 'blank-spaces-single-2010', chapter: 'single-2010' },
  { id: 'blank-spaces-single-2012', chapter: 'single-2012' },
  { id: 'blank-spaces-rel-styles', chapter: 'rel-styles' },
  { id: 'blank-spaces-single-2013', chapter: 'single-2013' },
  { id: 'blank-spaces-single-early', chapter: 'single-early' },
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

/** Behind his dates, for which the site gives no source: the teaser and the reel before his speak of them. */
export const HIDDLESTON_SOURCES = [
  { name: 'CBS News', url: 'https://www.cbsnews.com/news/taylor-swift-and-tom-hiddleston-split-up', says: 'September 6, 2016: over after three months together, first linked in June' },
  { name: 'TIME', url: 'https://time.com/4481115/taylor-swift-tom-hiddleston-break-up/', says: 'three months; public in June 2016' },
];

/** Behind his dates: the reel before his and his own speak of them. */
const HARRIS_SOURCES = [
  { name: 'CBS News', url: 'https://www.cbsnews.com/news/calvin-harris-confirms-taylor-swift-split', says: 'he confirmed the end himself on June 2, 2016' },
];

/**
 * Behind Harry Styles's chapter, and the end of the one before it. They agree on the end, January 2013, and not on
 * the start: late 2012, or October 2012, before the site's December. So no film says how long it was, or how long
 * the stretch before it.
 */
const STYLES_SOURCES = [
  { name: 'TODAY', url: 'https://www.today.com/popculture/taylor-swift-harry-styles-relationship-timeline-rcna122164', says: 'dated from late 2012 until early 2013; the Virgin Islands breakup in January 2013' },
  { name: 'Entertainment Tonight', url: 'https://www.etonline.com/taylor-swifts-dating-history-a-timeline-of-her-most-famous-relationships-207470', says: 'from October 2012 to January 2013, earlier than the site has it' },
];

const RED_WEEK = 'vault-red-red-sells-1-2-million-copies-the-biggest-week-in-a-decade';
const WEEK_1989 = 'vault-1989-1989-becomes-her-third-million-copy-opening-week';
const RED_TOUR_OPENS = 'vault-red-the-red-tour-opens-with-ed-sheeran-in-omaha';
/** Behind Jake Gyllenhaal's dates, which the site gives no source for. */
const SERIES_SOURCES_GYLLENHAAL = [
  { name: 'CBS News', url: 'https://www.cbsnews.com/news/taylor-swift-and-jake-gyllenhaal-split-report', says: 'the split, reported in the first days of January 2011' },
  { name: 'Entertainment Tonight', url: 'https://www.etonline.com/taylor-swifts-dating-history-a-timeline-of-her-most-famous-relationships-207470', says: 'the dates' },
];

/** Behind Joe Jonas's dates: she spoke of him herself at the time. */
const JONAS_SOURCES = [
  { name: 'People', url: 'https://uk.news.yahoo.com/taylor-swift-joe-jonas-relationship-180157645.html', says: 'July to October 2008' },
  { name: 'W Magazine', url: 'https://www.wmagazine.com/story/taylor-swift-joe-jonas-ellen', says: 'she spoke of it herself on Ellen in 2008' },
];

/** Behind Taylor Lautner's dates: his own words of their time together. Never what they say of how it ended. */
const LAUTNER_SOURCES = [
  { name: 'People', url: 'https://ca.news.yahoo.com/taylor-lautner-says-ex-taylor-213326895.html', says: 'his own words, December 2023, of their time together; they dated in the fall of 2009' },
  { name: 'Yahoo Entertainment', url: 'https://www.yahoo.com/entertainment/taylor-swift-taylor-lautner-relationship-130738009.html', says: 'Us Weekly: a three-month romance, over in late December 2009' },
];

/**
 * One entry per finished reel, by id.
 *
 * `name`: who the site's own card names; nobody else's name may be on screen. `song`: the chip the finger points
 * at. `zoom`: how large the site is shown, so that the open card still fits the safe area. `track`, `seed`: its
 * music. `accent`, `ink`: the era's colour and the dark ground behind the words. `grade`: how much brighter
 * than on the page the site is shown, 1.5 without it.
 * `photos`: pictures of her, by story, with where the camera looks; `picture` names another photo of that story in our library, shown in place of the card's own; `whole` shows the photo uncut, where the card crops it. `hook` (two lines of thought), `bar`, `card`,
 * `turn`, `crumb`: the words, each `{ lines, size?, claims? }`. `next`: the chapter the crumb speaks of, the one
 * that follows on the bar; null where that one has no reel, or this is the last on the bar, and the crumb speaks of the bar.
 * `sources`: what stands behind the dates of a chapter the site gives no source for.
 * `until`: the last day the words of a chapter that has not ended are true, so the last day it may be posted.
 * `films`: sha256 of each finished file that may be queued; a new render adds its own. `retired`: those that may not any more.
 */
export const SERIES = Object.freeze({
  'blank-spaces-rel-gyllenhaal': {
    title: 'Three months, ten minutes',
    chapter: 'rel-gyllenhaal',
    next: 'single-2011',
    name: 'Jake Gyllenhaal',
    song: 'All Too Well (10 Minute Version)',
    zoom: 1.5,
    track: 'bank.gentle-piano.20',
    accent: '#f0c948',
    ink: '52,8,14',
    photos: {
      hook: { era: 'speak-now', item: 'vault-speak-now-the-speak-now-world-tour-opens-in-singapore', x: 0.5, y: 0.15 },
      turn: { era: 'evermore', item: 'vault-evermore-spotted-leaving-the-vmas-in-a-midnights-teasing-star-romper', x: 0.5, y: 0.2 },
      crumb: { era: 'speak-now', item: 'vault-speak-now-speak-now-sells-over-a-million-copies-in-a-single-week', x: 0.45, y: 0.5, zoom: 1.25 },
    },
    hook: [
      { lines: ['*3* *months* on', 'the timeline.'], claims: [{ says: '3 months', chapter: 'rel-gyllenhaal', fact: 'months' }] },
      {
        lines: ['*10* *minutes*', 'in the song.'],
        claims: [{ says: '10 minutes', story: 'vault-evermore-all-too-well-10-minute-version-becomes-the-longest-song-ever', field: 'summary' }],
      },
    ],
    bar: { lines: ['Jake Gyllenhaal,', '*to* *scale.*'] },
    card: { lines: ['*Three* songs, though.'], size: 92, claims: [{ says: 'Three songs', chapter: 'rel-gyllenhaal', fact: 'songs' }] },
    turn: {
      lines: ['10:13. And it', 'went to *No.* *1.*'],
      claims: [
        { says: '10:13', story: 'vault-evermore-all-too-well-10-minute-version-becomes-the-longest-song-ever', field: 'body' },
        { says: 'No. 1', story: 'vault-evermore-all-too-well-10-minute-version-becomes-the-longest-song-ever', field: 'title' },
      ],
    },
    crumb: { lines: ['Next on the bar:', '*18* *months* single.'], size: 106, claims: [{ says: '18 months', chapter: 'single-2011', fact: 'months' }] },
    sources: { 'rel-gyllenhaal': SERIES_SOURCES_GYLLENHAAL },
    films: ['34916d053a53fca3f40824f078442806b9714ca0ba0634069e4c846e18b6d2de'],
    retired: ['9fb96c05b6b79ecfdb2f3bcf9a4c8b5f298d308d6f2f603949446a258154c349', '44463ea85a034e8554f6c316de687632b70dcfeb16a1ddee76e0927cd369fa81', '21fda29a5a5456aa4156747fd5807532b53f0c1c3855ea559bd664c636e5a0b5'],
  },
  // The bar goes on to a stretch that is not named, so the crumb speaks of the bar.
  'blank-spaces-single-2011': {
    title: 'Eighteen months on her own',
    chapter: 'single-2011',
    next: null,
    song: 'Mean',
    zoom: 1.5,
    track: 'bank.moody-guitar-beat.24',
    accent: '#c992e0',
    ink: '32,8,44',
    photos: {
      hook: { era: 'speak-now', item: 'vault-speak-now-long-live-a-love-song-to-her-band', x: 0.5, y: 0.3 },
      turn: { era: 'speak-now', item: 'vault-speak-now-mean-wins-two-grammys-the-same-night', x: 0.45, y: 0.3 },
    },
    hook: [{ lines: ['*18* *months*', 'on her own.'], claims: [{ says: '18 months', chapter: 'single-2011', fact: 'months' }] }],
    bar: { lines: ['On her own,', '*to* *scale.*'] },
    card: { lines: ['*Three* songs filed here.'], size: 86, claims: [{ says: 'Three songs', chapter: 'single-2011', fact: 'songs' }] },
    turn: {
      lines: ['*Mean* won *two*', '*Grammys* in it.'],
      claims: [{ says: 'two', story: 'vault-speak-now-mean-wins-two-grammys-the-same-night', field: 'title' }],
    },
    // The site's own note on these months: "The Speak Now World Tour, fully solo."
    crumb: { lines: ['A world tour, and', 'every song *hers.*'], size: 100 },
    films: ['e4be65f018c49ba9532c52ef51db832c4861217782405741a3a582525babde67'],
    retired: [],
  },
  'blank-spaces-rel-harris': {
    title: 'The song with the fake name',
    chapter: 'rel-harris',
    next: 'rel-hiddleston',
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
    bar: { lines: ['Calvin Harris,', '*to* *scale.*'] },
    card: { lines: ['Yes. *That* song.'], size: 104 },
    turn: {
      lines: ['Songwriter:', '*Nils* *Sjöberg.*'],
      claims: [
        { says: 'Songwriter', story: 'vault-1989-nils-sj-berg-unmasked-she-secretly-wrote-calvin-harriss-bigg', field: 'summary' },
        { says: 'Nils Sjöberg', story: 'vault-1989-nils-sj-berg-unmasked-she-secretly-wrote-calvin-harriss-bigg', field: 'title' },
      ],
    },
    crumb: { lines: ['Next on the bar:', '*three* months.'], size: 106, claims: [{ says: 'three months', chapter: 'rel-hiddleston', fact: 'calendar' }] },
    sources: {
      'rel-hiddleston': HIDDLESTON_SOURCES,
      'rel-harris': HARRIS_SOURCES,
    },
    films: ['336294e84dbb363d49a6a55a10c601d03da3d995898fb85d9e3a13a89cfc0894'],
    retired: ['1ecd67be365219494b09358311222da299683f63307c386de8bd819f0b82e9d7', '5d912c2acf735dca43734390d0c126396d615e4e717f57f33e53368e983007a2', '7729496316e96a18a62d66a7ac38a8622bd1c2d53a855b7937d4590db3b59916'],
  },
  // After him the bar goes on to a stretch with no reel, so the crumb speaks of the bar.
  'blank-spaces-rel-hiddleston': {
    title: 'Three months, one song',
    chapter: 'rel-hiddleston',
    next: null,
    name: 'Tom Hiddleston',
    song: 'Getaway Car',
    zoom: 1.9,
    track: 'bank.gentle-piano.20',
    accent: '#d9d9e3',
    ink: '18,18,24',
    photos: {
      hook: { era: '1989', item: 'vault-1989-the-1989-world-tour-closes-in-melbourne-85-shows-250-7-milli', x: 0.5, y: 0.35 },
      turn: { era: '1989', item: 'vault-1989-one-show-in-2017-super-saturday-night-in-houston', x: 0.5, y: 0.3 },
    },
    hook: [{ lines: ['*Three* *months*', 'on the bar.'], claims: [{ says: 'Three months', chapter: 'rel-hiddleston', fact: 'calendar' }] }],
    bar: { lines: ['Tom Hiddleston,', '*to* *scale.*'] },
    card: { lines: ['*One* song filed here.'], size: 92, claims: [{ says: 'One song', chapter: 'rel-hiddleston', fact: 'songs' }] },
    turn: { lines: ['*Getaway* *Car*,', 'on *reputation.*'] },
    // The site's own note: "Getaway Car" and reputation were already loading.
    crumb: { lines: ['It was already', 'on its *way.*'], size: 104 },
    sources: { 'rel-hiddleston': HIDDLESTON_SOURCES },
    films: [],
    retired: [],
  },
  'blank-spaces-rel-alwyn': {
    title: 'The one that does not fit on the screen',
    chapter: 'rel-alwyn',
    next: 'single-2023',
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
    bar: { lines: ['Joe Alwyn,', '*to* *scale.*'] },
    card: { lines: ['*Six* songs filed here.'], size: 92, claims: [{ says: 'Six songs', chapter: 'rel-alwyn', fact: 'songs' }] },
    turn: {
      lines: ['*Six* years.', '*Five* new albums.'],
      size: 106,
      claims: [
        { says: 'Six years', chapter: 'rel-alwyn', fact: 'years' },
        { says: 'Five new albums', chapter: 'rel-alwyn', fact: 'albums' },
      ],
    },
    // The site's own note on these months names a reported romance, so they are not called single.
    crumb: {
      lines: ['Next on the bar:', '*5* months, *3* songs.'],
      size: 104,
      claims: [
        { says: '5 months', chapter: 'single-2023', fact: 'months' },
        { says: '3 songs', chapter: 'single-2023', fact: 'songs' },
      ],
    },
    sources: {
      'rel-alwyn': [
        { name: 'Entertainment Tonight', url: 'https://www.etonline.com/joe-alwyn-breaks-his-silence-on-taylor-swift-breakup-i-have-made-peace-with-that-227482', says: 'his own words to The Times: over six and a half years; the end reported on April 8, 2023' },
      ],
    },
    films: ['6a10c4d2ea447105bec6582ff5defda6a169e2421a7c58e9d43e4ff125d8090d'],
    retired: ['029d27bed935dd7107d20a1786cf649ef2533f0de22c82bd037c164cf5de0ff3', 'd1fd1fd49fefbcdb9016f3086346998bd7e4893f4d015cd4a643723eae0a4384', 'a4bd8294b8bbdb8b5f0a8b83cb1a4496a0b62662c9829aa721862b2471674253'],
  },
  // No length, and never called single: the sources disagree on when the stretch after it began (STYLES_SOURCES).
  'blank-spaces-single-2012': {
    title: 'Red came out right here',
    chapter: 'single-2012',
    next: 'rel-styles',
    song: '22',
    // At more, the tap on this thin stretch lands nearer the middle of the one after it.
    zoom: 1.2,
    track: 'bank.sunny-strum.24',
    accent: '#ff6b78',
    ink: '58,6,16',
    photos: {
      hook: { era: 'red', item: 'vault-red-taking-over-times-square-on-good-morning-america-one-day-aft', picture: 'site-red-18949c493a', x: 0.5, y: 0.3 },
      turn: { era: 'red', item: 'vault-red-the-circus-themed-grammy-opener', x: 0.5, y: 0.3 },
      crumb: { era: 'red', item: RED_TOUR_OPENS, picture: 'site-red-307b4a2e29', x: 0.45, y: 0.3 },
    },
    hook: [
      { lines: ['*Red* came out', '*right* *here.*'] },
      {
        lines: ['*1.2* *million* copies', 'in a *week.*'],
        claims: [
          { says: '1.2 million copies', story: RED_WEEK, field: 'title' },
          { says: 'week', story: RED_WEEK, field: 'title' },
        ],
      },
    ],
    bar: { lines: ['The Red rollout,', '*to* *scale.*'] },
    card: { lines: ['*Two* songs filed here.'], size: 92, claims: [{ says: 'Two songs', chapter: 'single-2012', fact: 'songs' }] },
    // "Opening the Grammys with a ringmaster's flourish". No story Harry Styles's reel shows carries these words, so the two reels are told apart by what they stand on.
    turn: { lines: ['The *Grammys*:', 'she *opened* them.'], size: 104 },
    crumb: { lines: ['Next on the bar:', '*three* songs.'], size: 106, claims: [{ says: 'three songs', chapter: 'rel-styles', fact: 'songs' }] },
    sources: {
      'single-2012': [
        { name: 'CBS News', url: 'https://www.cbsnews.com/news/report-taylor-swift-and-conor-kennedy-split/', says: 'the end of the summer romance before it, reported on October 25, 2012' },
        ...STYLES_SOURCES,
      ],
      'rel-styles': STYLES_SOURCES,
    },
    films: ['5cd632aebd60db22e4819a47c04cbd692677e225e1f6fac20a17f362ec1b814f'],
    retired: [],
  },
  // His card and songs, without a length (STYLES_SOURCES).
  'blank-spaces-rel-styles': {
    title: 'Three songs, all on 1989',
    chapter: 'rel-styles',
    next: 'single-2013',
    name: 'Harry Styles',
    song: 'Style',
    zoom: 1.5,
    track: 'bank.gentle-piano.16',
    accent: '#f5a3c7',
    ink: '46,8,30',
    photos: {
      hook: { era: 'red', item: RED_TOUR_OPENS, picture: 'site-red-0589bbc8a9', x: 0.5, y: 0.3 },
      turn: { era: 'red', item: 'vault-red-128-costumes-for-the-red-tour-hand-built-in-three-weeks', picture: 'site-red-1c8aacb193', x: 0.45, y: 0.3 },
      crumb: { era: 'red', item: 'vault-red-carrying-kitten-olivia-benson-down-the-street-instead-of-usi', x: 0.5, y: 0.3 },
    },
    hook: [
      {
        lines: ['*Three* songs,', 'all on *1989.*'],
        claims: [
          { says: 'Three songs', chapter: 'rel-styles', fact: 'songs' },
          { says: '1989', story: WEEK_1989, field: 'title' },
        ],
      },
    ],
    bar: { lines: ['Harry Styles,', '*to* *scale.*'] },
    card: { lines: ['*Style* is filed here.'], size: 92 },
    turn: {
      lines: ['*1989* sold *1.287*', '*million* in a *week.*'],
      size: 104,
      claims: [
        { says: '1989', story: WEEK_1989, field: 'title' },
        { says: '1.287 million', story: WEEK_1989, field: 'summary' },
        { says: 'week', story: WEEK_1989, field: 'title' },
      ],
    },
    crumb: { lines: ['Next on the bar:', '*two* *years* single.'], size: 106, claims: [{ says: 'two years', chapter: 'single-2013', fact: 'years' }] },
    sources: { 'rel-styles': STYLES_SOURCES },
    films: ['6e442dfdc3c60aaab3c94bfe7e0aeb7ca389da14a18b5fe8ed09885839d2c329'],
    retired: [],
  },
  'blank-spaces-single-2013': {
    title: 'The song the map is named after',
    chapter: 'single-2013',
    next: 'rel-harris',
    song: 'Blank Space',
    zoom: 1.5,
    track: 'bank.moody-guitar-beat.20',
    accent: '#8fd3ff',
    ink: '6,28,48',
    photos: {
      hook: { era: '1989', item: 'vault-1989-pulls-her-entire-catalog-from-spotify', x: 0.5, y: 0.3 },
      turn: { era: 'red', item: 'vault-red-welcome-to-new-york-with-the-proceeds-going-to-the-citys-sch', x: 0.5, y: 0.3 },
      crumb: { era: '1989', item: 'vault-1989-polaroids-and-pastel', x: 0.5, y: 0.4 },
    },
    hook: [
      { lines: ['*Two* *years*', 'single.'], claims: [{ says: 'Two years', chapter: 'single-2013', fact: 'years' }] },
      { lines: ['And the song the map', 'is *named* *after.*'], size: 88 },
    ],
    bar: { lines: ['Single,', '*to* *scale.*'] },
    card: { lines: ['*Three* songs filed here.'], size: 86, claims: [{ says: 'Three songs', chapter: 'single-2013', fact: 'songs' }] },
    // "knocked "Shake It Off" out of No. 1 in its third week"
    turn: {
      lines: ['It took *No.* *1*', 'from *Shake* *It* *Off.*'],
      size: 106,
      claims: [{ says: 'No. 1', story: 'vault-1989-blank-space-and-the-joke-half-the-audience-missed', field: 'body' }],
    },
    crumb: { lines: ['Next on the bar:', '*15* *months.*'], size: 106, claims: [{ says: '15 months', chapter: 'rel-harris', fact: 'months' }] },
    sources: { 'rel-harris': HARRIS_SOURCES },
    films: ['ad2521ed9699944abe71ca56b705ccaef235a5f80318e2934f35901c35f1f5c3'],
    retired: [],
  },
  'blank-spaces-single-early': {
    title: 'Before any name',
    chapter: 'single-early',
    next: 'rel-jonas',
    song: 'Our Song',
    zoom: 1.5,
    track: 'bank.gentle-piano.20',
    accent: '#8fe0a8',
    ink: '6,36,22',
    photos: {
      hook: { era: 'debut', item: 'vault-debut-hi-im-taylor-sung-at-tim-mcgraw-then-said-to-him', x: 0.45, y: 0.3 },
      turn: { era: 'debut', item: 'vault-debut-our-song-becomes-her-first-no-1', picture: 'site-debut-16b3c96e38', x: 0.45, y: 0.3 },
      crumb: { era: 'debut', item: 'vault-debut-wins-her-first-cma-award-the-horizon-award', x: 0.5, y: 0.3 },
    },
    hook: [
      { lines: ['The bar opens', 'with *30* *months.*'], claims: [{ says: '30 months', chapter: 'single-early', fact: 'months' }] },
      { lines: ['Her *first* *No.* *1*', 'is in them.'], claims: [{ says: 'first No. 1', story: 'vault-debut-our-song-becomes-her-first-no-1', field: 'title' }] },
    ],
    bar: { lines: ['Before any name,', '*to* *scale.*'] },
    card: { lines: ['*Three* songs filed here.'], size: 86, claims: [{ says: 'Three songs', chapter: 'single-early', fact: 'songs' }] },
    // "she sang "Tim McGraw" at the 42nd ACM Awards with the song's namesake sitting in the front row"
    turn: { lines: ['She sang *Tim* *McGraw*', 'to *Tim* *McGraw.*'], size: 86 },
    crumb: { lines: ['Next on the bar:', '*two* songs.'], size: 106, claims: [{ says: 'two songs', chapter: 'rel-jonas', fact: 'songs' }] },
    sources: { 'rel-jonas': JONAS_SOURCES },
    films: ['69e1ea845acd18354fce9e7b4b2f8811addd9a52f1c4d8c63d49891c3406851a'],
    retired: [],
  },
  'blank-spaces-single-2023': {
    title: 'Five months, three songs',
    chapter: 'single-2023',
    next: 'rel-kelce',
    song: 'So Long, London',
    zoom: 1.5,
    track: 'bank.gentle-piano.20',
    accent: '#a9c1ee',
    ink: '12,18,40',
    photos: {
      hook: { era: 'midnights', item: 'vault-midnights-a-black-versace-gown-with-gold-buttons-at-the-2023-vmas', x: 0.5, y: 0.25 },
      turn: { era: 'ttpd', item: 'vault-ttpd-a-new-crystal-bodysuit-and-a-dress-covered-in-lyrics', x: 0.5, y: 0.3 },
      crumb: { era: 'midnights', item: 'vault-midnights-billionaire-status-from-the-music-alone', x: 0.5, y: 0.3 },
    },
    // "three weeks into the Eras Tour": the site's own context of these months.
    hook: [{ lines: ['The Eras Tour', 'was *already* on.'] }],
    // The site's own note on these months names a reported romance, so they are not called single.
    bar: { lines: ['*5* *months*,', '*to* *scale.*'], claims: [{ says: '5 months', chapter: 'single-2023', fact: 'months' }] },
    card: { lines: ['*Three* songs filed here.'], size: 86, claims: [{ says: 'Three songs', chapter: 'single-2023', fact: 'songs' }] },
    turn: { lines: ['Then *The* *Tortured*', '*Poets* *Department.*'], size: 100 },
    crumb: { lines: ['Next on the bar:', '*3* *years* so far.'], size: 106, claims: [{ says: '3 years', chapter: 'rel-kelce', fact: 'years' }] },
    sources: { 'rel-kelce': [
        { name: 'Associated Press', url: 'https://www.boston.com/culture/celebs/2023/09/24/taylor-swift-turns-out-to-see-travis-kelce-kansas-city-chiefs-play-chicago-bears/', says: 'September 24, 2023: at his game, with his mother' },
        { name: 'WSJ. Magazine', url: 'https://www.wsj.com/style/travis-kelce-interview-taylor-swift-chiefs-9d7943ac', says: 'his own words, November 2023: they are together' },
        { name: 'TODAY', url: 'https://www.today.com/popculture/travis-kelce-dating-taylor-swift-wsj-magazine-rcna125990', says: 'the same interview' },
      ] },
    films: ['b388a2acb50b41f29c3f96126be2c8f7726fc9b5663204307f12dcc9ec3d83d5'],
    retired: [],
  },
  'blank-spaces-rel-kelce': {
    title: 'Three years so far',
    chapter: 'rel-kelce',
    // "3 years" from 2023-09-24: four on 2027-09-24.
    until: '2027-09-23',
    next: null,
    name: 'Travis Kelce',
    song: 'So High School',
    zoom: 1.2,
    track: 'bank.sunny-strum.28',
    accent: '#ffa15c',
    ink: '44,16,4',
    photos: {
      hook: { era: 'ttpd', item: 'vault-ttpd-show-100-at-anfield-and-the-news-the-tour-will-end', x: 0.5, y: 0.3 },
      turn: [
        { era: 'ttpd', item: 'vault-ttpd-the-first-tour-ever-to-gross-2-billion' },
        { era: 'tloas', item: 'vault-tloas-a-record-setting-debut', x: 0.4, y: 0.4 },
      ],
      crumb: { era: 'tloas', item: 'vault-tloas-all-58-of-taylors-music-videos-land-on-spotify-eras-play-pau', x: 0.5, y: 0.3 },
    },
    hook: [{ lines: ['*3* *years* on the bar,', 'and *counting.*'], size: 100, claims: [{ says: '3 years', chapter: 'rel-kelce', fact: 'years' }] }],
    bar: { lines: ['Travis Kelce,', '*to* *scale.*'] },
    card: { lines: ['*Three* songs so far.'], size: 92, claims: [{ says: 'Three songs', chapter: 'rel-kelce', fact: 'songs' }] },
    turn: { lines: ['*Two* new albums', 'in it so far.'], size: 106, claims: [{ says: 'Two new albums', chapter: 'rel-kelce', fact: 'albums' }] },
    crumb: { lines: ['The bar stops here,', 'for *now.*'], size: 104 },
    sources: { 'rel-kelce': [
        { name: 'Associated Press', url: 'https://www.boston.com/culture/celebs/2023/09/24/taylor-swift-turns-out-to-see-travis-kelce-kansas-city-chiefs-play-chicago-bears/', says: 'September 24, 2023: at his game, with his mother' },
        { name: 'WSJ. Magazine', url: 'https://www.wsj.com/style/travis-kelce-interview-taylor-swift-chiefs-9d7943ac', says: 'his own words, November 2023: they are together' },
        { name: 'TODAY', url: 'https://www.today.com/popculture/travis-kelce-dating-taylor-swift-wsj-magazine-rcna125990', says: 'the same interview' },
      ] },
    films: ['164f66c5afdc0cc42ad34263d535901ca8514c02774d9687a67cbe1fdb195882'],
    retired: [],
  },
  'blank-spaces-single-2008': {
    title: 'Eleven months on her own',
    chapter: 'single-2008',
    next: 'rel-lautner',
    song: 'You Belong with Me',
    zoom: 2.1,
    track: 'bank.gentle-piano.20',
    accent: '#f2cd6b',
    ink: '46,30,6',
    photos: {
      hook: { era: 'fearless', item: 'vault-fearless-madison-square-garden-sold-out-in-about-a-minute', x: 0.22, y: 0.8, zoom: 1.4 },
      turn: { era: 'fearless', item: 'vault-fearless-the-best-selling-album-in-america-for-all-of-2009', x: 0.5, y: 0.35 },
    },
    // As the site's own card counts it: October to September.
    hook: [{ lines: ['*11* *months*', 'on her own.'], claims: [{ says: '11 months', chapter: 'single-2008', fact: 'calendar' }] }],
    bar: { lines: ['On her own,', '*to* *scale.*'] },
    card: { lines: ['*Two* songs filed here.'], size: 92, claims: [{ says: 'Two songs', chapter: 'single-2008', fact: 'songs' }] },
    turn: {
      lines: ['*Fearless:* *11*', 'weeks at *No.* *1.*'],
      claims: [
        { says: '11 weeks', story: 'vault-fearless-fearless-spends-11-weeks-at-no-1-a-record-for-the-whole-deca', field: 'title' },
        { says: 'No. 1', story: 'vault-fearless-fearless-spends-11-weeks-at-no-1-a-record-for-the-whole-deca', field: 'title' },
      ],
    },
    crumb: { lines: ['Next on the bar:', '*three* months.'], size: 106, claims: [{ says: 'three months', chapter: 'rel-lautner', fact: 'months' }] },
    sources: { 'single-2008': [...JONAS_SOURCES, ...LAUTNER_SOURCES], 'rel-lautner': LAUTNER_SOURCES },
    films: [],
    retired: [],
  },
  'blank-spaces-rel-lautner': {
    title: 'Three months, one song',
    chapter: 'rel-lautner',
    next: null,
    name: 'Taylor Lautner',
    song: 'Back to December',
    zoom: 1.5,
    track: 'bank.sunny-strum.28',
    accent: '#e9d9a8',
    ink: '40,20,20',
    photos: {
      hook: { era: 'fearless', item: 'vault-fearless-a-silver-sequined-gown-worn-into-an-interruption-no-one-saw-', whole: true, x: 0.48, y: 0.12, zoom: 1.5 },
      turn: { era: 'speak-now', item: 'vault-speak-now-her-first-entertainer-of-the-year-at-the-acms', x: 0.55, y: 0.3 },
    },
    hook: [{ lines: ['*3* *months*', 'in the fall.'], claims: [{ says: '3 months', chapter: 'rel-lautner', fact: 'months' }] }],
    bar: { lines: ['Taylor Lautner,', '*to* *scale.*'] },
    card: { lines: ['*One* song filed here.'], size: 92, claims: [{ says: 'One song', chapter: 'rel-lautner', fact: 'songs' }] },
    turn: {
      lines: ['It ended up', 'on *Speak* *Now.*'],
    },
    // "Speak Now arrives, no co-writers allowed": the site's story of the album.
    crumb: { lines: ['Every song on it,', 'written *alone.*'], size: 106 },
    sources: { 'rel-lautner': LAUTNER_SOURCES },
    films: [],
    retired: [],
  },
  // Its start is the end of a relationship that only the press reported, so no length is said of it.
  'blank-spaces-single-2010': {
    title: 'Before Speak Now',
    chapter: 'single-2010',
    next: 'rel-gyllenhaal',
    song: 'Mine',
    zoom: 1.5,
    track: 'bank.moody-guitar-beat.24',
    accent: '#c992e0',
    ink: '32,8,44',
    photos: {
      hook: { era: 'speak-now', item: 'vault-speak-now-long-live-a-love-song-to-her-band', x: 0.5, y: 0.3 },
      turn: { era: 'speak-now', item: 'vault-speak-now-the-speak-now-world-tour-opens-in-singapore', x: 0.5, y: 0.2 },
    },
    hook: [{ lines: ['*Two* songs here,', 'both *hers* *alone.*'], claims: [{ says: 'Two songs', chapter: 'single-2010', fact: 'songs' }] }],
    bar: { lines: ['Before *Speak* *Now*,', '*to* *scale.*'], size: 100 },
    card: { lines: ['Filed here: *Mine*', 'and *Speak* *Now.*'], size: 96 },
    turn: {
      lines: ['*Mine* leaked, so it', 'shipped *12* *days* early.'],
      size: 88,
      claims: [{ says: '12 days', story: 'vault-fearless-mine-leaks-so-the-label-ships-it-12-days-early', field: 'title' }],
    },
    crumb: { lines: ['Next on the bar:', '*three* months.'], size: 106, claims: [{ says: 'three months', chapter: 'rel-gyllenhaal', fact: 'months' }] },
    sources: {
      'single-2010': SERIES_SOURCES_GYLLENHAAL,
      'rel-gyllenhaal': SERIES_SOURCES_GYLLENHAAL,
    },
    films: ['64fd9d6e9c0c03a637b9ece12d5b3f32c93cc88530b33788e61684fa02ab5f2b'],
    retired: [],
  },
  'blank-spaces-rel-jonas': {
    title: 'Three months, two songs',
    chapter: 'rel-jonas',
    next: 'single-2008',
    name: 'Joe Jonas',
    song: 'The Way I Loved You',
    zoom: 1.5,
    track: 'bank.moody-guitar-beat.24',
    accent: '#ffd88a',
    ink: '40,10,30',
    photos: {
      // The card keeps the album cover; the film shows the red-carpet photo of the same story.
      hook: { era: 'fearless', item: 'vault-fearless-fearless-arrives-and-debuts-at-no-1-on-the-billboard-200', picture: 'site-fearless-748fe470f5', whole: true, x: 0.56, y: 0.15, zoom: 1.8 },
      turn: { era: 'fearless', item: 'vault-fearless-fearless-arrives-and-debuts-at-no-1-on-the-billboard-200', x: 0.5, y: 0.3 },
    },
    hook: [{ lines: ['*3* *months*,', 'that summer and fall.'], size: 92, claims: [{ says: '3 months', chapter: 'rel-jonas', fact: 'months' }] }],
    bar: { lines: ['Joe Jonas,', '*to* *scale.*'] },
    card: { lines: ['*Two* songs filed here.'], size: 92, claims: [{ says: 'Two songs', chapter: 'rel-jonas', fact: 'songs' }] },
    turn: {
      lines: ['Both on *Fearless*,', 'a *No.* *1* debut.'],
      claims: [{ says: 'No. 1', story: 'vault-fearless-fearless-arrives-and-debuts-at-no-1-on-the-billboard-200', field: 'title' }],
    },
    // As the site's own card counts it: October to September.
    crumb: { lines: ['Next on the bar:', '*11* months single.'], size: 106, claims: [{ says: '11 months', chapter: 'single-2008', fact: 'calendar' }] },
    sources: { 'rel-jonas': JONAS_SOURCES, 'single-2008': [...JONAS_SOURCES, ...LAUTNER_SOURCES] },
    films: ['a8d2d0f2ddebc093632dce07d25ac4cb2fbcc46d57ea77431a06084864ec2816'],
    retired: [],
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

/** Is this reel one of the series? A piece is named after its entry, with the day it goes out behind it. */
export const isSeriesReel = (reelId) => SERIES_ORDER.some(({ id }) => reelId === id || String(reelId ?? '').startsWith(`${id}-`));
/** The series' own page on the site: `/blank-spaces`, the indexable page of the thread `love-story` (#7877). Every caption from 2026-12-18 on links it; the reader link `?lens=love-story` still passes for captions drafted on it in between. */
export const SERIES_PAGE = 'https://www.longlivets.com/blank-spaces';
export const SERIES_PAGE_LINK = /longlivets\.com\/(?:blank-spaces|\?lens=love-story)(?![\w-])/i;
/** Captions written before that with the bare name only: staged in social/scheduled or open as a draft, so never edited (a signature covers the body). Shrink-only. */
export const SERIES_BARE_NAME = Object.freeze([
  'blank-spaces-map-2026-12-18',
  'blank-spaces-rel-alwyn-2026-12-30',
  'blank-spaces-rel-gyllenhaal-2026-12-21',
  'blank-spaces-rel-harris-2026-12-25',
  'blank-spaces-rel-jonas-2027-01-06',
  'blank-spaces-rel-kelce-2027-01-04',
  'blank-spaces-rel-styles-2027-01-18',
  'blank-spaces-single-2010-2027-01-13',
  'blank-spaces-single-2011-2026-12-23',
  'blank-spaces-single-2013-2027-01-20',
  'blank-spaces-single-2023-2027-01-01',
  'blank-spaces-single-early-2027-01-22',
]);

export const plain = (lines) => lines.join(' ').replaceAll('*', '');

/** Every word the reel adds, in the order studio/by-hand/series.mjs lays them out. */
const wordsOf = ({ hook, bar, card, turn, crumb }) => [
  ...[...hook, bar, card, turn, crumb].map(({ lines }) => plain(lines)),
  ...SERIES_FOOT,
];

/** The exception of one series reel, in the form of lib/owner-only-reels.mjs. */
export const seriesException = ({ chapter, next, name, track, seed, photos, hook, sources, films, retired, until, ...words }) => ({
  until,
  track,
  seed,
  tells: [...new Set([...hook, words.bar, words.card, words.turn, words.crumb].flatMap(({ claims = [] }) => claims.flatMap(({ story }) => story ?? [])))],
  stories: Object.fromEntries(Object.values(photos).flat().map(({ item }) => [item, null])),
  pictures: Object.fromEntries(Object.values(photos).flat().flatMap(({ item, picture }) => (picture ? [[item, [picture]]] : []))),
  chapters: [chapter, ...(next ? [next] : [])],
  opens: [chapter],
  name,
  sources,
  texts: wordsOf({ hook, ...words }),
  lifted: [plain(words.bar.lines)],
  bare: [plain(words.bar.lines)],
  hook: hook.map(({ lines }) => plain(lines)).join(' '),
  films,
  retired,
});
