// The owner's veto on a draft that passed peer review (docs/decisions.md 2026-12-17). A peer-review
// stamp merges the draft at once, so his reply or ❌ on the heads-up message usually comes after the
// merge. social-approval-poll.mjs then writes the same `reject` ledger row it always writes for a
// rejection (social/feedback/*.jsonl on social-ledger, which the poster lays over its checkout), and
// the poster reads it here: a peer-review item with a reject row for its PR and file is not posted.
// Only a peer-review stamp can be vetoed this way: the owner's own ✅ is his decision already.
//
// The window: the poster holds a peer-review item until PEER_REVIEW_HOLD_MINUTES after its signed
// approval.at, whatever its scheduledAt, so the poll (clock-dispatched every 14+ minutes, cron 4x an
// hour as the backup) has several runs to turn a reply into the reject row before anything posts.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { PEER_REVIEW_KIND } from './queue.mjs';

export const PEER_REVIEW_HOLD_MINUTES = 60;

/** Every `reject` row of the feedback ledger under `root`. A line that is not JSON is skipped, and a missing directory is no rows, each with a warning. */
export function readRejectRows(root, { warn = console.warn } = {}) {
  const dir = path.join(root, 'social', 'feedback');
  if (!existsSync(dir)) {
    warn('::warning::peer-veto: social/feedback is missing, so no veto can be seen this run');
    return [];
  }
  let torn = 0;
  const rows = [];
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.jsonl'))) {
    for (const line of readFileSync(path.join(dir, f), 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try {
        const row = JSON.parse(line);
        if (row?.action === 'reject') rows.push(row);
      } catch {
        torn += 1; // one torn line must not hide the others
      }
    }
  }
  if (torn > 0) warn(`::warning::peer-veto: skipped ${torn} feedback line(s) that are not JSON; a veto on one of them is not seen`);
  return rows;
}

/** True when this item carries a peer-review stamp (valid or not): the only kind a veto after the merge applies to. */
export const isPeerReviewStamp = (item) => item?.approval?.v === 4 && item.approval.kind === PEER_REVIEW_KIND;

/** `{ ok: false, reason }` when the owner vetoed this peer-review item (`file` = its social/queue basename), else null. */
export function vetoStatus(item, file, rows) {
  const a = item?.approval;
  if (!isPeerReviewStamp(item) || !Number.isInteger(a.pr)) return null;
  const relPath = `social/queue/${file}`;
  const row = rows.find((r) => r?.pr === a.pr && (r.file === relPath || r.file === '*'));
  return row ? { ok: false, reason: `vetoed by the owner in Discord after it passed peer review (${String(row.reason ?? 'none given').slice(0, 120)})` } : null;
}

/** True while a peer-review item is inside its veto window: less than PEER_REVIEW_HOLD_MINUTES after the signed approval.at. */
export function peerReviewHeld(item, now) {
  if (!isPeerReviewStamp(item)) return false;
  const at = Date.parse(item.approval.at);
  return !Number.isFinite(at) || now.getTime() < at + PEER_REVIEW_HOLD_MINUTES * 60_000;
}
