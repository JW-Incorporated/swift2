// The captions of the last weeks, so that a new one does not sound like them.
import { fromBranch } from '../formats/history.mjs';

const DAY_MS = 86_400_000;
const RECENT_DAYS = 60;
const DRAFT_DAYS = 14;

/** Newest first: what went out, what waits in the queue, and the open or closed drafts of the planners (`branches`). */
export function recentCaptions({ items, branches, readDraft = () => null, now }) {
  const since = (days) => now - days * DAY_MS;
  const when = (data) => Date.parse(data.postedAt ?? data.scheduledAt);
  const kept = Object.values(items).flat().map(({ data }) => data).filter((data) => typeof data.body === 'string' && data.mediaKind !== 'story' && when(data) >= since(RECENT_DAYS));
  const known = new Set(kept.map((data) => data.reelId ?? data.pieceId));
  const drafts = branches.filter(({ date }) => Date.parse(date) >= since(DRAFT_DAYS)).flatMap((pr) => {
    const named = fromBranch(pr);
    if (!named || named.kind === 'story' || known.has(named.id)) return [];
    return readDraft({ number: pr.number, id: named.id }) ?? [];
  });
  return [...new Set([...drafts, ...kept].sort((a, b) => when(b) - when(a)).map(({ body }) => body))];
}
