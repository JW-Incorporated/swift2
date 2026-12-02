// Log lines for the cluster stage (issue #7328): why an item formed a new
// story, and how a cycle's items were split. Observe-only formatting.

import type { ItemAssignment, NewStoryDiagnostic } from '@swift2/shared/news';

const TITLE_MAX = 90;
const ENTITIES_MAX = 3;
const ENTITY_MAX = 30;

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
