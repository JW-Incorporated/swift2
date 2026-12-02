#!/usr/bin/env node
// One-off repair for source credits that name the aggregator ("Google News", "unknown", or no name
// at all) instead of the publisher. The publisher is re-derived from the stored raw item through
// the pipeline's own candidateFromRaw / planStorySources — nothing is guessed, and a credit with
// no raw item or no derivable publisher is reported and left alone.
//   1. current_item.sources (+ the mirrored current:<id> knowledge_doc): the name only.
//   2. news_story_source rows named "unknown" / "Google News…": outlet_name only. A row whose
//      publisher is already credited on the story is kept as is; the pipeline's next re-plan of
//      that story folds it in and recomputes verification.
// Default is a dry run that prints old -> new per row; --apply writes and prints each written
// credit old -> new, so the run log is the record (counts also go to the step summary). It never
// deletes a row and never changes a url or a tier (a tier is only earned by a resolved publisher
// link). Every write is guarded: a row that changed since it was read, or a rename onto a name the
// story already has, is logged and skipped.
//
// Usage (needs tsx for the worker imports; the workflow runs it via `npx --no-install tsx`):
//   npx --no-install tsx scripts/news/heal-source-labels.mjs [--apply]

import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isPlaceholderOutletName, outletLabel } from '@swift2/shared';
import { runMain } from '../lib/cli.mjs';
import { serviceClient } from '../lib/supabase.mjs';
import { candidateFromRaw, existingCandidate } from '../../apps/worker/src/pipeline/story-source-store.ts';
import { planStorySources } from '../../apps/worker/src/pipeline/story-sources.ts';
import { googleNewsArticleId } from '../../apps/worker/src/sources/resolve-google-news.ts';

const RAW_COLUMNS =
  'id, external_id, url, title, snippet, author, publisher, publisher_url, resolved_tier, news_source(name, tier, source_type)';
const SOURCE_COLUMNS = 'id, story_id, raw_item_id, outlet_name, url, tier';
const PAGE = 500;
const CHUNK = 10;

/** The publisher the pipeline derives for a raw item, or null when it only has the feed's name. */
export function publisherOf(raw) {
  const name = candidateFromRaw('heal', raw).outletName;
  return name === raw.news_source?.name || isPlaceholderOutletName(name) ? null : name;
}

export function parseArgs(argv) {
  if (argv.some((arg) => arg !== '--apply')) throw new Error('usage: heal-source-labels.mjs [--apply]');
  return { apply: argv.includes('--apply') };
}

async function all(query) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query().order('id').range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE) return rows;
  }
}

async function byChunks(values, query) {
  const rows = [];
  for (let at = 0; at < values.length; at += CHUNK) {
    const { data, error } = await query(values.slice(at, at + CHUNK));
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
  }
  return rows;
}

const staleCredit = (source) => Boolean(source?.url) && isPlaceholderOutletName(outletLabel(source));

/**
 * Writes `next` only while the row's sources still equal the array this run read: the stored jsonb
 * value is the guard (as in the backfill writers), because not every writer of `sources` bumps
 * updated_at. False means the row changed in between and nothing was written.
 */
async function swapSources(db, table, id, read, next) {
  const { data, error } = await db.from(table).update({ sources: next })
    .eq('id', id).eq('sources', JSON.stringify(read)).select('id');
  if (error) throw new Error(`update ${table} ${id}: ${error.message}`);
  return (data ?? []).length > 0;
}

export async function healCurrentItems(db, { apply, log }) {
  const items = (await all(() => db.from('current_item').select('id,headline,sources')))
    .filter((item) => Array.isArray(item.sources) && item.sources.some(staleCredit));
  const urls = [...new Set(items.flatMap((item) => item.sources.filter(staleCredit).map((source) => source.url)))];
  const articleIds = [...new Set(urls.flatMap((url) => googleNewsArticleId(url) ?? []))];
  const raws = [
    ...await byChunks(articleIds, (chunk) => db.from('news_raw_item').select(RAW_COLUMNS).in('external_id', chunk)),
    ...await byChunks(urls, (chunk) => db.from('news_raw_item').select(RAW_COLUMNS).in('url', chunk)),
  ];
  const publisher = new Map();
  for (const raw of raws) {
    const name = publisherOf(raw);
    for (const key of [raw.external_id, raw.url]) if (name && key && !publisher.has(key)) publisher.set(key, name);
  }
  const rename = (source) =>
    (staleCredit(source) && (publisher.get(googleNewsArticleId(source.url)) ?? publisher.get(source.url))) || null;
  const relabel = (sources) => sources.map((source) => (rename(source) ? { ...source, name: rename(source) } : source));
  const stats = { renamed: 0, unresolved: 0, skipped: 0 };
  for (const item of items) {
    const where = `current_item ${item.id} ${JSON.stringify(item.headline)}`;
    const credit = (source) => `${JSON.stringify(source.name ?? '')} (shown as ${JSON.stringify(outletLabel(source))})`;
    const link = (source) => `[${String(source.url).slice(0, 72)}]`;
    const stale = item.sources.filter(staleCredit);
    for (const source of stale.filter((s) => !rename(s))) {
      stats.unresolved += 1;
      log(`${where}: ${credit(source)} unresolved (no raw item or no publisher), left as is ${link(source)}`);
    }
    const renames = stale.filter(rename);
    if (renames.length === 0) continue;
    if (apply && !(await swapSources(db, 'current_item', item.id, item.sources, relabel(item.sources)))) {
      stats.skipped += renames.length;
      log(`${where}: changed since it was read, skipped (nothing written; a later run picks it up)`);
      continue;
    }
    stats.renamed += renames.length;
    for (const source of renames) log(`${apply ? 'renamed' : 'would rename'} ${where}: ${credit(source)} -> ${JSON.stringify(rename(source))} ${link(source)}`);
    if (!apply) continue;
    const { data: doc, error: docError } = await db.from('knowledge_doc').select('id,sources').eq('id', `current:${item.id}`).maybeSingle();
    if (docError) throw new Error(`load knowledge_doc current:${item.id}: ${docError.message}`);
    if (!Array.isArray(doc?.sources) || !doc.sources.some(rename)) continue;
    if (!(await swapSources(db, 'knowledge_doc', doc.id, doc.sources, relabel(doc.sources)))) {
      log(`knowledge_doc ${doc.id}: changed since it was read, mirror skipped (the pipeline's next write of the item refreshes it)`);
    }
  }
  return stats;
}

