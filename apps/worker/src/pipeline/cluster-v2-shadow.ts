// Runs story-grouping rule v2 beside the current rule (docs/decisions.md,
// 2026-12-02). NEWS_CLUSTER_V2: `off` (v2 not computed), `shadow` (default:
// the current rule decides, v2 is computed and its disagreements logged), `on`
// (v2 decides). A v2 failure is counted and logged and the current rule's
// decisions stand, so shadow mode can never change what the cycle writes.

import {
  buildClusterV2RarityTable,
  clusterBatchV2,
  type ClusterableItem,
  type ClusterV2Item,
  type ClusterV2Result,
  type ClusterV2Story,
  type ItemAssignment,
} from '@swift2/shared/news';
import { formatCandidatesLine, formatJoinLine, formatShadowLine, hostOf } from './cluster-log';
import { OUTLET_SUFFIX_PATTERN } from './story-sources';

export type ClusterV2Mode = 'off' | 'shadow' | 'on';

/** The database API's default page size: a 72h candidate query returning exactly this may be truncated. */
export const CANDIDATE_PAGE_SIZE = 1000;

export interface ClusterV2Stats {
  clusterCandidates: number;
  clusterShadowAgree: number;
  clusterShadowJoinOnly: number;
  clusterShadowSplitOnly: number;
  clusterShadowDifferentStory: number;
  clusterShadowErrors: number;
}

export function emptyClusterV2Stats(): ClusterV2Stats {
  return {
    clusterCandidates: 0,
    clusterShadowAgree: 0,
    clusterShadowJoinOnly: 0,
    clusterShadowSplitOnly: 0,
    clusterShadowDifferentStory: 0,
    clusterShadowErrors: 0,
  };
}

/** Unset or empty is `shadow`; an unknown value is `shadow` plus a warning. */
export function parseClusterV2Mode(raw: string | undefined): { mode: ClusterV2Mode; warning?: string } {
  const v = (raw ?? '').trim().toLowerCase();
  if (v === '') return { mode: 'shadow' };
  if (v === 'off' || v === 'shadow' || v === 'on') return { mode: v };
  return {
    mode: 'shadow',
    warning: `news-worker: cluster: NEWS_CLUSTER_V2=${JSON.stringify(raw!.slice(0, 20))} is not off, shadow or on; using shadow`,
  };
}

/** One row of the 72h candidate query in run-cycle.ts. */
export interface CandidateRow {
  story_id: string;
  similarity_key: string;
  title: string | null;
  url: string | null;
}

export interface ClusterDecision<T extends ClusterableItem> {
  assignments: ItemAssignment<T>[];
  newStoryCount: number;
}

export interface ApplyClusterV2Input<T extends ClusterableItem> {
  /** Raw NEWS_CLUSTER_V2 value. */
  rawMode: string | undefined;
  windowHours: number;
  rows: readonly CandidateRow[];
  /** The current rule's decision for this batch. */
  current: ClusterDecision<T>;
  stats: ClusterV2Stats;
  log?: (line: string) => void;
  warn?: (line: string) => void;
  /** Test seam; defaults to the shared rule. */
  v2?: typeof clusterBatchV2;
}

export function cleanClusterTitle(title: string | null | undefined): string {
  return (title ?? '').replace(OUTLET_SUFFIX_PATTERN, '').trim();
}

/** URL and publish time from a current-rule similarity key (same canonical URL form). */
function keyFields(key: string): { url: string; publishedAtMs?: number } {
  try {
    const sig = JSON.parse(key) as { url?: unknown; publishedAtMs?: unknown };
    return {
      url: typeof sig.url === 'string' ? sig.url : '',
      publishedAtMs: typeof sig.publishedAtMs === 'number' ? sig.publishedAtMs : undefined,
    };
  } catch {
    return { url: '' };
  }
}

export function applyClusterV2<T extends ClusterableItem>(input: ApplyClusterV2Input<T>): ClusterDecision<T> {
  const log = input.log ?? console.log;
  const warn = input.warn ?? console.warn;
  const { mode, warning } = parseClusterV2Mode(input.rawMode);
  if (warning) warn(warning);

  const storyIds = new Set(input.rows.map((r) => r.story_id));
  input.stats.clusterCandidates = input.rows.length;
  log(formatCandidatesLine(input.rows.length, input.windowHours, storyIds.size));
  if (input.rows.length === CANDIDATE_PAGE_SIZE) {
    warn(
      `::warning title=cluster-candidates::news-worker: cluster: candidates=${CANDIDATE_PAGE_SIZE} equals the database API page size; the ${input.windowHours}h candidate window may be truncated`,
    );
  }
  if (mode === 'off') return input.current;

  try {
    const v2 = computeV2(input);
    return mode === 'on' ? decideByV2(input.current, v2, log) : compare(input, v2, log);
  } catch (err) {
    input.stats.clusterShadowErrors++;
    log(`news-worker: cluster: v2_error mode=${mode} ${(err as Error)?.message ?? String(err)}`.slice(0, 300));
    return input.current;
  }
}

