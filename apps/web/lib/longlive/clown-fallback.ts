/**
 * Clownbot — the zero-model fallback card composer.
 *
 * PLAN.md (Clownbot rebuild, Step 5): this is what serves the surface when
 * the daily compose cap is exhausted, when there is no API key, or when the
 * model is down. It is not a degraded apology — per the Mood Chat re-spec's
 * standard for the equivalent surface, "the fallback is the primary design,
 * not an apology." The output is a deliberate, in-character response built
 * from FIXED framing lines wrapped around the retrieved items' own authored
 * text. It never calls a model, never invents a claim, and never asserts an
 * unresolved theory as settled fact — that last guarantee is enforced here,
 * by the status-keyed prefix below, not left to trust in the source text.
 *
 * Pure and deterministic: same items in, same `FallbackAnswer` out. No
 * `Date.now()`, no randomness, no network.
 */
import type { ClownItemSource, ClownItemStatus, ClownRetrievedItem } from '@swift2/shared';
import type { ClownDoc } from './clown-index';

// One retrieval hit, ready to compose: headline/detail in our own words, a
// `status` that says exactly how resolved the claim is (mirrors `LoreStatus`
// and the vault theory corpus's `outcome`), an ISO `date`, and named sources
// (at least one in real data — the composer degrades gracefully to zero).
// The wire shape is defined once in `@swift2/shared`'s api/clown.ts; these are
// the web-side names for it.
export type ItemStatus = ClownItemStatus;
export type ItemSource = ClownItemSource;
export type RetrievedItem = ClownRetrievedItem;

export interface FallbackAnswer {
  /** The composed, in-character text. Fixed framing lines + items' own text. */
  text: string;
  /** The items the text was built from, unmodified — render these as the
   * source cards beneath the answer. */
  items: RetrievedItem[];
}

/**
 * Which of the two paths landed on this composer — they are NOT the same
 * situation and must not share an intro line:
 *
 * - `'degraded'` — the daily compose cap is exhausted, there is no API key,
 *   the model is down, or the kill switch is on. The model was supposed to
 *   run and didn't. "No model on deck" is true here.
 * - `'chip'` — a reader tapped an item in one of the two prefill columns.
 *   The model was never going to be called; that is the design, and it is
 *   what keeps both columns free. Using the degraded line here would
 *   apologise for an outage that is not happening, on what will be the most
 *   common interaction on the page.
 *
 * No default — every call site must say which path it is on.
 */
export type FallbackReason = 'chip' | 'degraded';

/** `reason: 'degraded'` intro. Shown before the item list when the model was
 * supposed to run and couldn't. Sets the frame plainly rather than apologizing. */
export const FALLBACK_INTRO_DEGRADED =
  "No model on deck right now, so you get the raw board: here's exactly what the vault holds on that, dated and sourced, none of my usual spin.";

/** `reason: 'chip'` intro. Shown before the item list when a column tap
 * intentionally skipped the model — no hint of failure, the bot is choosing
 * to pull the file rather than compensating for anything broken. */
export const FALLBACK_INTRO_CHIP =
  "Pulling the file on that one — dated and sourced, straight from the vault, no argument built on top.";

/** Shown after the item list. The self-aware close — matches the bot's
 * established stance (clownbot-persona.ts's degraded copy) that a composer
 * without the model is not a composer that overclaims to make up for it. */
export const FALLBACK_OUTRO =
  "Take it as receipts, not as a verdict — I didn't build you a case, I just handed you the file.";

/** The whole answer when retrieval came back empty. Not a refusal, and not
 * silence — the surface never returns nothing (same non-negotiable as Mood). */
export const FALLBACK_EMPTY =
  "The vault's got nothing filed under that one. Not a refusal — just an empty shelf. Try a different clue and I'll go dig again.";

/**
 * The hedge is keyed on `status`, not on trusting the item's own prose to
 * hedge itself — that is what makes "never assert an unresolved theory as
 * fact" a guarantee of this function rather than a hope about upstream data.
 */
const STATUS_PREFIX: Record<ItemStatus, string> = {
  confirmed: 'Confirmed',
  debunked: 'Debunked',
  reported: 'Reported, not confirmed',
  rumor: 'Rumor only, not confirmed',
};

