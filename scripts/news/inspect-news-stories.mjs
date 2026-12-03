#!/usr/bin/env node
// Read-only news pipeline inspector (issue #7328). Dumps every news_story
// created in the last N days with its sources and raw items, plus every
// current_item created in that window, as ONE JSON document between marker
// lines in the job log (and to a file the workflow uploads). SELECTs only.
// The repo is PUBLIC: only already-public news metadata is read (titles,
// outlet names, URL hosts, tiers, flags); no user tables, no secrets.
//
//   INSPECT_DAYS=14 node scripts/news/inspect-news-stories.mjs
//
// Needs SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY.

import { appendFileSync, writeFileSync } from 'node:fs';
import { serviceClient } from '../lib/supabase.mjs';
import { runMain } from '../lib/cli.mjs';
import { isMain } from '../lib/is-main.mjs';

export const BEGIN_MARKER = '===NEWS-STORIES-JSON-BEGIN===';
export const END_MARKER = '===NEWS-STORIES-JSON-END===';
export const PAGE_SIZE = 1000;
export const CHUNK_SIZE = 100;
export const DEFAULT_DAYS = 14;
export const MAX_DAYS = 30;
const PUBLISHED_ERA = 'tloas';

const BASE_STORY_COLS = 'id,first_seen_at,canonical_title,extracted_at,v2_attempts,v2_last_attempt_at,source_count,verification_status';
const STORY_COLS = `${BASE_STORY_COLS},extract_outcome,extract_detail,merged_into_item,extract_sources,extract_hosts,extract_at`;
const SOURCE_COLS = 'id,story_id,raw_item_id,outlet_name,url,tier,created_at';
const RAW_COLS = 'id,title,published_at,similarity_key';
const ITEM_COLS = 'id,story_id,era_id,headline,created_at,observed_on,redline_ok,quality_hold_reason,retracted_at,promoted_to,merged_into,expires_at,media_kind,image_url,embed';

export function parseDays(raw) {
  const text = String(raw ?? '').trim();
  if (text === '') return DEFAULT_DAYS;
  if (!/^\d+$/.test(text)) throw new Error(`invalid days ${JSON.stringify(text)}: expected an integer 1-${MAX_DAYS}`);
  const days = Number(text);
  if (days < 1 || days > MAX_DAYS) throw new Error(`invalid days ${days}: expected an integer 1-${MAX_DAYS}`);
  return days;
}

export function chunk(list, size = CHUNK_SIZE) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** Ordered range paging. `fetchPage(from, to)` resolves { data, error }; stops on the first short page. */
export async function fetchAllPages(fetchPage, label, pageSize = PAGE_SIZE) {
  const rows = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await fetchPage(from, from + pageSize - 1);
    if (error) throw new Error(`${label} load failed: ${error.message}`);
    const page = data ?? [];
    rows.push(...page);
    if (page.length < pageSize) break;
  }
  return rows;
}

export function hostOf(url) {
  if (!url) return 'none';
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return 'unparseable';
  }
}

export function shapeSource(source, raw) {
  return {
    outletName: source.outlet_name,
    host: hostOf(source.url),
    tier: source.tier,
    createdAt: source.created_at,
    rawTitle: raw?.title ?? null,
    rawPublishedAt: raw?.published_at ?? null,
    similarityKey: raw?.similarity_key ?? null,
  };
}

/** Published = the feed's live definition (embed-pass liveItems): redline_ok, not retracted/promoted/merged, unexpired, tloas. */
export function itemState(row, now) {
  if (row.retracted_at) return 'retracted';
  if (row.promoted_to) return 'promoted';
  if (row.merged_into) return 'merged';
  if (!row.redline_ok) return 'held';
  if (row.expires_at && Date.parse(row.expires_at) <= now.getTime()) return 'expired';
  return row.era_id === PUBLISHED_ERA ? 'published' : 'other_era';
}

export function shapeItem(row, now) {
  return {
    id: row.id,
    storyId: row.story_id,
    eraId: row.era_id,
    headline: row.headline,
    createdAt: row.created_at,
    observedOn: row.observed_on,
    state: itemState(row, now),
    redlineOk: row.redline_ok,
    qualityHoldReason: row.quality_hold_reason ?? null,
    retractedAt: row.retracted_at ?? null,
    promotedTo: row.promoted_to ?? null,
    expiresAt: row.expires_at ?? null,
    mediaKind: row.media_kind,
    hasImageUrl: Boolean(row.image_url),
    hasEmbed: row.embed !== null && row.embed !== undefined,
    mergedInto: row.merged_into ?? null,
  };
}

/**
 * Derived from extracted_at plus the story's current_item rows. The worker's own decision and reason code
 * (#7346) are reported beside it as extractOutcome / extractDetail; stories extracted before that are null.
 */
export function storyOutcome(story, items) {
  if (items.some((i) => i.state === 'published')) return 'published';
  if (items.some((i) => i.state === 'held')) return 'item_held';
  if (items.length > 0) return 'item_not_live';
  return story.extracted_at ? 'extracted_no_item' : 'not_extracted';
}