export async function healStorySources(db, { apply, log }) {
  const stale = [
    ...await all(() => db.from('news_story_source').select(SOURCE_COLUMNS).eq('outlet_name', 'unknown')),
    ...await all(() => db.from('news_story_source').select(SOURCE_COLUMNS).ilike('outlet_name', 'google news%')),
  ].filter((row) => isPlaceholderOutletName(row.outlet_name));
  const storyIds = [...new Set(stale.map((row) => row.story_id))];
  const siblings = await byChunks(storyIds, (chunk) => db.from('news_story_source').select(SOURCE_COLUMNS).in('story_id', chunk));
  const rawIds = [...new Set(stale.flatMap((row) => (row.raw_item_id ? [row.raw_item_id] : [])))];
  const rawById = new Map((await byChunks(rawIds, (chunk) => db.from('news_raw_item').select(RAW_COLUMNS).in('id', chunk))).map((raw) => [raw.id, raw]));
  const credited = new Set(siblings.map((row) => `${row.story_id}\u0000${row.outlet_name}`));
  const stats = { renamed: 0, unresolved: 0, kept: 0, skipped: 0 };
  for (const row of stale) {
    const name = planStorySources([existingCandidate(row, rawById)]).rows[0]?.outlet_name;
    const label = `news_story_source ${row.id} (story ${row.story_id}): ${JSON.stringify(row.outlet_name)} ->`;
    if (isPlaceholderOutletName(name)) {
      stats.unresolved += 1;
      log(`${label} unresolved (no raw item or no publisher host), left as is`);
      continue;
    }
    const outcome = credited.has(`${row.story_id}\u0000${name}`) ? 'kept' : apply ? await renameStorySource(db, row, name) : 'renamed';
    stats[outcome] += 1;
    if (outcome === 'kept') log(`${label} ${JSON.stringify(name)} is already credited on this story, left as is`);
    else if (outcome === 'skipped') log(`${label} ${JSON.stringify(name)}: row changed since it was read, skipped (nothing written)`);
    else log(`${apply ? 'renamed' : 'would rename'} ${label} ${JSON.stringify(name)}`);
    if (outcome !== 'skipped') credited.add(`${row.story_id}\u0000${name}`);
  }
  return stats;
}

const UNIQUE_VIOLATION = '23505';

/**
 * Renames one row, never onto a name the story already has (unique story_id + outlet_name) and only
 * while the row still carries the name this run read. The target name is re-checked right before
 * the write, and the table's unique index settles a race after that: both end as "kept".
 */
async function renameStorySource(db, row, name) {
  const taken = await db.from('news_story_source').select('id').eq('story_id', row.story_id).eq('outlet_name', name);
  if (taken.error) throw new Error(`check news_story_source ${row.id}: ${taken.error.message}`);
  if ((taken.data ?? []).length > 0) return 'kept';
  const { data, error } = await db.from('news_story_source').update({ outlet_name: name })
    .eq('id', row.id).eq('outlet_name', row.outlet_name).select('id');
  if (error?.code === UNIQUE_VIOLATION) return 'kept';
  if (error) throw new Error(`update news_story_source ${row.id}: ${error.message}`);
  return (data ?? []).length > 0 ? 'renamed' : 'skipped';
}

export async function main(argv = process.argv.slice(2), deps = {}) {
  const { apply } = parseArgs(argv);
  const db = deps.client ?? serviceClient();
  if (!db) throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set');
  const log = deps.log ?? console.log;
  log(apply ? 'apply: renaming aggregator source credits' : 'dry run: nothing is written (pass --apply to write)');
  const items = await healCurrentItems(db, { apply, log });
  const sources = await healStorySources(db, { apply, log });
  const verb = apply ? 'renamed' : 'would rename';
  const counts = [
    `current_item credits: ${verb} ${items.renamed}, unresolved ${items.unresolved}, changed since read and skipped ${items.skipped}`,
    `news_story_source rows: ${verb} ${sources.renamed}, already credited ${sources.kept}, unresolved ${sources.unresolved}, changed since read and skipped ${sources.skipped}`,
  ];
  counts.forEach((line) => log(line));
  const summaryPath = deps.summaryPath ?? process.env.GITHUB_STEP_SUMMARY;
  if (summaryPath) {
    appendFileSync(summaryPath, `## Heal source labels (${apply ? 'apply' : 'plan, nothing written'})\n\n${counts.map((line) => `- ${line}`).join('\n')}\n\nEach credit is listed old -> new in the run log.\n`);
  }
  return { apply, items, sources };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runMain(main, { name: 'heal-source-labels' });
}
