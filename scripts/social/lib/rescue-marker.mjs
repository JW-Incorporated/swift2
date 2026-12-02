// The machine marker the same-day rescue (scripts/social/rescue-refused-draft.mjs) leaves in its
// close comment, and everything that reads it back: the once-per-UTC-day budget and the
// `refusedToday` input prepare-draft-inputs.mjs hands Tree. The marker keeps the `retired:` prefix
// retire-stale-drafts.mjs writes, so existing tooling reads it as housekeeping, not a rejection.
// A comment only counts when a Tree dispatcher identity wrote it; its text is untrusted data.
import { TREE_DISPATCHERS } from '../tree-approve-gate.mjs';
import { RETIRED_PREFIX } from '../retire-stale-drafts.mjs';
export const RESCUE_WORKFLOW = 'routine-tree-daily-draft.yml';
/** The daily draft's branch shape only: event drafts (`tree/draft/<date>-event-<n>`) are never rescued or counted. */
export const isDailyDraftRef = (ref) => /^tree\/draft\/\d{4}-\d{2}-\d{2}$/.test(ref ?? '');
export const REFUSED_TEXT_CAP = 600;
const MARKER_RE = /^retired: judge refused after one rewrite \(rescue (\d{4}-\d{2}-\d{2})\)\s*$/;

export const rescueMarker = (day) => `${RETIRED_PREFIX} judge refused after one rewrite (rescue ${day})`;

/** Untrusted text made safe for a public comment and the model's inputs: no markup, links or @-mentions, capped. */
export function sanitize(text, cap) {
  return String(text ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[@`*_~#>[\]\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, cap);
}

/** The rescue day named by a trusted rescue comment, or null. */
export function rescueDayOf(comment) {
  if (!TREE_DISPATCHERS.includes(comment?.author?.login)) return null;
  const m = MARKER_RE.exec(String(comment.body ?? '').split('\n')[0]);
  return m ? m[1] : null;
}

/** Closed (unmerged) daily tree/draft PRs whose trusted close comment carries the rescue marker for `day`. */
export function rescuedOn(closedPrs, day) {
  return (closedPrs ?? []).filter((pr) => isDailyDraftRef(pr.headRefName) && (pr.comments ?? []).some((c) => rescueDayOf(c) === day));
}

/** `refusedToday` input: per rescued PR, the beat lines and judge reasons read back from its close comment, capped. */
export function refusedToday(closedPrs, nowMs) {
  const day = new Date(nowMs).toISOString().slice(0, 10);
  return rescuedOn(closedPrs, day).map((pr) => {
    const comment = pr.comments.find((c) => rescueDayOf(c) === day);
    const lines = String(comment.body).split('\n').slice(1).filter((l) => l.startsWith('- '));
    const refused = [];
    let left = REFUSED_TEXT_CAP;
    for (const line of lines) {
      if (left <= 0) break;
      const text = sanitize(line.slice(2), left);
      if (text) refused.push(text);
      left -= text.length;
    }
    return { pr: pr.number, closedAt: pr.closedAt, refused };
  });
}