export function shapeStory(story, sources, rawById, items) {
  return {
    id: story.id,
    createdAt: story.first_seen_at,
    canonicalTitle: story.canonical_title,
    outcome: storyOutcome(story, items),
    extractedAt: story.extracted_at ?? null,
    v2Attempts: story.v2_attempts ?? null,
    v2LastAttemptAt: story.v2_last_attempt_at ?? null,
    extractOutcome: story.extract_outcome ?? null,
    extractDetail: story.extract_detail ?? null,
    mergedIntoItem: story.merged_into_item ?? null,
    extractSources: story.extract_sources ?? null,
    extractHosts: story.extract_hosts ?? null,
    extractAt: story.extract_at ?? null,
    sourceCount: story.source_count,
    verificationStatus: story.verification_status,
    itemIds: items.map((i) => i.id),
    itemHoldReasons: items.filter((i) => i.state === 'held').map((i) => i.qualityHoldReason),
    sources: sources.map((s) => shapeSource(s, rawById.get(s.raw_item_id))),
  };
}

const countBy = (list, key) => {
  const out = {};
  for (const entry of list) out[entry[key]] = (out[entry[key]] ?? 0) + 1;
  return out;
};

export function buildDocument({ now, days, storyRows, sourceRows, rawRows, itemRows }) {
  const rawById = new Map(rawRows.map((r) => [r.id, r]));
  const sourcesByStory = new Map();
  for (const s of sourceRows) sourcesByStory.set(s.story_id, [...(sourcesByStory.get(s.story_id) ?? []), s]);
  const items = itemRows.map((r) => shapeItem(r, now));
  const itemsByStory = new Map();
  for (const i of items) if (i.storyId) itemsByStory.set(i.storyId, [...(itemsByStory.get(i.storyId) ?? []), i]);
  const stories = storyRows.map((s) => shapeStory(s, sourcesByStory.get(s.id) ?? [], rawById, itemsByStory.get(s.id) ?? []));
  return {
    generatedAt: now.toISOString(),
    days,
    rowCounts: { news_story: storyRows.length, news_story_source: sourceRows.length, news_raw_item: rawRows.length, current_item: itemRows.length },
    storyOutcomes: countBy(stories, 'outcome'),
    itemStates: countBy(items, 'state'),
    stories,
    items,
  };
}

async function loadChunked(db, table, columns, column, ids, label) {
  const rows = [];
  for (const part of chunk(ids)) {
    rows.push(...await fetchAllPages((from, to) => db.from(table).select(columns).in(column, part).order('id', { ascending: true }).range(from, to), label));
  }
  return rows;
}

/** The #7346 outcome columns, until their migration has applied, fall back to the old column list (like loadPendingStories). */
async function loadStories(db, since) {
  const page = (cols) => (from, to) => db.from('news_story').select(cols).gte('first_seen_at', since)
    .order('first_seen_at', { ascending: true }).order('id', { ascending: true }).range(from, to);
  const { error } = await page(STORY_COLS)(0, 0);
  if (error?.code !== '42703' && error?.code !== 'PGRST204') return fetchAllPages(page(STORY_COLS), 'news_story');
  console.warn('news-stories: the extract outcome columns are not there yet (#7346 migration pending); loading without them');
  return fetchAllPages(page(BASE_STORY_COLS), 'news_story');
}

export async function collect(db, now, days) {
  const since = new Date(now.getTime() - days * 86_400_000).toISOString();
  const storyRows = await loadStories(db, since);
  const itemRows = await fetchAllPages((from, to) => db.from('current_item').select(ITEM_COLS).gte('created_at', since)
    .order('created_at', { ascending: true }).order('id', { ascending: true }).range(from, to), 'current_item');
  const sourceRows = await loadChunked(db, 'news_story_source', SOURCE_COLS, 'story_id', storyRows.map((s) => s.id), 'news_story_source');
  const rawIds = [...new Set(sourceRows.map((s) => s.raw_item_id).filter(Boolean))];
  const rawRows = await loadChunked(db, 'news_raw_item', RAW_COLS, 'id', rawIds, 'news_raw_item');
  return buildDocument({ now, days, storyRows, sourceRows, rawRows, itemRows });
}

export function summaryMarkdown(doc) {
  const kv = (o) => Object.entries(o).map(([k, v]) => `| ${k} | ${v} |`).join('\n') || '| none | 0 |';
  return [
    '## news stories inspector',
    `Window: last ${doc.days} days, generated ${doc.generatedAt}. Full JSON is in the job log between the markers and in the \`news-stories\` artifact.`,
    '', '| table | rows |', '| --- | --- |', kv(doc.rowCounts),
    '', '| story outcome | stories |', '| --- | --- |', kv(doc.storyOutcomes),
    '', '| item state | items |', '| --- | --- |', kv(doc.itemStates),
  ].join('\n');
}

async function main() {
  let days;
  try {
    days = parseDays(process.env.INSPECT_DAYS);
  } catch (err) {
    console.error(`inspect-news-stories: ${err.message}`);
    return 1;
  }
  const db = serviceClient();
  if (!db) {
    console.error('inspect-news-stories: missing env SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY, nothing to do.');
    return 1;
  }
  const doc = await collect(db, new Date(), days);
  const json = JSON.stringify(doc);
  writeFileSync(process.env.NEWS_STORIES_OUT || 'news-stories.json', json);
  console.log(`${BEGIN_MARKER}\n${json}\n${END_MARKER}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summaryMarkdown(doc)}\n`);
  return 0;
}

if (isMain(import.meta.url, process.argv[1])) {
  runMain(main, { name: 'inspect-news-stories' });
}
