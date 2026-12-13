// Bounded per-cycle pass over published live items (#7320, docs/decisions.md
// 2026-12-02). An official upload usually reaches a story hours after the item
// was written, and extraction never looks at that story again, so the embed is
// resolved here instead. DB reads/writes plus one keyless oEmbed call per
// candidate video. The only LLM call is video-offer.ts's, for a video whose own story was
// held this cycle (at most 3). Nothing here publishes, un-holds or rewrites.

import type { SupabaseClient } from '@supabase/supabase-js';
import { extractYouTubeId, type CurrentItemEmbed } from '@swift2/shared';
import type { SourceTier } from '@swift2/shared/news';
import { CHANNELS, titleIsAboutTaylor } from '@swift2/shared/youtube-channels';
import type { WorkerClaudeCaller } from '../claude-call';
import { readCuratedVideoIds } from '../sources/curated-videos';
import { attachVerifiedEmbed, channelName, liveItems, type Credit } from './embed-attach';
import { offerHeldVideos } from './video-offer';
import { resolveYouTubeEmbed } from './youtube-embed';

const EMBED_SOURCE_WINDOW_HOURS = 24;
const MAX_EMBEDS_ATTACHED_PER_RUN = 5;
const MAX_EMBEDS_VERIFIED_PER_RUN = 15;
const MAX_SOURCE_ROWS = 50;
const MAX_EMBEDDED_ROWS = 200;
const MAX_CANDIDATES_PER_ITEM = 3;
const TAYLOR_CHANNEL_ID = CHANNELS.find((channel) => channel.handle === '@TaylorSwift')?.channelId;

interface SourceRow {
  story_id: string;
  raw_item_id: string | null;
  outlet_name: string;
  url: string;
  tier: SourceTier;
  created_at: string;
}
interface ItemRow {
  id: string;
  story_id: string;
  created_at: string | null;
  sources: Credit[] | null;
}
interface EmbeddedRow {
  id: string;
  image_url: string | null;
  embed: CurrentItemEmbed | null;
}
type Candidate = SourceRow & { videoId: string; uploadedAt: string };

export interface EmbedPassResult {
  checked: number;
  attached: number;
  cleared: number;
  warnings: string[];
}

export interface EmbedPassOptions {
  fetchImpl?: typeof fetch;
  now?: Date;
  env?: NodeJS.ProcessEnv;
  curatedIds?: () => Set<string>;
  claude?: WorkerClaudeCaller;
}

const OFF_WORDS = new Set(['off', '0', 'false', 'disabled', 'no']);

/** NEWS_EMBED_PASS set to off, 0, false, disabled or no (any case) is the kill switch; unset, empty or anything else leaves the pass on. */
export function embedPassEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return !OFF_WORDS.has((env.NEWS_EMBED_PASS ?? '').trim().toLowerCase());
}

/**
 * Keeps a published live item's video in step with its story and with the curated lane.
 * - Clear: an embed whose video id the curated seed now cites is removed (the curated lane owns it).
 * - Attach: an item with no embed takes a video from a source of its story that attached after the item was
 *   written, or from any source of a story merged into it or offered to it (extraction never saw those; the
 *   title must then be about Taylor herself, `titleIsAboutTaylor`), within the last
 *   EMBED_SOURCE_WINDOW_HOURS, if `resolveYouTubeEmbed` accepts it and it is
 *   neither curated nor already on another live item. A source that fails is retried only while it is
 *   inside that window, so nothing is retried forever and no marker is stored.
 * - One video per item: Taylor Swift's own channel first, then the earliest upload, then the video id.
 * Any failure is a warning; it never reaches the cycle's errors.
 */
export async function runEmbedPass(
  db: SupabaseClient,
  eraId: string,
  options: EmbedPassOptions = {},
): Promise<EmbedPassResult> {
  const result: EmbedPassResult = { checked: 0, attached: 0, cleared: 0, warnings: [] };
  if (!embedPassEnabled(options.env)) return result;
  const now = options.now ?? new Date();
  try {
    let curated: Set<string> | undefined;
    const isCurated = (videoId: string) => (curated ??= (options.curatedIds ?? readCuratedVideoIds)()).has(videoId);
    const onLiveItems = await clearCuratedEmbeds(db, eraId, now, isCurated, result);
    await attachLateEmbeds(db, eraId, now, isCurated, onLiveItems, options, result);
  } catch (error) {
    warn(result, `embed pass failed: ${(error as Error).message}`);
  }
  return result;
}

function warn(result: EmbedPassResult, message: string): void {
  result.warnings.push(message);
  console.warn(`news-worker: ${message}`);
}

