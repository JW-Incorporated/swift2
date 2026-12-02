// Loading and pre-checking for scripts/news/correct-live-batch.mjs: the live-item load and the
// per-item publish-gate verdict for a batch's edits.

/**
 * Items the site serves: packages/core getCurrentItems' filters (era, redline ok, not retracted, promoted
 * or merged, unexpired). Not embed-attach's `liveItems`, whose extra 90-day observed_on window (an embed
 * pass bound) would hide the July wedding items, which the feed still serves.
 */
export function feedItems(db, eraId, now, columns) {
  return db
    .from('current_item')
    .select(columns)
    .eq('era_id', eraId)
    .eq('redline_ok', true)
    .is('retracted_at', null)
    .is('promoted_to', null)
    .is('merged_into', null)
    .gt('expires_at', now.toISOString());
}

import { planEdit } from './live-batch-edit.mjs';

const COLUMNS = 'id,era_id,headline,summary,detail,facts,writing_score,sources,heat,expires_at,updated_at,image_url,redline_ok,source_tier,last_checked_on';
export const NOT_LIVE = 'not a published live item (redline, retracted, promoted, merged or expired)';

export async function loadItem(db, items, id, now) {
  if (items.has(id)) return { entry: items.get(id) };
  const { data: head, error: headError } = await db.from('current_item').select('id,era_id').eq('id', id).maybeSingle();
  if (headError) throw new Error(`load current_item ${id}: ${headError.message}`);
  if (!head) return { reason: 'no such current_item' };
  const { data: row, error } = await feedItems(db, head.era_id, now, COLUMNS).eq('id', id).maybeSingle();
  if (error) throw new Error(`load live item ${id}: ${error.message}`);
  if (!row) return { reason: NOT_LIVE };
  const copy = { headline: row.headline, summary: row.summary, detail: row.detail, facts: row.facts ?? null, writing_score: row.writing_score ?? null };
  const cur = { ...copy, sources: row.sources ?? [], heat: row.heat, expires_at: row.expires_at, updated_at: row.updated_at, image_url: row.image_url ?? null, redline_ok: row.redline_ok, source_tier: row.source_tier, last_checked_on: row.last_checked_on };
  const entry = { id, eraId: head.era_id, orig: copy, snapshotted: false, cur };
  items.set(id, entry);
  return { entry };
}

/**
 * For every item the batch edits: applies ALL of its edits in order to a scratch copy and runs the real
 * publish gate before and after. An item that fails today, or would fail after, gets a `refuse` reason
 * that applies to every edit op on it. Returns Map(id -> { gate, refuse }).
 */
export async function editVerdicts(db, ops, items, now, screen, log, gate) {
  const verdicts = new Map();
  const edited = [...new Set(ops.filter((op) => op.op === 'edit' && op.verified !== false).map((op) => op.id))];
  for (const id of edited) {
    const { entry } = await loadItem(db, items, id, now);
    if (!entry) continue;
    const before = gate(entry.cur);
    if (before !== 'ok') {
      verdicts.set(id, { gate: before, refuse: `item already fails the publish gate today (${before}), so it is not on the feed; every edit to it refused` });
      log(`gate ${id}: before ${before}`);
      continue;
    }
    const scratch = { ...entry.cur };
    for (const op of ops.filter((candidate) => candidate.op === 'edit' && candidate.id === id && candidate.verified !== false)) {
      const plan = planEdit(op, scratch, screen);
      if (!plan.refuse) scratch[plan.field] = plan.value;
    }
    const after = gate(scratch);
    verdicts.set(id, { gate: after, refuse: after === 'ok' ? null : `would fail the publish gate (${after}) and drop the item off the site; every edit to it refused` });
    log(`gate ${id}: before ok, after ${after}`);
  }
  return verdicts;
}
