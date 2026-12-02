#!/usr/bin/env node
// Reviewed BATCH of editorial corrections to published live news items (docs/decisions.md 2026-12-02).
// Extends the one-headline workflow correct-current-item.yml: same live-item definition, same
// manual_correction snapshot, same knowledge_doc mirror. Ops (scripts/news/batches/<BATCH>): edit
// headline/summary/detail (old must occur exactly once) or one fact's claim, merge a duplicate into a
// survivor (the worker's markDuplicateMerged + unionSources + bestSourceTier), retire (expires_at = now).
// An edit that would drop an item under the read-time publish gate is refused for the whole item.
// Dry run by default; a refused op never stops the others; a database error mid-op marks that op
// failed, the rest still run, and the exit is non-zero. Apply prints an UNDO line before the first
// write of each op. Inputs arrive through env only:
//
//   BATCH=<file name> [APPLY_BATCH=true] npx --no-install tsx scripts/news/correct-live-batch.mjs

import { pathToFileURL } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { serviceClient } from '../lib/supabase.mjs';
import { planEdit } from './live-batch-edit.mjs';
import { checkBatchName, loadBatch } from './live-batch-file.mjs';
import { gateVerdict } from './live-batch-gate.mjs';
import { editVerdicts, loadItem } from './live-batch-load.mjs';
import { mergedSurvivorColumns, readDoc, writeEdit, writeMerge, writeRetire } from './live-batch-writes.mjs';

const quote = (value) => JSON.stringify(value);