async function clearCuratedEmbeds(
  db: SupabaseClient,
  eraId: string,
  now: Date,
  isCurated: (videoId: string) => boolean,
  result: EmbedPassResult,
): Promise<Set<string>> {
  const { data, error } = await liveItems(db, eraId, now, 'id,image_url,embed')
    .not('embed', 'is', null)
    .order('observed_on', { ascending: false })
    .order('id', { ascending: true })
    .limit(MAX_EMBEDDED_ROWS);
  if (error) throw new Error(`embedded item load failed: ${error.message}`);
  if ((data ?? []).length === MAX_EMBEDDED_ROWS) {
    warn(result, `embedded-item list was truncated at ${MAX_EMBEDDED_ROWS} rows; duplicate and curated checks may be incomplete`);
  }
  const onLiveItems = new Set<string>();
  for (const row of (data ?? []) as unknown as EmbeddedRow[]) {
    const videoId = row.embed?.videoId;
    if (!videoId) continue;
    onLiveItems.add(videoId);
    if (!isCurated(videoId)) continue;
    const { data: updated, error: writeError } = await db
      .from('current_item')
      .update({ embed: null, media_kind: row.image_url ? 'image' : 'text', updated_at: now.toISOString() })
      .eq('id', row.id)
      .not('embed', 'is', null)
      .select('id');
    if (writeError) {
      warn(result, `embed pass could not clear video ${videoId} from item ${row.id}: ${writeError.message}`);
    } else if ((updated ?? []).length > 0) {
      result.cleared++;
      console.log(
        `news-worker: embed pass cleared video ${videoId} (${channelName(row.embed?.channelId)}) from item ${row.id}: now a curated record`,
      );
    }
  }
  return onLiveItems;
}

async function loadCandidates(db: SupabaseClient, now: Date): Promise<Candidate[]> {
  const since = new Date(now.getTime() - EMBED_SOURCE_WINDOW_HOURS * 3_600_000).toISOString();
  const { data, error } = await db
    .from('news_story_source')
    .select('story_id,raw_item_id,outlet_name,url,tier,created_at')
    .gte('created_at', since)
    .ilike('url', '%youtu%')
    .order('created_at', { ascending: true })
    .limit(MAX_SOURCE_ROWS);
  if (error) throw new Error(`video source load failed: ${error.message}`);
  const rows = ((data ?? []) as SourceRow[]).flatMap((row) => {
    const videoId = extractYouTubeId(row.url);
    return videoId ? [{ ...row, videoId }] : [];
  });
  const rawIds = [...new Set(rows.flatMap((row) => (row.raw_item_id ? [row.raw_item_id] : [])))];
  const uploaded = new Map<string, string>();
  if (rawIds.length > 0) {
    const { data: raw, error: rawError } = await db.from('news_raw_item').select('id,published_at').in('id', rawIds);
    if (rawError) throw new Error(`video upload time load failed: ${rawError.message}`);
    for (const item of (raw ?? []) as { id: string; published_at: string | null }[]) {
      if (item.published_at) uploaded.set(item.id, item.published_at);
    }
  }
  return rows.map((row) => ({ ...row, uploadedAt: uploaded.get(row.raw_item_id ?? '') ?? row.created_at }));
}

const isMissingColumn = (error: { code?: string; message: string }) =>
  error.code === '42703' || error.code === 'PGRST204' || /schema cache|does not exist/i.test(error.message);

/** Story id -> the live item it was merged into (news_story.merged_into_item, #7369), for the candidates' stories. */
async function loadMergedInto(db: SupabaseClient, storyIds: string[], result: EmbedPassResult): Promise<Map<string, string> | undefined> {
  const { data, error } = await db
    .from('news_story')
    .select('id,merged_into_item')
    .in('id', storyIds)
    .not('merged_into_item', 'is', null)
    .limit(MAX_SOURCE_ROWS);
  if (error) {
    warn(result, isMissingColumn(error)
      ? `embed pass used own stories only: news_story.merged_into_item does not exist yet (${error.message})`
      : `embed pass used own stories only: merged story load failed: ${error.message}`);
    return undefined;
  }
  return new Map(((data ?? []) as { id: string; merged_into_item: string }[]).map((row) => [row.id, row.merged_into_item]));
}

