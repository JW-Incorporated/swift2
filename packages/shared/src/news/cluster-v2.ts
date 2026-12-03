// Story-grouping rule v2 (docs/decisions.md, 2026-12-02). A pure, deterministic
// alternative to `clusterBatch` + `CrossOutletSimilarityProvider`: rarity-
// weighted title cosine AND shared rare words AND a 48h publish window, and an
// item joins a story only if it also matches that story's earliest item (no
// single-link chaining). An equal canonical URL still joins on its own.
//
// Titles must arrive already cleaned of the Google News " - Outlet" suffix —
// the worker strips it with its own pattern; this module imports nothing from
// the worker. Shipped in shadow mode first: the worker logs what v2 would do.

import { STOPWORDS } from './similarity';

/** Weighted cosine at or above this (together with the other tests) joins. */
export const CLUSTER_V2_COSINE_MIN = 0.42;
/** Minimum number of shared rare words. */
export const CLUSTER_V2_SHARED_RARE_MIN = 2;
/** A word is rare when its rarity score is at least this. */
export const CLUSTER_V2_RARE_SCORE_MIN = 3;
/** Maximum publish-time gap, in hours, for a similarity join. */
export const CLUSTER_V2_WINDOW_HOURS = 48;
/** Floor on the document count the rarity score divides by. */
export const CLUSTER_V2_MIN_DOCS = 20;

/** Research stopwords on top of the shared `STOPWORDS`: artist names and generic news words. */
export const CLUSTER_V2_EXTRA_STOPWORDS: ReadonlySet<string> = new Set([
  'taylor', 'swift', 'swifts', 'tswift', 'new', 'says', 'said', 'say', 'just', 'gets', 'get', 'got',
  'make', 'makes', 'made', 'see', 'watch', 'video', 'photos', 'photo', 'pics', 'exclusive', 'opinion',
  'report', 'reportedly', 'reveals', 'revealed', 'why', 'one', 'first', 'like', 'now', 'still', 'over',
  'into', 'while', 'during', 'ahead', 'know', 'need', 'everything', 'things', 'thing', 'way', 'back',
  'out', 'look', 'looks', 'time', 'times', 'year', 'years', 'day', 'days', 'today', 'week', 'news',
  'latest', 'update', 'updates', 'live', 'details', 'detail', 'people', 'star', 'stars', 'singer',
  'pop', 'fan', 'fans', 'swiftie', 'swifties', 'her', 'she', 'his', 'him', 'my', 'me', 'i', 'it',
  'its', 'if', 'no', 'yes', 'our', 'after', 'amid', 'before', 'finally', 'really', 'actually', 'big',
  'major', 'huge', 'amp', 'via', 'off', 'all', 'every', 'here', 'what', 'who', 'how', 'when', 'where',
  '2026',
]);

const H = 3_600_000;

/** Title words used by v2: de-duplicated, stemmed, stopwords dropped. */
export function clusterV2Tokens(cleanTitle: string): string[] {
  const words = cleanTitle
    .replace(/^(exclusive|opinion|video|watch)\s*[|:]\s*/i, '')
    .replace(/[’']s\b/g, '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w) && !CLUSTER_V2_EXTRA_STOPWORDS.has(w));
  return [...new Set(words.map(stem))].filter((w) => !CLUSTER_V2_EXTRA_STOPWORDS.has(w));
}

function stem(w: string): string {
  if (w === 'cmas') return 'cma';
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 3 && w.endsWith('s') && !/(ss|us|is)$/.test(w)) return w.slice(0, -1);
  return w;
}

/** Document counts per word over a set of titles, and the (floored) number of titles. */
export interface ClusterV2RarityTable {
  n: number;
  df: Readonly<Record<string, number>>;
}

/** Builds the per-cycle rarity table from cleaned titles (candidate window + current batch). */
export function buildClusterV2RarityTable(cleanTitles: readonly string[]): ClusterV2RarityTable {
  const df: Record<string, number> = {};
  for (const title of cleanTitles) for (const t of clusterV2Tokens(title)) df[t] = (df[t] ?? 0) + 1;
  return { n: Math.max(cleanTitles.length, CLUSTER_V2_MIN_DOCS), df };
}

/** Rarity score: ln((n+1)/(df+1)) + 1. */
export function clusterV2Rarity(table: ClusterV2RarityTable, word: string): number {
  return Math.log((table.n + 1) / ((table.df[word] ?? 0) + 1)) + 1;
}

/** One item as v2 sees it. */
export interface ClusterV2Item {
  id: string;
  /** Title with the outlet suffix already stripped. */
  title: string;
  /** Canonical URL ('' when none) — same canonical form as the current rule's key. */
  url: string;
  /** Publish time; undefined when unknown (then only the URL signal can join). */
  publishedAtMs?: number;
}

