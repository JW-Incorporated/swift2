// The shared half of a live item's late video (#7320, docs/decisions.md 2026-12-02): which items
// are live, and the one guarded write that attaches a verified embed. The embed pass and the
// manual correction path (scripts/news/attach-live-video.mjs) both call this, so the rules and
// the write cannot drift apart.

import type { SupabaseClient } from '@supabase/supabase-js';
import { extractYouTubeId, outletLabel, type CurrentItemEmbed } from '@swift2/shared';
import type { SourceTier } from '@swift2/shared/news';
import { CHANNELS } from '@swift2/shared/youtube-channels';
import { CURRENT_ITEM_EXPIRY_DAYS } from './expiry';

export type Credit = { name: string; url: string; tier: SourceTier };

export function channelName(channelId: string | undefined): string {
  return CHANNELS.find((channel) => channel.channelId === channelId)?.name ?? 'unknown channel';
}

/** Published, unexpired live items of an era: redline ok, not retracted, promoted or merged. */
export function liveItems(db: SupabaseClient, eraId: string, now: Date, columns: string) {
  const since = new Date(now.getTime() - CURRENT_ITEM_EXPIRY_DAYS * 86_400_000).toISOString().slice(0, 10);
  return db
    .from('current_item')
    .select(columns)
    .eq('era_id', eraId)
    .eq('redline_ok', true)
    .is('retracted_at', null)
    .is('promoted_to', null)
    .is('merged_into', null)
    .gt('expires_at', now.toISOString())
    .gte('observed_on', since);
}

/**
 * Writes `embed`, a credit for the video's source if the item does not already credit that video,
 * and `updated_at` - nothing else. Guarded on the item still having no embed and not being retracted.
 * Returns false when the guard matched no row; throws on a database error.
 */
export async function attachVerifiedEmbed(
  db: SupabaseClient,
  item: { id: string; sources: Credit[] | null },
  pick: { embed: CurrentItemEmbed; source: { outlet_name: string; url: string; tier: SourceTier } },
  now: Date,
): Promise<boolean> {
  const credits = item.sources ?? [];
  const credited = credits.some((credit) => extractYouTubeId(credit.url) === pick.embed.videoId);
  const credit: Credit = {
    name: outletLabel({ name: pick.source.outlet_name, url: pick.source.url }),
    url: pick.source.url,
    tier: pick.source.tier,
  };
  const { data: updated, error } = await db
    .from('current_item')
    .update({
      embed: pick.embed,
      ...(credited ? {} : { sources: [...credits, credit] }),
      updated_at: now.toISOString(),
    })
    .eq('id', item.id)
    .is('embed', null)
    .is('retracted_at', null)
    .select('id');
  if (error) throw new Error(error.message);
  return (updated ?? []).length > 0;
}
