import type { SupabaseClient } from '@supabase/supabase-js';
import { sourcesClearFloor } from '../extract/worth-gate';
import type { ExistingSourceRow, StorySourceStore } from './story-source-store';
import type { StorySourceRow } from './story-sources';

/**
 * A story whose existing sources failed the tier floor and whose sources now clear it is queued for
 * extraction again, once: the transition cannot repeat without sources being removed, so a re-opened
 * story settles after one pass. Stories that already have a current_item row (published, significance
 * or quality hold) are never re-opened; the extract stage gates the rest through the whole normal path.
 * A story held because only a headline could be read is queued again for every new link that joins it, each once.
 */
export async function reopenNewlyWorthy(
  store: StorySourceStore,
  existing: ExistingSourceRow[],
  rows: StorySourceRow[],
): Promise<void> {
  const before = new Map<string, ExistingSourceRow[]>();
  for (const row of existing) before.set(row.story_id, [...(before.get(row.story_id) ?? []), row]);
  const worthy = [...before].filter(([storyId, prior]) =>
    !sourcesClearFloor(prior) && sourcesClearFloor(rows.filter((row) => row.story_id === storyId))
  ).map(([storyId]) => storyId);
  const joined = [...before].filter(([storyId, prior]) => !worthy.includes(storyId)
    && rows.some((row) => row.story_id === storyId && !prior.some((old) => old.url === row.url))).map(([storyId]) => storyId);
  let reopened = worthy.length > 0 ? await store.reopenUnpublished?.(worthy) ?? 0 : 0;
  if (joined.length > 0) reopened += await store.reopenHeadlineOnly?.(joined) ?? 0;
  if (reopened > 0) console.log(`news-worker: reopened ${reopened} held ${reopened === 1 ? 'story' : 'stories'} after new sources arrived`);
}

/** `detail` limits it to stories whose last recorded outcome carries that code. */
export function supabaseReopenUnpublished(db: SupabaseClient, detail?: string): (storyIds: string[]) => Promise<number> {
  return async (storyIds) => {
    const query = db
      .from('news_story')
      .select('id')
      .in('id', storyIds)
      .not('extracted_at', 'is', null);
    const { data: extracted, error } = await (detail ? query.eq('extract_detail', detail) : query);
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
