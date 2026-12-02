#!/usr/bin/env node
// Manual attach of a verified official YouTube video to already-published live items
// (docs/decisions.md 2026-12-02). Enforces the embed pass's rules by calling its own functions:
// the live-item definition, the curated-seed check, the allowlisted-channel oEmbed verifier and
// the one guarded write. Default is a dry run. Pairs and the apply flag arrive through env only.
// Undo: set current_item.embed back to null for the item (see the decisions entry).
//
//   PAIRS="<item-uuid>:<video-id>,..." [APPLY=true] npx --no-install tsx scripts/news/attach-live-video.mjs

import { pathToFileURL } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { serviceClient } from '../lib/supabase.mjs';
import { CHANNELS } from '../../packages/shared/src/youtube-channels.mjs';
import { attachVerifiedEmbed, channelName, liveItems } from '../../apps/worker/src/extract/embed-attach.ts';
import { resolveYouTubeEmbed } from '../../apps/worker/src/extract/youtube-embed.ts';
import { readCuratedVideoIds } from '../../apps/worker/src/sources/curated-videos.ts';

export const MAX_PAIRS = 25;
const MAX_EMBEDDED_ROWS = 200;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const TAYLOR_CHANNEL_ID = CHANNELS.find((channel) => channel.handle === '@TaylorSwift')?.channelId;

export function parsePairs(text) {
  const entries = String(text ?? '').split(/[,\n]+/).map((entry) => entry.trim()).filter(Boolean);
  if (entries.length === 0) throw new Error('PAIRS is empty; give itemId:videoId pairs');
  if (entries.length > MAX_PAIRS) throw new Error(`${entries.length} pairs; at most ${MAX_PAIRS} per run`);
  return entries.map((entry) => {
    const parts = entry.split(':');
    const [itemId, videoId] = parts;
    if (parts.length !== 2 || !UUID.test(itemId)) throw new Error(`bad pair ${JSON.stringify(entry)}: item id must be a uuid, form itemId:videoId`);
    if (!VIDEO_ID.test(videoId)) throw new Error(`bad pair ${JSON.stringify(entry)}: video id must match ${VIDEO_ID}`);
    return { itemId, videoId };
  });
}

async function embeddedVideoIds(db, eraId, now) {
  const { data, error } = await liveItems(db, eraId, now, 'id,embed')
    .not('embed', 'is', null)
    .limit(MAX_EMBEDDED_ROWS);
  if (error) throw new Error(`embedded item load failed: ${error.message}`);
  if ((data ?? []).length === MAX_EMBEDDED_ROWS) {
    throw new Error(`embedded-item list was truncated at ${MAX_EMBEDDED_ROWS} rows; the duplicate check would be incomplete`);
  }
  return new Set((data ?? []).flatMap((row) => (row.embed?.videoId ? [row.embed.videoId] : [])));
}

export async function attachLiveVideos(db, pairs, { apply = false, now = new Date(), fetchImpl, curatedIds = readCuratedVideoIds, log = console.log } = {}) {
  const summary = { applied: [], wouldApply: [], refused: [] };
  const onLive = new Map();
  const claimedItems = new Set();
  let curated;
  const refuse = (pair, reason) => {
    summary.refused.push({ ...pair, reason });
    log(`refused ${pair.itemId}:${pair.videoId}: ${reason}`);
  };

  for (const pair of pairs) {
    const { itemId, videoId } = pair;
    const { data: head, error: headError } = await db.from('current_item').select('id,era_id').eq('id', itemId).maybeSingle();
    if (headError) throw new Error(`load current_item ${itemId}: ${headError.message}`);
    if (!head) { refuse(pair, 'no such current_item'); continue; }
    const { data: item, error: itemError } = await liveItems(db, head.era_id, now, 'id,sources,embed').eq('id', itemId).maybeSingle();
    if (itemError) throw new Error(`load live item ${itemId}: ${itemError.message}`);
    if (!item) { refuse(pair, 'not a published live item (redline, retracted, promoted, merged or expired)'); continue; }
    if (item.embed || claimedItems.has(itemId)) { refuse(pair, 'item already has a video'); continue; }
    curated ??= curatedIds();
    if (curated.has(videoId)) { refuse(pair, 'already a curated record (the curated lane owns it)'); continue; }
    if (!onLive.has(head.era_id)) onLive.set(head.era_id, await embeddedVideoIds(db, head.era_id, now));
    const taken = onLive.get(head.era_id);
    if (taken.has(videoId)) { refuse(pair, 'already on another live item'); continue; }

    const url = `https://www.youtube.com/watch?v=${videoId}`;
    const embed = await resolveYouTubeEmbed([{ outletName: 'YouTube', url, tier: 'official' }], fetchImpl, () => now);
    if (!embed) { refuse(pair, 'not verified on an allowlisted channel'); continue; }
    const channel = channelName(embed.channelId);

    if (!apply) {
      summary.wouldApply.push({ ...pair, channel });
      claimedItems.add(itemId);
      taken.add(videoId);
      log(`would attach video ${videoId} (${channel}) to item ${itemId}`);
      continue;
    }
    const source = { outlet_name: channel, url, tier: embed.channelId === TAYLOR_CHANNEL_ID ? 'official' : 'established' };
    if (!(await attachVerifiedEmbed(db, item, { embed, source }, now))) {
      refuse(pair, 'item changed (embed set or retracted) before the write; nothing written');
      continue;
    }
    summary.applied.push({ ...pair, channel });
    claimedItems.add(itemId);
    taken.add(videoId);
    log(`attached video ${videoId} (${channel}) to item ${itemId}`);
  }

  log(`${apply ? 'apply' : 'dry run'} summary: applied ${summary.applied.length}, would apply ${summary.wouldApply.length}, refused ${summary.refused.length}`);
  for (const entry of summary.refused) log(`  refused ${entry.itemId}:${entry.videoId} - ${entry.reason}`);
  return summary;
}

export async function main(argv = process.argv.slice(2), deps = {}) {
  const env = deps.env ?? process.env;
  if (argv.length > 0) throw new Error('attach-live-video.mjs takes no arguments; set PAIRS and APPLY in the environment');
  if (!env.PAIRS) throw new Error('missing env: PAIRS (itemId:videoId pairs, comma or newline separated)');
  const pairs = parsePairs(env.PAIRS);
  const client = deps.client ?? serviceClient(env);
  if (!client) throw new Error('missing env: SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set');
  return attachLiveVideos(client, pairs, {
    apply: env.APPLY === 'true',
    now: deps.now,
    fetchImpl: deps.fetchImpl,
    curatedIds: deps.curatedIds,
    log: deps.log,
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runMain(async () => { await main(); }, { name: 'attach-live-video' });
}