export async function correctLiveBatch(db, ops, { apply = false, now = new Date(), screen, log = console.log, gate = gateVerdict } = {}) {
  const summary = { applied: [], wouldApply: [], refused: [], failed: [] };
  const items = new Map();
  const gone = new Map();
  const survivors = new Set();
  const undone = new Set();
  const iso = now.toISOString();
  const verb = apply ? 'applied' : 'would apply';
  const verdicts = await editVerdicts(db, ops, items, now, screen, log, gate);

  for (const [index, op] of ops.entries()) {
    const label = `#${index + 1} ${op.op}${op.field ? ` ${op.field}` : ''} ${op.id}`;
    const steps = [];
    const refuse = (reason) => { summary.refused.push({ n: index + 1, op: op.op, id: op.id, reason }); log(`refused ${label}: ${reason}`); };
    const done = (detail) => { (apply ? summary.applied : summary.wouldApply).push({ n: index + 1, op: op.op, id: op.id }); log(`${verb} ${label}${detail}`); };

    try {
      if (op.verified === false) { refuse('marked verified:false in the batch'); continue; }
      if (gone.has(op.id)) { refuse(`item was already ${gone.get(op.id)} earlier in this batch`); continue; }
      const loaded = await loadItem(db, items, op.id, now);
      if (!loaded.entry) { refuse(loaded.reason); continue; }
      const entry = loaded.entry;

      if (op.op === 'edit') {
        const verdict = verdicts.get(op.id);
        if (verdict?.refuse) { refuse(`gate ${verdict.gate}: ${verdict.refuse}`); continue; }
        const plan = planEdit(op, entry.cur, screen);
        if (plan.refuse) { refuse(plan.refuse); continue; }
        const note = plan.field === 'headline' ? `\n  headline: ${quote(entry.cur.headline)} -> ${quote(plan.value)}` : '';
        let mirrored = false;
        if (apply) {
          if (!undone.has(op.id)) {
            undone.add(op.id);
            log(`UNDO edit ${op.id}: the current_item_copy_snapshot row (reason manual_correction, inserted before the first write) holds the old text; run node scripts/news/restore-copy-snapshot.mjs --id ${op.id} --no-dry-run (it does not restore knowledge_doc title/text; re-run an edit to re-mirror)`);
          }
          const written = await writeEdit(db, entry, plan, iso, steps);
          if (!written) { refuse('item changed during the run; nothing written for this op'); continue; }
          mirrored = written.mirrored;
        } else entry.cur[plan.field] = plan.value;
        done(`${note}\n  old: ${quote(plan.before)}\n  new: ${quote(plan.after)}\n  gate: ${verdict?.gate ?? 'ok'}${apply ? `\n  knowledge_doc mirrored: ${mirrored}` : ''}`);
      } else if (op.op === 'merge') {
        if (op.id === op.into) { refuse('cannot merge an item into itself'); continue; }
        if (gone.has(op.into)) { refuse(`survivor was already ${gone.get(op.into)} earlier in this batch`); continue; }
        if (survivors.has(op.id)) { refuse('item already absorbed another in this batch; merge into the final survivor instead'); continue; }
        const target = await loadItem(db, items, op.into, now);
        if (!target.entry) { refuse(`survivor: ${target.reason}`); continue; }
        const survivor = target.entry;
        if (survivor.eraId !== entry.eraId) { refuse('duplicate and survivor are in different eras'); continue; }
        const columns = mergedSurvivorColumns(survivor, entry, iso);
        const after = gate({ ...survivor.cur, sources: columns.sources });
        if (gate(survivor.cur) === 'ok' && after !== 'ok') { refuse(`survivor would fail the publish gate (${after}) with the merged sources`); continue; }
        const carried = columns.sources.length - survivor.cur.sources.length;
        let extra = '';
        if (apply) {
          const dupDoc = await readDoc(db, op.id);
          const survivorDoc = await readDoc(db, op.into);
          log(`UNDO merge ${op.id} into ${op.into}: on ${op.id} set merged_into = null, expires_at = ${quote(entry.cur.expires_at)}; on ${op.into} set updated_at = ${quote(survivor.cur.updated_at)}, sources = ${quote(survivor.cur.sources)}, heat = ${quote(survivor.cur.heat)}, source_tier = ${quote(survivor.cur.source_tier)}, last_checked_on = ${quote(survivor.cur.last_checked_on)}; knowledge_doc current:${op.id} expires_at = ${quote(dupDoc.expires_at)} (found ${dupDoc.found}), current:${op.into} sources = ${quote(survivorDoc.sources)} (found ${survivorDoc.found})`);
          const written = await writeMerge(db, entry, survivor, iso, now, steps);
          if (!written) { refuse('duplicate or survivor changed (or the duplicate is no longer live); nothing merged'); continue; }
          extra = `\n  knowledge_doc hidden: ${written.docHidden}`;
        } else survivor.cur.sources = columns.sources;
        gone.set(op.id, 'merged');
        survivors.add(op.into);
        done(`\n  duplicate: ${quote(entry.cur.headline)}\n  survivor ${op.into}: ${quote(survivor.cur.headline)}\n  reason: ${op.reason}\n  sources carried to the survivor: ${carried}; source_tier ${quote(survivor.cur.source_tier)} -> ${quote(columns.source_tier)}${extra}`);
      } else {
        const previous = entry.cur.expires_at;
        let extra = '';
        if (apply) {
          const doc = await readDoc(db, op.id);
          log(`UNDO retire ${op.id}: set expires_at = ${quote(previous)} on current_item ${op.id} and on knowledge_doc current:${op.id} (doc was ${quote(doc.expires_at)}, found ${doc.found}); manual, since --clear-retired only clears hold reasons`);
          const written = await writeRetire(db, entry, iso, steps);
          if (!written) { refuse('item changed during the run; nothing written for this op'); continue; }
          extra = `\n  knowledge_doc hidden: ${written.docHidden}`;
        }
        gone.set(op.id, 'retired');
        done(`\n  item: ${quote(entry.cur.headline)}\n  reason: ${op.reason}\n  expires_at: ${quote(previous)} -> ${quote(iso)}${extra}`);
      }
    } catch (error) {
      summary.failed.push({ n: index + 1, op: op.op, id: op.id, reason: error.message, completed: steps });
      log(`failed ${label}: ${error.message}; steps completed before the error: ${steps.length ? steps.join(', ') : 'none'}; use the UNDO line above`);
    }
  }

  log(`${apply ? 'apply' : 'dry run'} summary: applied ${summary.applied.length}, would apply ${summary.wouldApply.length}, refused ${summary.refused.length}, failed ${summary.failed.length}`);
  for (const entry of summary.refused) log(`  refused #${entry.n} ${entry.op} ${entry.id} - ${entry.reason}`);
  for (const entry of summary.failed) log(`  failed #${entry.n} ${entry.op} ${entry.id} - ${entry.reason}`);
  return summary;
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
  const summary = await correctLiveBatch(client, ops, {
    apply: env.APPLY_BATCH === 'true',
    now: deps.now,
    screen: deps.screen ?? await defaultScreen(),
    log: deps.log,
    gate: deps.gate,
  });
  if (summary.failed.length > 0) throw new Error(`${summary.failed.length} op(s) failed with a database error; see the UNDO and failed lines above`);
  return summary;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  runMain(async () => { await main(); }, { name: 'correct-live-batch' });
}
