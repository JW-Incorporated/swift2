import type { SupabaseClient } from '@supabase/supabase-js';
import { isRefusedSource } from '@swift2/shared';
import { sourcesClearFloor } from '../extract/worth-gate';
import type { ExistingSourceRow, StorySourceStore } from './story-source-store';
import type { StorySourceRow } from './story-sources';

/**
 * A story whose existing sources failed the tier floor and whose sources now clear it is queued for
 * extraction again, once: the transition cannot repeat without sources being removed, so a re-opened
 * story settles after one pass. Stories that already have a current_item row (published, significance
 * or quality hold) are never re-opened; the extract stage gates the rest through the whole normal path.
 */
export async function reopenNewlyWorthy(
  store: StorySourceStore,
  existing: ExistingSourceRow[],
  rows: StorySourceRow[],
): Promise<void> {
  if (!store.reopenUnpublished) return;
  const before = new Map<string, ExistingSourceRow[]>();
  for (const row of existing) before.set(row.story_id, [...(before.get(row.story_id) ?? []), row]);
  // Refused outlets never count, so a story only they carried is re-opened by its first real source pair.
  const clears = (sources: (ExistingSourceRow | StorySourceRow)[]) =>
    sourcesClearFloor(sources.filter((row) => !isRefusedSource({ name: row.outlet_name, url: row.url })));
  const worthy = [...before].filter(([storyId, prior]) =>
    !clears(prior) && clears(rows.filter((row) => row.story_id === storyId))
  ).map(([storyId]) => storyId);
  if (worthy.length === 0) return;
  const reopened = await store.reopenUnpublished(worthy);
  if (reopened > 0) console.log(`news-worker: reopened ${reopened} held ${reopened === 1 ? 'story' : 'stories'} after new sources arrived`);
}

export function supabaseReopenUnpublished(db: SupabaseClient): (storyIds: string[]) => Promise<number> {
  return async (storyIds) => {
    const { data: extracted, error } = await db
      .from('news_story')
      .select('id')
      .in('id', storyIds)
      .not('extracted_at', 'is', null);
    if (error) throw new Error(error.message);
    const extractedIds = (extracted ?? []).map((row) => row.id as string);
    if (extractedIds.length === 0) return 0;
    const { data: rows, error: itemError } = await db
      .from('current_item')
      .select('story_id')
      .in('story_id', extractedIds);
    if (itemError) throw new Error(itemError.message);
    const withRow = new Set((rows ?? []).map((row) => row.story_id as string));
    const reopen = extractedIds.filter((id) => !withRow.has(id));
    if (reopen.length === 0) return 0;
    const { error: updateError } = await db
      .from('news_story')
      .update({ extracted_at: null })
      .in('id', reopen)
      .not('extracted_at', 'is', null);
    if (updateError) throw new Error(updateError.message);
    return reopen.length;
  };
}
