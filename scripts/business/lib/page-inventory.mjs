// Counts the page types the seed could honestly support
// (docs/specs/2026-12-24-ads.md). A candidate counts only when it clears
// a floor: at least one source link and enough of our own text to be a page a
// reader would want. Nothing here invents a row; it only reads the seed.

/** Our own text on a page must be at least this long, the story pages' floor. */
export const MIN_TEXT = 250;
/** A year page needs this many dated stories; a month page, this many. */
export const MIN_YEAR_STORIES = 10;
export const MIN_MONTH_STORIES = 5;
/** A city page needs this many show nights, on at least two tours. */
export const MIN_CITY_NIGHTS = 3;

const text = (value) => {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(text).join(' ');
  if (value && typeof value === 'object') return Object.values(value).map(text).join(' ');
  return '';
};
const length = (...parts) => parts.map(text).join(' ').trim().length;
const hasSource = (row) =>
  (row.sources ?? []).some(
    (s) => typeof s?.source_url === 'string' && s.source_url.startsWith('http'),
  );
const titleKey = (title) =>
  String(title ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
/**
 * What to do with a page type: `built` (live), `build` (worth adding from the seed as it stands), `hold`
 * (not until the seed holds more for it) or `no` (too thin to be a page). Only `build` rows count as addable.
 */
export const VERDICTS = ['built', 'build', 'hold', 'no'];
const row = (type, verdict, candidates, passing, note) => ({
  type,
  exists: verdict === 'built',
  verdict,
  candidates,
  passing,
  note,
});

/** One page per song: the guide's own note, summary, inspiration and dossier. */
export function songPages(tracks) {
  const bySlug = new Map(tracks.map((t) => [t.slug, t]));
  const songs = [...bySlug.values()];
  const passing = songs.filter(
    (t) =>
      hasSource(t) &&
      (t.writers ?? []).length > 0 &&
      length(t.note, t.summary, t.inspiration, t.dossier) >= MIN_TEXT,
  );
  const rich = passing.filter((t) => t.dossier).length;
  return row('song', 'build', songs.length, passing.length, `${rich} of them carry a full dossier`);
}

/** A video that belongs to a song goes on the song's page; the rest stand alone. */
export function videoPages(videos, tracks) {
  const songTitles = new Set(tracks.map((t) => titleKey(t.trackTitle)));
  const standalone = videos.filter(
    (v) =>
      !(
        v.kind === 'music_video' && (v.relatedSongs ?? []).some((s) => songTitles.has(titleKey(s)))
      ),
  );
  const passing = standalone.filter(
    (v) => hasSource(v) && length(v.summary, v.symbolism, v.easterEggs) >= MIN_TEXT,
  );
  // Held out of the total: the summaries are too short for a page of their own.
  return row(
    'video',
    'no',
    standalone.length,
    passing.length,
    `${videos.length - standalone.length} music videos fold into their song's page`,
  );
}

/** A release page is a hub: it earns its place by a sourced tracklist to link from, not by prose. */
export function releasePages(releases) {
  const passing = releases.filter(
    (r) => hasSource(r) && Array.isArray(r.tracklist) && r.tracklist.length > 0,
  );
  return row(
    'release',
    'build',
    releases.length,
    passing.length,
    'needs a sourced tracklist to link songs from',
  );
}

export function theoryPages(theories) {
  const passing = theories.filter((t) => hasSource(t) && length(t.claim, t.evidence) >= MIN_TEXT);
  const confirmed = passing.filter((t) => t.outcome === 'confirmed').length;
  return row(
    'theory',
    'build',
    theories.length,
    passing.length,
    `${confirmed} with a confirmed outcome`,
  );
}

/** A tour page lists every night; a night alone is a table row, never a page. */
export function tourPages(tours) {
  const nights = tours.reduce((n, t) => n + (t.dates ?? []).length, 0);
  const passing = tours.filter((t) => hasSource(t) && (t.dates ?? []).length > 0);
  return row('tour', 'build', tours.length, passing.length, `${nights} show nights listed on them`);
}

/** City pages: only a city she played on two tours or more, with enough nights. */
export function cityPages(tours) {
  const cities = new Map();
  for (const tour of tours) {
    for (const night of tour.dates ?? []) {
      const key = `${titleKey(night.city)}|${titleKey(night.country)}`;
      const entry = cities.get(key) ?? { nights: 0, tours: new Set() };
      entry.nights += 1;
      entry.tours.add(tour.slug);
      cities.set(key, entry);
    }
  }
  const all = [...cities.values()];
  const passing = all.filter((c) => c.tours.size >= 2 && c.nights >= MIN_CITY_NIGHTS);
  // Held: until stories are tied to cities, a city page is a table of dates from one source.
  return row(
    'city',
    'hold',
    all.length,
    passing.length,
    `needs ${MIN_CITY_NIGHTS}+ nights on 2+ tours; the rest would be one table row`,
  );
}

/** Year and month pages: a dated list of stories that already have pages. */
export function datePages(moments) {
  const years = new Map();
  const months = new Map();
  for (const m of moments) {
    if (!Number.isInteger(m.year)) continue;
    years.set(m.year, (years.get(m.year) ?? 0) + 1);
    if (Number.isInteger(m.month)) {
      const key = `${m.year}-${m.month}`;
      months.set(key, (months.get(key) ?? 0) + 1);
    }
  }
  const count = (map, min) => [...map.values()].filter((n) => n >= min).length;
  return [
    row(
      'year',
      'build',
      years.size,
      count(years, MIN_YEAR_STORIES),
      `needs ${MIN_YEAR_STORIES}+ stories`,
    ),
    row(
      'month',
      'build',
      months.size,
      count(months, MIN_MONTH_STORIES),
      `needs ${MIN_MONTH_STORIES}+ stories`,
    ),
  ];
}

/** The story pages that exist today, counted by the same floor. */
export function storyPages(moments) {
  const passing = moments.filter(
    (m) =>
      !m.coveredBy &&
      (typeof m.sourceUrl === 'string' || (m.moment?.sources ?? []).length > 0) &&
      length(m.snippet, m.moment?.context) >= MIN_TEXT,
  );
  return row('story', 'built', moments.length, passing.length, 'live at /story/<slug>');
}

/**
 * Every page type, existing first. `seed` is
 * `{ moments, tracks, videos, releases, theories, tours }`, each a plain array.
 */
export function pageInventory(seed) {
  const rows = [
    storyPages(seed.moments),
    songPages(seed.tracks),
    videoPages(seed.videos, seed.tracks),
    releasePages(seed.releases),
    theoryPages(seed.theories),
    tourPages(seed.tours),
    cityPages(seed.tours),
    ...datePages(seed.moments),
  ];
  const sum = (verdicts) =>
    rows.filter((r) => verdicts.includes(r.verdict)).reduce((n, r) => n + r.passing, 0);
  return {
    rows,
    existing: sum(['built']),
    // Only the types worth building. A held or ruled-out type clears the floor row by row and is still not counted.
    addable: sum(['build']),
    heldBack: sum(['hold', 'no']),
  };
}

export function inventoryMarkdown({ rows, existing, addable, heldBack }) {
  const lines = [
    '| Page type | Built | Rows in the seed | Clear the floor | Verdict | Note |',
    '|---|---|---|---|---|---|',
    ...rows.map(
      (r) =>
        `| ${r.type} | ${r.exists ? 'yes' : 'no'} | ${r.candidates} | ${r.passing} | ${r.verdict} | ${r.note} |`,
    ),
    '',
    `Built and above the floor: ${existing}. Worth adding from the seed as it stands: ${addable}. Held or ruled out, and not counted: ${heldBack}.`,
  ];
  return lines.join('\n');
}
