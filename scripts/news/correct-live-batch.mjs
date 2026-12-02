#!/usr/bin/env node
// Reviewed BATCH of editorial corrections to published live news items (docs/decisions.md 2026-12-02).
// Extends the one-headline workflow correct-current-item.yml: same live-item definition, same
// manual_correction snapshot, same knowledge_doc mirror. Ops (scripts/news/batches/<BATCH>): edit
// headline/summary/detail (old must occur exactly once) or one fact's claim, merge a duplicate into a
// survivor (the worker's markDuplicateMerged + unionSources), retire (expires_at = now, quietly).
// Dry run by default; a refused op never stops the others. Inputs arrive through env only:
//
//   BATCH=<file name> [APPLY_BATCH=true] npx --no-install tsx scripts/news/correct-live-batch.mjs

import { pathToFileURL } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { serviceClient } from '../lib/supabase.mjs';
import { liveItems } from '../../apps/worker/src/extract/embed-attach.ts';
import { unionSources } from '../../apps/worker/src/extract/write-knowledge.ts';
import { planEdit } from './live-batch-edit.mjs';
import { checkBatchName, loadBatch } from './live-batch-file.mjs';
import { writeEdit, writeMerge, writeRetire } from './live-batch-writes.mjs';

const COLUMNS = 'id,era_id,headline,summary,detail,facts,writing_score,sources,heat,expires_at,updated_at';
const NOT_LIVE = 'not a published live item (redline, retracted, promoted, merged or expired)';
const quote = (value) => JSON.stringify(value);

async function loadItem(db, items, id, now) {
  if (items.has(id)) return { entry: items.get(id) };
  const { data: head, error: headError } = await db.from('current_item').select('id,era_id').eq('id', id).maybeSingle();
  if (headError) throw new Error(`load current_item ${id}: ${headError.message}`);
  if (!head) return { reason: 'no such current_item' };
  const { data: row, error } = await liveItems(db, head.era_id, now, COLUMNS).eq('id', id).maybeSingle();
  if (error) throw new Error(`load live item ${id}: ${error.message}`);
  if (!row) return { reason: NOT_LIVE };
  const copy = { headline: row.headline, summary: row.summary, detail: row.detail, facts: row.facts ?? null, writing_score: row.writing_score ?? null };
  const entry = { id, eraId: head.era_id, orig: copy, snapshotted: false, cur: { ...copy, sources: row.sources ?? [], heat: row.heat, expires_at: row.expires_at, updated_at: row.updated_at } };
  items.set(id, entry);
  return { entry };
}