/**
 * The same hedge for a line of the model's prompt, where a Vault moment is
 * otherwise only an id, a date and a headline: ", rumor only, not confirmed"
 * for a moment the vault marks below the confirmed tier, nothing for a fact.
 * A rumor note always says how it turned out (its headline is `docHeadline`).
 * Lore and theories already reach the model with their own hedged prose.
 */
export function momentStatusNote(id: string, status: ItemStatus): string {
  const says = id.startsWith('rumor:') || (id.startsWith('moment:') && status !== 'confirmed');
  return says ? `, ${STATUS_PREFIX[status].toLowerCase()}` : '';
}

/**
 * The headline to print beside a doc's status. A rumor note's `title` is its
 * story's, so on its own "Debunked: <title>" would call the story debunked.
 */
export function docHeadline(doc: Pick<ClownDoc, 'kind' | 'title'>): string {
  return doc.kind === 'rumor' ? `A rumor about “${doc.title}”` : doc.title;
}

function formatSources(sources: ItemSource[]): string {
  return sources.map((s) => s.name).join(', ');
}

/** Exported so `clown-safety.ts` can recognise a stored fallback answer's
 * item lines on re-screen (`isFallbackAnswerText`) using the exact same
 * formatting this composer uses — never a re-implementation that could
 * silently drift from what real fallback text actually looks like. */
export function formatItem(item: RetrievedItem): string {
  const prefix = item.live && item.status === 'reported' ? liveReportedPrefix(item.sources) : STATUS_PREFIX[item.status];
  const attribution = item.sources.length > 0 ? `${formatSources(item.sources)}, ${item.date}` : item.date;
  return `${prefix}: ${item.headline}. ${item.detail} (${attribution})`;
}

/** A live item's `reported` only means an outlet published it (often on the record), so it
 * names who reported it rather than casting doubt. `rumor` keeps its hedge. */
function liveReportedPrefix(sources: ItemSource[]): string {
  return sources.length > 0 ? `Reported by ${formatSources(sources)}` : 'Reported';
}

/** `ClownDoc` -> `RetrievedItem`. `status` maps straight across — it is the
 * honesty label the source corpus already assigned; it is never re-derived
 * from `open` or anything else here. Single source of truth for both the
 * route (building the retrieval set the composer runs on) and
 * `clown-safety.ts` (recognising self-authored fallback lines on re-screen)
 * — moved here from `route.ts` so neither has to duplicate the mapping. */
export function docToRetrievedItem(doc: ClownDoc): RetrievedItem {
  return {
    id: doc.id,
    headline: docHeadline(doc),
    detail: doc.text,
    status: doc.status,
    date: doc.date ?? doc.recencyDate ?? 'undated',
    sources: doc.sources,
  };
}

/**
 * Compose a fallback answer from retrieved items. Zero model calls.
 *
 * `reason` is required, not defaulted — see `FallbackReason` above for why a
 * default would let a future caller silently get the wrong framing.
 *
 * `totalAvailable` (Codex review MAJOR 10) is optional and ONLY meaningful
 * when the caller has already truncated `items` from a larger pool (the
 * agent loop's degraded path can accumulate hundreds of rows across an
 * investigation) — when it's greater than `items.length`, an honest note is
 * appended naming how many more were found but left out. Omitted or equal
 * to `items.length`, nothing is appended — every existing caller composing
 * its full item list untruncated is unaffected.
 *
 * Same items + reason + totalAvailable in, same `FallbackAnswer` out — no
 * hidden state, no clock.
 */
export function composeFallback(
  items: RetrievedItem[],
  reason: FallbackReason,
  totalAvailable?: number,
): FallbackAnswer {
  if (items.length === 0) {
    return { text: FALLBACK_EMPTY, items: [] };
  }
  const intro = reason === 'degraded' ? FALLBACK_INTRO_DEGRADED : FALLBACK_INTRO_CHIP;
  const lines = items.map(formatItem);
  const remaining = totalAvailable !== undefined ? totalAvailable - items.length : 0;
  const moreNote = remaining > 0 ? [`(+ ${remaining} more the investigation turned up, trimmed here for length)`] : [];
  const text = [intro, '', ...lines, ...moreNote, '', FALLBACK_OUTRO].join('\n');
  return { text, items };
}
