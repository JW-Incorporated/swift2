import type { SupabaseClient } from '@supabase/supabase-js';
import { isRefusedSource } from '@swift2/shared';
import { REFUSED_OUTLETS_HOLD } from '../extract/extract-outcome';
import { HEADLINE_ONLY_HOLD } from '../extract/facts';
import { hostOf, sourcesClearFloor } from '../extract/worth-gate';
import type { ExistingSourceRow, StorySourceStore } from './story-source-store';
import type { StorySourceRow } from './story-sources';

/**
 * A story whose existing sources failed the tier floor and whose sources now clear it is queued for
 * extraction again, once: the transition cannot repeat without sources being removed, so a re-opened
 * story settles after one pass. Stories that already have a current_item row (published, significance
 * or quality hold) are never re-opened; the extract stage gates the rest through the whole normal path.
 * A story held because it rests on a refused outlet, or because only a headline could be read, may already have cleared the floor, so it is queued
 * again for every new article by another outlet, once its link is resolved. Each needs a new link, so this cannot loop either.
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
  const isNews = (storyId: string, row: StorySourceRow) =>
    row.story_id === storyId && hostOf(row.url) !== 'news.google.com' && !isRefusedSource({ name: row.outlet_name, url: row.url }) && !before.get(storyId)!.some((prior) => prior.url === row.url);
  const supported = [...before.keys()].filter((storyId) => !worthy.includes(storyId) && rows.some((row) => isNews(storyId, row)));
  let reopened = worthy.length > 0 ? await store.reopenUnpublished(worthy) : 0;
  if (supported.length > 0) for (const hold of [REFUSED_OUTLETS_HOLD, HEADLINE_ONLY_HOLD]) reopened += await store.reopenUnpublished(supported, hold);
  if (reopened > 0) console.log(`news-worker: reopened ${reopened} held ${reopened === 1 ? 'story' : 'stories'} after new sources arrived`);
}

export function supabaseReopenUnpublished(db: SupabaseClient): (storyIds: string[], detail?: string) => Promise<number> {
  return async (storyIds, detail) => {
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
