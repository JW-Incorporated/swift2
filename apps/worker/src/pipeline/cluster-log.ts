// Log lines for the cluster stage (issue #7328): why an item formed a new
// story, and how a cycle's items were split. Observe-only formatting.

import type { ClusterV2Pair, ItemAssignment, NewStoryDiagnostic } from '@swift2/shared/news';

const TITLE_MAX = 90;
const ENTITIES_MAX = 3;
const ENTITY_MAX = 30;
const WORDS_MAX = 6;

export function hostOf(url: string | null | undefined): string {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function shortTitle(title: string | undefined): string {
  const clean = (title ?? '').replace(/\s+/g, ' ').trim();
  return JSON.stringify(clean.length > TITLE_MAX ? `${clean.slice(0, TITLE_MAX - 1)}…` : clean);
}

export function formatNewStoryLine(d: NewStoryDiagnostic): string {
  const head = `news-worker: cluster: new_story host=${d.host || 'unknown'} title=${shortTitle(d.item.title)}`;
  const c = d.closest;
  if (!c) return `${head} closest=none candidates=${d.candidateCount}`;
  const e = c.explanation;
  const where = c.storyId ? `story=${c.storyId}` : `batch_story=${c.newStoryIndex}`;
  const shared = e.sharedEntities.slice(0, ENTITIES_MAX).map((x) => x.slice(0, ENTITY_MAX)).join(',');
  const more = e.sharedEntities.length > ENTITIES_MAX ? `+${e.sharedEntities.length - ENTITIES_MAX}` : '';
  const hours = e.hoursApart === null ? 'unknown' : e.hoursApart.toFixed(1);
  return (
    `${head} closest_host=${c.host || 'unknown'} closest_title=${shortTitle(c.title)} ${where}` +
    ` cosine=${e.cosine.toFixed(2)} shared_entities=[${shared}${more}] hours_apart=${hours}` +
    ` same_date=${e.sameDate} same_url=${e.sameUrl} candidates=${d.candidateCount}`
  );
}

export function formatClusterSummary(
  assignments: readonly Pick<ItemAssignment<never>, 'existingStoryId' | 'newStoryIndex'>[],
): string {
  let attachedExisting = 0;
  let joinedBatchMate = 0;
  let newStory = 0;
  const seenNew = new Set<number>();
  for (const a of assignments) {
    if (a.existingStoryId !== undefined) attachedExisting++;
    else if (a.newStoryIndex !== undefined && seenNew.has(a.newStoryIndex)) joinedBatchMate++;
    else {
      newStory++;
      if (a.newStoryIndex !== undefined) seenNew.add(a.newStoryIndex);
    }
  }
  return `news-worker: cluster: summary items=${assignments.length} attached_existing=${attachedExisting} joined_batch_mate=${joinedBatchMate} new_story=${newStory}`;
}

export function formatCandidatesLine(rows: number, windowHours: number, stories: number): string {
  return `news-worker: cluster: candidates=${rows} window_h=${windowHours} stories=${stories}`;
}

function v2MatchFields(m: ClusterV2Pair): string {
  const words = m.sharedRare.slice(0, WORDS_MAX).map((w) => w.slice(0, ENTITY_MAX)).join(',');
  const more = m.sharedRare.length > WORDS_MAX ? `+${m.sharedRare.length - WORDS_MAX}` : '';
  const hours = m.hoursApart === null ? 'unknown' : m.hoursApart.toFixed(1);
  return (
    `rule=${m.rule ?? 'none'} hours_apart=${hours} cosine=${m.cosine.toFixed(2)}` +
    ` shared_rare=${m.sharedRare.length} words=[${words}${more}]`
  );
}

export interface ClusterV2LogItem {
  host: string;
  title: string;
}

/** `current`/`v2` are `new_story`, `story=<id>` or `batch_story=<n>`. */
export function formatShadowLine(
  item: ClusterV2LogItem,
  current: string,
  v2: string,
  match?: ClusterV2Pair,
): string {
  const head = `news-worker: cluster: shadow host=${item.host || 'unknown'} title=${shortTitle(item.title)}`;
  return `${head} current=${current} v2=${v2}${match ? ` ${v2MatchFields(match)}` : ''}`;
}

export function formatJoinLine(item: ClusterV2LogItem, target: string, match: ClusterV2Pair): string {
  return `news-worker: cluster: join host=${item.host || 'unknown'} title=${shortTitle(item.title)} ${target} ${v2MatchFields(match)}`;
}
