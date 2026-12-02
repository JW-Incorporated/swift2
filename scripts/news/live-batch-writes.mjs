// The database writes behind scripts/news/correct-live-batch.mjs. Every current_item update is guarded
// on the updated_at the run last saw and on retracted_at and merged_into staying null, so a row that
// changed under the run is refused, never overwritten. Each write function pushes the name of every
// step it completes onto `steps`, so a throw mid-op can report exactly what was already written. The
// knowledge_doc mirror (id `current:<item id>`) is best effort: a missing doc is reported, not an error.

import { bestSourceTier, markDuplicateMerged, unionSources } from '../../apps/worker/src/extract/write-knowledge.ts';
import { feedItems } from './live-batch-load.mjs';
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

export async function readDoc(db, id) {
  const { data, error } = await db.from('knowledge_doc').select('id,expires_at,sources').eq('id', `current:${id}`).maybeSingle();
  if (error) throw new Error(`load knowledge_doc current:${id}: ${error.message}`);
  return data ? { found: true, expires_at: data.expires_at ?? null, sources: data.sources ?? null } : { found: false, expires_at: null, sources: null };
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

export async function writeEdit(db, entry, plan, iso, steps) {
  if (!entry.snapshotted) { await snapshotOnce(db, entry); steps.push('snapshot'); }
  if (!(await updateItem(db, entry, { [plan.field]: plan.value, updated_at: iso }))) return null;
  steps.push(`current_item.${plan.field}`);
  const doc = plan.field === 'headline' ? { title: plan.value }
    : plan.field === 'facts' ? null
      : { text: `${entry.cur.summary} ${entry.cur.detail}`.trim() };
  const mirrored = doc ? await mirrorDoc(db, entry.id, { ...doc, updated_at: iso }) : false;
  if (doc) steps.push('knowledge_doc mirror');
  return { mirrored };
}

export function mergedSurvivorColumns(survivor, dup, iso) {
  const sources = unionSources(survivor.cur.sources ?? [], dup.cur.sources ?? []);
  return { sources, heat: sources.length, source_tier: bestSourceTier(sources.map((source) => source.tier)), last_checked_on: iso.slice(0, 10), updated_at: iso };
}

export async function writeMerge(db, dup, survivor, iso, now, steps) {
  const { data: fresh, error } = await feedItems(db, dup.eraId, now, 'id,updated_at').eq('id', dup.id).maybeSingle();
  if (error) throw new Error(`re-read duplicate ${dup.id}: ${error.message}`);
  if (!fresh || (fresh.updated_at ?? null) !== (dup.cur.updated_at ?? null)) return null;
  const columns = mergedSurvivorColumns(survivor, dup, iso);
  const carried = columns.sources.length - (survivor.cur.sources ?? []).length;
  if (!(await updateItem(db, survivor, columns))) return null;
  steps.push('survivor sources, heat, source_tier, last_checked_on');
  if (await mirrorDoc(db, survivor.id, { sources: columns.sources, updated_at: iso })) steps.push('survivor knowledge_doc sources');
  await markDuplicateMerged(db, dup.id, survivor.id);
  steps.push('duplicate merged_into and expires_at');
  const docHidden = await mirrorDoc(db, dup.id, { expires_at: iso, updated_at: iso });
  if (docHidden) steps.push('duplicate knowledge_doc expires_at');
  return { carried, docHidden };
}

export async function writeRetire(db, entry, iso, steps) {
  if (!(await updateItem(db, entry, { expires_at: iso, updated_at: iso }))) return null;
  steps.push('current_item.expires_at');
  const docHidden = await mirrorDoc(db, entry.id, { expires_at: iso, updated_at: iso });
  if (docHidden) steps.push('knowledge_doc expires_at');
  return { docHidden };
}