export interface ClusterV2Pair {
  /** Which signal joins the pair, or null when it does not join. */
  rule: 'url' | 'similarity' | null;
  cosine: number;
  sharedRare: string[];
  hoursApart: number | null;
}

/** Pair test: URL first (no time bound), else 48h AND cosine AND shared rare words. */
export function explainClusterV2(
  a: ClusterV2Item,
  b: ClusterV2Item,
  table: ClusterV2RarityTable,
  tokensOf: (item: ClusterV2Item) => string[] = (item) => clusterV2Tokens(item.title),
): ClusterV2Pair {
  const A = tokensOf(a);
  const Bs = new Set(tokensOf(b));
  let dot = 0;
  let na = 0;
  let nb = 0;
  const shared: string[] = [];
  for (const t of A) {
    const w = clusterV2Rarity(table, t) ** 2;
    na += w;
    if (Bs.has(t)) {
      dot += w;
      shared.push(t);
    }
  }
  for (const t of Bs) nb += clusterV2Rarity(table, t) ** 2;
  const cosine = na && nb ? dot / Math.sqrt(na * nb) : 0;
  const sharedRare = shared.filter((t) => clusterV2Rarity(table, t) >= CLUSTER_V2_RARE_SCORE_MIN);
  const hoursApart =
    a.publishedAtMs === undefined || b.publishedAtMs === undefined
      ? null
      : Math.abs(a.publishedAtMs - b.publishedAtMs) / H;
  let rule: ClusterV2Pair['rule'] = null;
  if (a.url && a.url === b.url) rule = 'url';
  else if (
    hoursApart !== null &&
    hoursApart <= CLUSTER_V2_WINDOW_HOURS &&
    cosine >= CLUSTER_V2_COSINE_MIN &&
    sharedRare.length >= CLUSTER_V2_SHARED_RARE_MIN
  )
    rule = 'similarity';
  return { rule, cosine, sharedRare, hoursApart };
}

/** A candidate story: its id and every item already attached to it. */
export interface ClusterV2Story {
  id: string;
  members: ClusterV2Item[];
}

export interface ClusterV2Assignment {
  item: ClusterV2Item;
  /** Set when the item joins a pre-existing story. */
  existingStoryId?: string;
  /** Set when the item starts or joins a story formed in this batch. */
  newStoryIndex?: number;
  /** For a join: the pair test against the story's earliest item. */
  match?: ClusterV2Pair;
}

export interface ClusterV2Result {
  assignments: ClusterV2Assignment[];
  newStoryCount: number;
}

interface Work {
  existingId?: string;
  newIndex?: number;
  members: ClusterV2Item[];
}

function timeOf(item: ClusterV2Item): number {
  return item.publishedAtMs ?? 0;
}

function earliest(members: ClusterV2Item[]): ClusterV2Item {
  return members.reduce((a, m) => (timeOf(m) < timeOf(a) ? m : a), members[0]!);
}

/**
 * Batch taken earliest publish time first (unknown time sorts first, as in
 * `clusterBatch`). A story qualifies when the item matches its earliest member;
 * among qualifying stories the one with the most matching members wins, the
 * first found on a tie. Stories formed earlier in the batch are candidates.
 */
export function clusterBatchV2(
  items: readonly ClusterV2Item[],
  stories: readonly ClusterV2Story[],
  table: ClusterV2RarityTable,
): ClusterV2Result {
  const cache = new Map<ClusterV2Item, string[]>();
  const tokensOf = (it: ClusterV2Item): string[] => {
    let t = cache.get(it);
    if (!t) {
      t = clusterV2Tokens(it.title);
      cache.set(it, t);
    }
    return t;
  };
  const ordered = [...items].sort((a, b) => timeOf(a) - timeOf(b));
  const work: Work[] = stories
    .filter((s) => s.members.length > 0)
    .map((s) => ({ existingId: s.id, members: [...s.members] }));
  const assignments: ClusterV2Assignment[] = [];
  let newStoryCount = 0;

  for (const item of ordered) {
    let best: { story: Work; hits: number; match: ClusterV2Pair } | undefined;
    for (const story of work) {
      const match = explainClusterV2(item, earliest(story.members), table, tokensOf);
      if (!match.rule) continue;
      let hits = 0;
      for (const m of story.members) if (explainClusterV2(item, m, table, tokensOf).rule) hits++;
      if (!best || hits > best.hits) best = { story, hits, match };
    }
    if (best) {
      best.story.members.push(item);
      assignments.push({
        item,
        existingStoryId: best.story.existingId,
        newStoryIndex: best.story.newIndex,
        match: best.match,
      });
    } else {
      work.push({ newIndex: newStoryCount, members: [item] });
      assignments.push({ item, newStoryIndex: newStoryCount });
      newStoryCount++;
    }
  }
  return { assignments, newStoryCount };
}