function computeV2<T extends ClusterableItem>(input: ApplyClusterV2Input<T>): ClusterV2Result {
  const members = new Map<string, ClusterV2Item[]>();
  input.rows.forEach((r, i) => {
    const list = members.get(r.story_id) ?? [];
    list.push({ id: `${r.story_id}#${i}`, title: cleanClusterTitle(r.title), ...keyFields(r.similarity_key) });
    members.set(r.story_id, list);
  });
  const stories: ClusterV2Story[] = [...members.entries()].map(([id, m]) => ({ id, members: m }));
  const batch: ClusterV2Item[] = input.current.assignments.map((a) => ({
    id: a.item.id,
    title: cleanClusterTitle(a.item.title),
    ...keyFields(a.similarityKey),
  }));
  const table = buildClusterV2RarityTable([
    ...stories.flatMap((s) => s.members.map((m) => m.title)),
    ...batch.map((b) => b.title),
  ]);
  return (input.v2 ?? clusterBatchV2)(batch, stories, table);
}

interface Placement {
  existingStoryId?: string;
  newStoryIndex?: number;
}

/** `new` when the item starts its story, else a comparable identity of the story it joined. */
function identities(placements: { id: string; p: Placement }[]): Map<string, { key: string; label: string }> {
  const firstOf = new Map<number, string>();
  const out = new Map<string, { key: string; label: string }>();
  for (const { id, p } of placements) {
    if (p.existingStoryId !== undefined) {
      out.set(id, { key: `e:${p.existingStoryId}`, label: `story=${p.existingStoryId}` });
    } else if (!firstOf.has(p.newStoryIndex!)) {
      firstOf.set(p.newStoryIndex!, id);
      out.set(id, { key: 'new', label: 'new_story' });
    } else {
      out.set(id, { key: `b:${firstOf.get(p.newStoryIndex!)}`, label: `batch_story=${p.newStoryIndex}` });
    }
  }
  return out;
}

function compare<T extends ClusterableItem>(
  input: ApplyClusterV2Input<T>,
  v2: ClusterV2Result,
  log: (line: string) => void,
): ClusterDecision<T> {
  const cur = identities(input.current.assignments.map((a) => ({ id: a.item.id, p: a })));
  const nxt = identities(v2.assignments.map((a) => ({ id: a.item.id, p: a })));
  const matchOf = new Map(v2.assignments.map((a) => [a.item.id, a.match]));
  const s = input.stats;
  for (const a of input.current.assignments) {
    const c = cur.get(a.item.id);
    const n = nxt.get(a.item.id);
    if (!c || !n) throw new Error(`v2 shadow: item ${a.item.id} missing from a decision`);
    if (c.key === n.key) {
      s.clusterShadowAgree++;
      continue;
    }
    if (c.key === 'new') s.clusterShadowJoinOnly++;
    else if (n.key === 'new') s.clusterShadowSplitOnly++;
    else s.clusterShadowDifferentStory++;
    log(formatShadowLine({ host: hostOf(a.item.url), title: a.item.title }, c.label, n.label, matchOf.get(a.item.id)));
  }
  return input.current;
}

function decideByV2<T extends ClusterableItem>(
  current: ClusterDecision<T>,
  v2: ClusterV2Result,
  log: (line: string) => void,
): ClusterDecision<T> {
  const byId = new Map(current.assignments.map((a) => [a.item.id, a]));
  const assignments: ItemAssignment<T>[] = v2.assignments.map((v) => {
    const a = byId.get(v.item.id);
    if (!a) throw new Error(`v2: unknown item ${v.item.id}`);
    if (v.match) {
      const target = v.existingStoryId !== undefined ? `story=${v.existingStoryId}` : `batch_story=${v.newStoryIndex}`;
      log(formatJoinLine({ host: hostOf(a.item.url), title: a.item.title }, target, v.match));
    }
    return {
      item: a.item,
      similarityKey: a.similarityKey,
      existingStoryId: v.existingStoryId,
      newStoryIndex: v.newStoryIndex,
      score: v.match ? 1 : 0,
    };
  });
  return { assignments, newStoryCount: v2.newStoryCount };
}