async function attachLateEmbeds(
  db: SupabaseClient,
  eraId: string,
  now: Date,
  isCurated: (videoId: string) => boolean,
  onLiveItems: Set<string>,
  options: EmbedPassOptions,
  result: EmbedPassResult,
): Promise<void> {
  const candidates = await loadCandidates(db, now);
  if (candidates.length === 0) return;
  const storyIds = [...new Set(candidates.map((candidate) => candidate.story_id))];
  const merged = await loadMergedInto(db, storyIds, result);
  const mergedInto = merged ?? new Map<string, string>();
  const verified = new Map<string, CurrentItemEmbed | undefined>();
  const verify = async (source: Candidate): Promise<CurrentItemEmbed | undefined> => {
    if (!verified.has(source.videoId)) {
      if (result.checked >= MAX_EMBEDS_VERIFIED_PER_RUN) return undefined;
      result.checked++;
      verified.set(source.videoId, await resolveYouTubeEmbed(
        [{ outletName: source.outlet_name, url: source.url, tier: source.tier }], options.fetchImpl, () => now,
      ));
    }
    return verified.get(source.videoId);
  };
  const aboutTaylor = (embed: CurrentItemEmbed) => embed.channelId === TAYLOR_CHANNEL_ID || titleIsAboutTaylor(embed.title);
  const open = merged
    ? candidates.filter((candidate) => !merged.has(candidate.story_id) && !isCurated(candidate.videoId) && !onLiveItems.has(candidate.videoId))
    : [];
  try {
    const offered = await offerHeldVideos(db, eraId, open, {
      now,
      claude: options.claude,
      describe: async (offer) => {
        const embed = await verify(open.find((candidate) => candidate.videoId === offer.videoId)!);
        return embed?.title && aboutTaylor(embed) ? { title: embed.title, channel: channelName(embed.channelId) } : undefined;
      },
    });
    for (const [storyId, itemId] of offered) mergedInto.set(storyId, itemId);
  } catch (error) {
    warn(result, `video offers skipped: ${(error as Error).message}`);
  }
  const targets = [...new Set(mergedInto.values())];
  const items = liveItems(db, eraId, now, 'id,story_id,created_at,sources');
  const { data, error } = await (targets.length > 0
    ? items.or(`story_id.in.(${storyIds.join(',')}),id.in.(${targets.join(',')})`)
    : items.in('story_id', storyIds))
    .is('embed', null)
    .order('observed_on', { ascending: false })
    .order('id', { ascending: true });
  if (error) throw new Error(`live item load failed: ${error.message}`);

  for (const item of (data ?? []) as unknown as ItemRow[]) {
    if (result.attached >= MAX_EMBEDS_ATTACHED_PER_RUN) break;
    const writtenAt = item.created_at ? Date.parse(item.created_at) : 0;
    const late = candidates
      .filter((candidate) =>
        (candidate.story_id === item.story_id && Date.parse(candidate.created_at) > writtenAt) ||
        mergedInto.get(candidate.story_id) === item.id)
      .filter((candidate, index, all) => all.findIndex((other) => other.videoId === candidate.videoId) === index)
      .slice(0, MAX_CANDIDATES_PER_ITEM);
    const accepted: { source: Candidate; embed: CurrentItemEmbed }[] = [];
    for (const source of late) {
      const skip = (why: string) =>
        console.log(`news-worker: embed pass left item ${item.id} without video ${source.videoId} (${source.outlet_name}): ${why}`);
      if (isCurated(source.videoId)) skip('already a curated record');
      else if (onLiveItems.has(source.videoId)) skip('already on another live item');
      else {
        const embed = await verify(source);
        if (!verified.has(source.videoId)) continue;
        if (!embed) skip('not verified on an allowlisted channel');
        else if (source.story_id !== item.story_id && !aboutTaylor(embed)) skip('its title is not about Taylor herself');
        else accepted.push({ source, embed });
      }
    }
    const pick = accepted.sort((a, b) =>
      Number(b.embed.channelId === TAYLOR_CHANNEL_ID) - Number(a.embed.channelId === TAYLOR_CHANNEL_ID) ||
      (Date.parse(a.source.uploadedAt) || 0) - (Date.parse(b.source.uploadedAt) || 0) ||
      a.embed.videoId.localeCompare(b.embed.videoId))[0];
    if (!pick) continue;
    try {
      if (!(await attachVerifiedEmbed(db, item, pick, now))) continue;
      onLiveItems.add(pick.embed.videoId);
      result.attached++;
      console.log(
        `news-worker: embed pass attached video ${pick.embed.videoId} (${channelName(pick.embed.channelId)}) to item ${item.id}` +
          (pick.source.story_id === item.story_id ? '' : ' via=merged_story'),
      );
    } catch (error) {
      warn(result, `embed pass could not attach video ${pick.embed.videoId} to item ${item.id}: ${(error as Error).message}`);
    }
  }
}
