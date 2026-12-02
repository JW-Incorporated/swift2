#!/usr/bin/env node
// Manual, snapshotted headline correction for one live current_item (docs/decisions.md 2026-12-02).
// Default is a dry run; --apply writes. Undo: restore-copy-snapshot.mjs --id <id> --no-dry-run
// (it restores current_item only; re-run this script with the old headline to re-mirror the doc title).
//
// Usage (needs tsx for the redline import; the workflow runs it via `npx --no-install tsx`):
//   npx --no-install tsx scripts/news/correct-current-item.mjs --id <uuid> --headline "<text>" [--apply]

import { pathToFileURL } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { serviceClient } from '../lib/supabase.mjs';

export const CORRECTION_SNAPSHOT_REASON = 'manual_correction';
export const HEADLINE_MAX = 140;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseArgs(argv) {
  const options = { id: null, headline: null, apply: false };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--id') options.id = argv[++index] ?? null;
    else if (arg === '--headline') options.headline = argv[++index] ?? null;
    else if (arg === '--apply') options.apply = true;
    else throw new Error('usage: correct-current-item.mjs --id <uuid> --headline "<text>" [--apply]');
  }
  if (!options.id || !UUID.test(options.id)) throw new Error('--id must be a current_item uuid');
  if (options.headline == null) throw new Error('--headline is required');
  return options;
}

export function normalizeHeadline(value) {
  const headline = String(value).replace(/\s+/g, ' ').trim();
  if (!headline) throw new Error('--headline must not be empty');
  if (headline.length > HEADLINE_MAX) {
    throw new Error(`headline is ${headline.length} characters; the pipeline cap is ${HEADLINE_MAX}`);
  }
  return headline;
}

export async function correctHeadline(db, options, { screen, log = console.log, now = new Date() }) {
  const headline = normalizeHeadline(options.headline);
  const hit = screen(headline);
  if (hit) throw new Error(`headline fails the redline screen (${hit}); nothing was touched`);

  const { data: row, error: readError } = await db.from('current_item')
    .select('id,headline,summary,detail,facts,writing_score,retracted_at')
    .eq('id', options.id)
    .maybeSingle();
  if (readError) throw new Error(`load current_item: ${readError.message}`);
  if (!row) throw new Error(`no current_item ${options.id}`);
  if (row.retracted_at) throw new Error(`current_item ${options.id} is retracted; refusing`);
  if (row.headline === headline) throw new Error('headline is already the current headline; nothing to do');

  log(`${options.apply ? 'apply' : 'dry run'}: current_item ${options.id}`);
  log(`old headline: ${JSON.stringify(row.headline)}`);
  log(`new headline: ${JSON.stringify(headline)}`);
  if (!options.apply) {
    log(`would snapshot (reason ${CORRECTION_SNAPSHOT_REASON}), update current_item.headline and knowledge_doc.title for current:${options.id}`);
    return { applied: false, headline };
  }

  const { error: snapshotError } = await db.from('current_item_copy_snapshot').insert({
    current_item_id: row.id,
    headline: row.headline,
    summary: row.summary,
    detail: row.detail,
    facts: row.facts,
    writing_score: row.writing_score,
    reason: CORRECTION_SNAPSHOT_REASON,
  });
  if (snapshotError) throw new Error(`snapshot failed, nothing written: ${snapshotError.message}`);

  const { data: updated, error: updateError } = await db.from('current_item')
    .update({ headline })
    .eq('id', row.id)
    .eq('headline', row.headline)
    .is('retracted_at', null)
    .select('id');
  if (updateError) throw new Error(`update current_item: ${updateError.message}`);
  if (!updated || updated.length === 0) throw new Error('current_item changed while correcting; nothing written, re-run');

  const { data: docs, error: docError } = await db.from('knowledge_doc')
    .update({ title: headline, updated_at: now.toISOString() })
    .eq('id', `current:${row.id}`)
    .select('id');
  if (docError) throw new Error(`current_item updated but knowledge_doc mirror failed: ${docError.message}`);
  const mirrored = (docs ?? []).length;
  log(`corrected current_item ${row.id}: ${JSON.stringify(row.headline)} -> ${JSON.stringify(headline)} (snapshotted, doc title mirrored: ${mirrored > 0})`);
  return { applied: true, headline, mirrored: mirrored > 0 };
}

async function defaultScreen() {
  const { screenTopic } = await import('@swift2/shared/redline');
  return screenTopic;
}

export async function main(argv = process.argv.slice(2), deps = {}) {
  const options = parseArgs(argv);
  normalizeHeadline(options.headline);
  const screen = deps.screen ?? await defaultScreen();
  const client = deps.client ?? serviceClient();
  if (!client) throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set');
  return correctHeadline(client, options, {
    screen,
    log: deps.log,
    now: deps.now,
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runMain(main, { name: 'correct-current-item' });
}