export async function correctLiveBatch(db, ops, { apply = false, now = new Date(), screen, log = console.log } = {}) {
  const summary = { applied: [], wouldApply: [], refused: [], undo: [] };
  const items = new Map();
  const gone = new Map();
  const survivors = new Set();
  const iso = now.toISOString();
  const verb = apply ? 'applied' : 'would apply';

  for (const [index, op] of ops.entries()) {
    const label = `#${index + 1} ${op.op}${op.field ? ` ${op.field}` : ''} ${op.id}`;
    const refuse = (reason) => { summary.refused.push({ n: index + 1, op: op.op, id: op.id, reason }); log(`refused ${label}: ${reason}`); };
    const done = (detail) => { (apply ? summary.applied : summary.wouldApply).push({ n: index + 1, op: op.op, id: op.id }); log(`${verb} ${label}${detail}`); };

    if (op.verified === false) { refuse('marked verified:false in the batch'); continue; }
    if (gone.has(op.id)) { refuse(`item was already ${gone.get(op.id)} earlier in this batch`); continue; }
    const loaded = await loadItem(db, items, op.id, now);
    if (!loaded.entry) { refuse(loaded.reason); continue; }
    const entry = loaded.entry;

    if (op.op === 'edit') {
      const plan = planEdit(op, entry.cur, screen);
      if (plan.refuse) { refuse(plan.refuse); continue; }
      const note = plan.field === 'headline' ? `\n  headline: ${quote(entry.cur.headline)} -> ${quote(plan.value)}` : '';
      let mirrored = false;
      if (apply) {
        const written = await writeEdit(db, entry, plan, iso);
        if (!written) { refuse('item changed during the run; nothing written for this op'); continue; }
        mirrored = written.mirrored;
        if (!summary.undo.some((u) => u.id === op.id && u.kind === 'edit')) summary.undo.push({ kind: 'edit', id: op.id });
      } else entry.cur[plan.field] = plan.value;
      done(`${note}\n  old: ${quote(plan.before)}\n  new: ${quote(plan.after)}${apply ? `\n  knowledge_doc mirrored: ${mirrored}` : ''}`);
    } else if (op.op === 'merge') {
      if (op.id === op.into) { refuse('cannot merge an item into itself'); continue; }
      if (gone.has(op.into)) { refuse(`survivor was already ${gone.get(op.into)} earlier in this batch`); continue; }
      if (survivors.has(op.id)) { refuse('item already absorbed another in this batch; merge into the final survivor instead'); continue; }
      const target = await loadItem(db, items, op.into, now);
      if (!target.entry) { refuse(`survivor: ${target.reason}`); continue; }
      const survivor = target.entry;
      if (survivor.eraId !== entry.eraId) { refuse('duplicate and survivor are in different eras'); continue; }
      let carried = unionSources(survivor.cur.sources, entry.cur.sources).length - survivor.cur.sources.length;
      let extra = '';
      if (apply) {
        const written = await writeMerge(db, entry, survivor, iso);
        if (!written) { refuse('survivor changed during the run; nothing written for this op'); continue; }
        carried = written.carried;
        summary.undo.push({ kind: 'merge', id: op.id, into: op.into, ...written });
        extra = `\n  knowledge_doc hidden: ${written.docFound}`;
      } else survivor.cur.sources = unionSources(survivor.cur.sources, entry.cur.sources);
      gone.set(op.id, 'merged');
      survivors.add(op.into);
      done(`\n  duplicate: ${quote(entry.cur.headline)}\n  survivor ${op.into}: ${quote(survivor.cur.headline)}\n  reason: ${op.reason}\n  sources carried to the survivor: ${carried}${extra}`);
    } else {
      const previous = entry.cur.expires_at;
      let extra = '';
      if (apply) {
        const written = await writeRetire(db, entry, iso);
        if (!written) { refuse('item changed during the run; nothing written for this op'); continue; }
        summary.undo.push({ kind: 'retire', id: op.id, ...written });
        extra = `\n  knowledge_doc hidden: ${written.docFound}`;
      }
      gone.set(op.id, 'retired');
      done(`\n  item: ${quote(entry.cur.headline)}\n  reason: ${op.reason}\n  expires_at: ${quote(previous)} -> ${quote(iso)}${extra}`);
    }
  }

  log(`${apply ? 'apply' : 'dry run'} summary: applied ${summary.applied.length}, would apply ${summary.wouldApply.length}, refused ${summary.refused.length}`);
  for (const entry of summary.refused) log(`  refused #${entry.n} ${entry.op} ${entry.id} - ${entry.reason}`);
  for (const u of summary.undo) log(undoLine(u));
  return summary;
}

function undoLine(u) {
  if (u.kind === 'edit') return `undo edits of ${u.id}: node scripts/news/restore-copy-snapshot.mjs --id ${u.id} --no-dry-run (restores headline, summary, detail, facts, writing_score from the latest manual_correction snapshot; knowledge_doc title/text are not restored by it)`;
  if (u.kind === 'merge') return `undo merge of ${u.id}: set current_item.merged_into = null and expires_at = ${quote(u.previousExpiresAt)} on ${u.id}; on survivor ${u.into} set sources = ${quote(u.before.sources)} and heat = ${quote(u.before.heat)}; knowledge_doc current:${u.id} expires_at back to ${quote(u.docPrevious)}, current:${u.into} sources likewise`;
  return `undo retire of ${u.id}: set expires_at = ${quote(u.previousExpiresAt)} on current_item ${u.id} and on knowledge_doc current:${u.id} (was ${quote(u.docPrevious)})`;
}

async function defaultScreen() {
  const { screenTopicOutput } = await import('@swift2/shared/redline');
  return (text) => screenTopicOutput([text]);
}

export async function main(argv = process.argv.slice(2), deps = {}) {
  const env = deps.env ?? process.env;
  if (argv.length > 0) throw new Error('correct-live-batch.mjs takes no arguments; set BATCH and APPLY_BATCH in the environment');
  const other = ['PAIRS', 'ITEM_ID', 'NEW_HEADLINE'].filter((name) => env[name]);
  if (other.length > 0) throw new Error(`batch mode cannot combine with the video or headline modes (also set: ${other.join(', ')})`);
  if (!env.BATCH) throw new Error('missing env: BATCH (a file name inside scripts/news/batches/)');
  checkBatchName(env.BATCH);
  const ops = await loadBatch(env.BATCH, deps.batchDir);
  const client = deps.client ?? serviceClient(env);
  if (!client) throw new Error('missing env: SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set');
  return correctLiveBatch(client, ops, {
    apply: env.APPLY_BATCH === 'true',
    now: deps.now,
    screen: deps.screen ?? await defaultScreen(),
    log: deps.log,
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runMain(async () => { await main(); }, { name: 'correct-live-batch' });
}
