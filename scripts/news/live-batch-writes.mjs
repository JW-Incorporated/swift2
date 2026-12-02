// The database writes behind scripts/news/correct-live-batch.mjs. Every current_item update is guarded
// on the updated_at the run last saw and on retracted_at staying null, so a row that changed under the
// run is refused, never overwritten. The knowledge_doc mirror (id `current:<item id>`) is best effort:
// a missing doc is reported, not an error.

import { markDuplicateMerged, unionSources } from '../../apps/worker/src/extract/write-knowledge.ts';
import { CORRECTION_SNAPSHOT_REASON } from './correct-current-item.mjs';

function guarded(query, entry) {
  const seen = entry.cur.updated_at;
  const matched = query.eq('id', entry.id).is('retracted_at', null).is('merged_into', null);
  return seen == null ? matched.is('updated_at', null) : matched.eq('updated_at', seen);
}

async function updateItem(db, entry, payload) {
  const { data, error } = await guarded(db.from('current_item').update(payload), entry).select('id');
  if (error) throw new Error(`update current_item ${entry.id}: ${error.message}`);
  if (!data || data.length === 0) return false;
  Object.assign(entry.cur, payload);
  return true;
}

async function mirrorDoc(db, id, payload) {
  const { data, error } = await db.from('knowledge_doc').update(payload).eq('id', `current:${id}`).select('id');
  if (error) throw new Error(`knowledge_doc mirror for current:${id} failed: ${error.message}`);
  return (data ?? []).length > 0;
}

async function hideDoc(db, id, iso) {
  const { data, error } = await db.from('knowledge_doc').select('id,expires_at').eq('id', `current:${id}`).maybeSingle();
  if (error) throw new Error(`load knowledge_doc current:${id}: ${error.message}`);
  if (!data) return { docFound: false, docPrevious: null };
  await mirrorDoc(db, id, { expires_at: iso, updated_at: iso });
  return { docFound: true, docPrevious: data.expires_at ?? null };
}

async function snapshotOnce(db, entry) {
  if (entry.snapshotted) return;
  const { error } = await db.from('current_item_copy_snapshot').insert({
    current_item_id: entry.id,
    headline: entry.orig.headline,
    summary: entry.orig.summary,
    detail: entry.orig.detail,
    facts: entry.orig.facts,
    writing_score: entry.orig.writing_score,
    reason: CORRECTION_SNAPSHOT_REASON,
  });
  if (error) throw new Error(`snapshot failed, nothing written for ${entry.id}: ${error.message}`);
  entry.snapshotted = true;
}

export async function writeEdit(db, entry, plan, iso) {
  await snapshotOnce(db, entry);
  if (!(await updateItem(db, entry, { [plan.field]: plan.value, updated_at: iso }))) return null;
  const doc = plan.field === 'headline' ? { title: plan.value }
    : plan.field === 'facts' ? null
      : { text: `${entry.cur.summary} ${entry.cur.detail}`.trim() };
  const mirrored = doc ? await mirrorDoc(db, entry.id, { ...doc, updated_at: iso }) : false;
  return { mirrored };
}

export async function writeMerge(db, dup, survivor, iso) {
  const kept = survivor.cur.sources ?? [];
  const sources = unionSources(kept, dup.cur.sources ?? []);
  const before = { sources: kept, heat: survivor.cur.heat };
  let docSources = false;
  if (sources.length > kept.length) {
    if (!(await updateItem(db, survivor, { sources, heat: sources.length, updated_at: iso }))) return null;
    docSources = await mirrorDoc(db, survivor.id, { sources, updated_at: iso });
  }
  await markDuplicateMerged(db, dup.id, survivor.id);
  const doc = await hideDoc(db, dup.id, iso);
  return { before, carried: sources.length - kept.length, docSources, previousExpiresAt: dup.cur.expires_at, ...doc };
}

export async function writeRetire(db, entry, iso) {
  const previousExpiresAt = entry.cur.expires_at;
  if (!(await updateItem(db, entry, { expires_at: iso, updated_at: iso }))) return null;
  return { previousExpiresAt, ...(await hideDoc(db, entry.id, iso)) };
}
