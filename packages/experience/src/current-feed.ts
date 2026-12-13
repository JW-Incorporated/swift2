import type { CurrentItem, CurrentItemStatus, LiveTheory } from '@swift2/shared';
import { outletLabel, passesCurrentItemQualityGate } from '@swift2/shared';
import { resolveAnchor } from './anchor-date';
import { formatRelativeTime } from './format';
import type { EraFeedEntry } from './era-feed';
import type { ContentItem, VideoNote } from './types';

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/** A live item that carries a playable video embed: the one predicate the
 * card, detail, Videos chip and this-week pinning all agree on. */
export function isPlayableVideoItem(item: CurrentItem): boolean {
  const embed = item.embed;
  return (
    item.mediaKind === 'video' &&
    embed != null &&
    embed.provider === 'youtube' &&
    YOUTUBE_ID.test(embed.videoId)
  );
}

/**
 * Builds the fifth `EraFeedEntry` kind ('current') from the current era's
 * live `current_item` rows — see era-feed.ts's header doc for the union.
 * `observedOn` is always a real, authored date, so every current-item entry
 * anchors `via: 'exact'`, never era-scattered (PLAN.md Stage 5: "Sort by
 * observed_on"). Rows with `promoted_to` set never reach here — the
 * knowledge client's query already excludes them (packages/core/src/
 * knowledge/client.ts).
 *
 * Content fix 7 read-time safety net: `items` is passed through
 * `collapseMergedDuplicates` first so a row that somehow still carries
 * `mergedInto` (the write-time gate's own normal path never inserts one, but
 * this is defense in depth — a pre-gate row backfilled by the live-cleanup
 * script, a future writer that forgets the filter, a stale cache) can never
 * render twice, or at all, in the feed even if it slipped past every read
 * query's own `.is('merged_into', null)` filter.
 */
export function currentFeedEntries<V extends VideoNote>(
  items: readonly CurrentItem[],
  eraStart: string,
  eraEnd: string,
): EraFeedEntry<V>[] {
  // Content fix 7 read-time collapse (dedupe) + content fix 3/6 hard
  // publish gate (defense-in-depth filter: the write path and packages/
  // core's getCurrentItems/getRecentItems already hold/exclude a failing
  // row — see current-item-quality.ts's header) so this feed-building step
  // can never surface a merged duplicate or a gate-failing row, even if a
  // caller ever passes in unfiltered rows directly.
  return collapseMergedDuplicates(items)
    .filter((item) => passesCurrentItemQualityGate(item))
    .map((item) => ({
      kind: 'current' as const,
      item,
      anchor: resolveAnchor({ exactDate: item.observedOn, eraStart, eraEnd, id: item.id }),
    }));
}

/**
 * Content fix 7 read-time collapse: drops any item whose `mergedInto` is
 * set (it was folded into another item — never shown on its own), and, as a
 * second belt-and-braces check, dedupes by `mergedInto` TARGET too — if two
 * rows somehow both point at the same original (or an original and a stale
 * un-collapsed duplicate both ended up in the same `items` array), only the
 * first (by array order, which callers feed in `observed_on desc`) survives.
 * A duplicate can never render twice even if the write-time gate's own
 * dedupe step was bypassed or ran against stale data.
 */
export function collapseMergedDuplicates(items: readonly CurrentItem[]): CurrentItem[] {
  const seenOriginals = new Set<string>();
  const result: CurrentItem[] = [];
  for (const item of items) {
    if (item.mergedInto) continue; // hidden — folded into another item
    if (seenOriginals.has(item.id)) continue;
    seenOriginals.add(item.id);
    result.push(item);
  }
  return result;
}

/** First reported source's outlet name, for the "Live · reported by X" chip
 * (PLAN.md Stage 5 — outlet from `sources` jsonb, first entry's `name`). */
export function outletFor(item: CurrentItem): string | undefined {
  const first = item.sources[0];
  return first ? outletLabel(first) : undefined;
}

/**
 * Whether `item` is a currently-live, still-open countdown — the plain
 * computed predicate t_09dc269f's approved design specifies instead of a
 * separately stored "is pinned" flag: `countdownTargetAt` set, in the
 * future (within `graceMs` grace past the deadline, so the banner doesn't
 * flicker off the instant the clock ticks past zero and before the
 * resolution sweep catches up), and `countdownResolvedAt` still unset.
 */
const DEFAULT_COUNTDOWN_GRACE_MS = 15 * 60 * 1000; // 15 minutes

export function isLiveCountdown(
  item: CurrentItem,
  nowMs: number,
  graceMs: number = DEFAULT_COUNTDOWN_GRACE_MS,
): boolean {
  if (!item.countdownTargetAt || item.countdownResolvedAt) return false;
  const targetMs = Date.parse(item.countdownTargetAt);
  if (Number.isNaN(targetMs)) return false;
  return targetMs > nowMs - graceMs;
}

/**
 * The single banner-slot winner among every live countdown in `items`, or
 * undefined when none qualify. Same tie-break philosophy as
 * `era-feed.ts`'s `entryTiebreakId` (t_09dc269f's approved design §4):
 * soonest `countdownTargetAt` wins (most time-sensitive first), ties broken
 * by the stable `id` so the pick is deterministic across renders/refetches.
 * Never returns more than one item — the banner slot is never stacked and
 * never deadlocked.
 */
export function pickCountdownBannerItem(
  items: readonly CurrentItem[],
  nowMs: number,
  graceMs?: number,
): CurrentItem | undefined {
  const live = items.filter((item) => isLiveCountdown(item, nowMs, graceMs));
  if (live.length === 0) return undefined;
  return live.reduce((soonest, candidate) => {
    const soonestMs = Date.parse(soonest.countdownTargetAt!);
    const candidateMs = Date.parse(candidate.countdownTargetAt!);
    if (candidateMs !== soonestMs) return candidateMs < soonestMs ? candidate : soonest;
    return candidate.id.localeCompare(soonest.id) < 0 ? candidate : soonest;
  });
}

/** The established weaving floor remains 3 even though worker promotion now
 * separately requires two distinct source threads. Duplicated here because
 * `apps/worker` is never a dependency of the client-bundled experience. */
const BIG_THEORY_HEAT_THRESHOLD = 3;

/** A `live_theory.status` this component must never treat as "big" — the
 * fandom (or the corpus) has already closed the book on it, so it competes
 * for a live pin slot only while genuinely live: `rumor` or better (any
 * status other than these two), same "not debunked/faded" vocabulary
 * `CURRENT_ITEM_STATUSES` uses. */
const THEORY_BANNER_DISQUALIFIED_STATUSES = new Set(['debunked', 'faded']);

/**
 * Whether `theory` is a "big" fan theory that qualifies for the pin-banner
 * slot: `heat` over the unchanged weaving floor (Community Engine P2-3/P2-4)
 * and a status that isn't `debunked`/`faded`. Promotion separately requires
 * two distinct source threads; heat keeps ranking eligible theories.
 */
export function isBigTheory(theory: LiveTheory, heatThreshold: number = BIG_THEORY_HEAT_THRESHOLD): boolean {
  return theory.heat >= heatThreshold && !THEORY_BANNER_DISQUALIFIED_STATUSES.has(theory.status);
}

/** The single banner-slot winner among every qualifying big theory in
 * `theories`, or undefined when none qualify. Same tie-break shape as
 * `pickCountdownBannerItem`: highest `heat` wins (most attention-worthy
 * first — a theory has no hard deadline, so heat is its time-sensitivity
 * proxy), ties broken by the stable `id`. Never returns more than one. */
function pickBigTheoryBannerItem(
  theories: readonly LiveTheory[],
  heatThreshold: number = BIG_THEORY_HEAT_THRESHOLD,
): LiveTheory | undefined {
  const big = theories.filter((theory) => isBigTheory(theory, heatThreshold));
  if (big.length === 0) return undefined;
  return big.reduce((hottest, candidate) => {
    if (candidate.heat !== hottest.heat) return candidate.heat > hottest.heat ? candidate : hottest;
    return candidate.id.localeCompare(hottest.id) < 0 ? candidate : hottest;
  });
}

/** Discriminated union of the two candidate types the pin-banner slot can
 * render — a live countdown (`current_item`) or a big fan theory
 * (`live_theory`). Exactly one of these, or neither, ever wins the slot. */
export type BannerCandidate =
  | { kind: 'countdown'; item: CurrentItem }
  | { kind: 'theory'; theory: LiveTheory };

/**
 * The single pin-banner-slot winner across BOTH candidate types (fast-follow
 * to t_ddc17685's countdown-only primitive, per t_edbd5380/t_828262c5's
 * approved design). Same single-slot/tie-break philosophy as
 * `pickCountdownBannerItem`, extended across types instead of within one:
 * "whichever is more time-sensitive/deadline-driven wins" — a live countdown
 * always has a hard deadline, a big theory never does, so a qualifying
 * countdown always wins the slot over a big theory when both are live.
 * A big theory only ever takes the slot when there's no live countdown to
 * beat it. Never stacks, never deadlocks: this delegates to
 * `pickCountdownBannerItem`/`pickBigTheoryBannerItem`, each of which already
 * resolves to at most one item with a stable-id tiebreak.
 */
export function pickBannerCandidate(
  items: readonly CurrentItem[],
  theories: readonly LiveTheory[],
  nowMs: number,
  graceMs?: number,
  heatThreshold?: number,
): BannerCandidate | undefined {
  const countdownItem = pickCountdownBannerItem(items, nowMs, graceMs);
  if (countdownItem) return { kind: 'countdown', item: countdownItem };
  const theory = pickBigTheoryBannerItem(theories, heatThreshold);
  return theory ? { kind: 'theory', theory } : undefined;
}

/**
 * Honest status language for `CurrentItemDetail`'s mandatory rumor banner —
 * a distinct vocabulary from `RumorStatus` (MomentDetail.tsx) and
 * `TheoryOutcome` (vault-types.ts); PLAN.md Stage 5 ground truth warns
 * against conflating the three. Phrasing echoes MomentDetail's
 * RUMOR_STATUS_BADGE for voice consistency, not because the vocabularies
 * are the same set.
 */
export const CURRENT_ITEM_STATUS_COPY: Record<CurrentItemStatus, { label: string; blurb: string }> = {
  rumor: {
    label: 'Rumor — unconfirmed',
    blurb: 'Unverified talk. Not confirmed by Taylor, her team, or an official source.',
  },
  reported: {
    label: 'Reported — not confirmed',
    blurb: 'Press reporting. Not confirmed by Taylor, her team, or an official source.',
  },
  confirmed: {
    label: 'Confirmed',
    blurb: 'Confirmed — still shown here as live until it moves into the Vault.',
  },
  debunked: {
    label: 'Debunked',
    blurb: 'This claim has been disproven.',
  },
  faded: {
    label: 'Never confirmed or denied',
    blurb: 'Reported, never confirmed, never denied, and gone quiet.',
  },
};

/** Which statuses are named wherever a live item's headline is printed (owner
 * 2026-12-13: a rumor, never `reported` or `confirmed`). `debunked` and `faded`
 * are named too, so a claim that fell through is never printed as plain fact. A
 * Record, so a new status has to be decided here. */
const ROW_NAMES_STATUS: Record<CurrentItemStatus, boolean> = {
  rumor: true,
  reported: false,
  confirmed: false,
  debunked: true,
  faded: true,
};

/** The label a live item's headline wears, in the words the opened item uses; undefined for none. */
export function currentItemRowLabel(status: CurrentItemStatus): string | undefined {
  return ROW_NAMES_STATUS[status] ? CURRENT_ITEM_STATUS_COPY[status].label : undefined;
}

/** A live headline for a place that is text only (a link preview, a spoken name):
 * the label goes first, so no truncation can drop it. */
export function currentItemHeadline(item: Pick<CurrentItem, 'headline' | 'status'>): string {
  const label = currentItemRowLabel(item.status);
  return label ? `${label}: ${item.headline}` : item.headline;
}

/** The line over a live item's headline, on its card and on its own page. A labelled
 * item's outlet is a "source": "reported by" would read as a claim of fact. */
export function currentItemSourceLine(item: CurrentItem): string {
  const outlet = outletFor(item);
  if (!outlet) return 'Live';
  return `Live · ${currentItemRowLabel(item.status) ? 'source:' : 'reported by'} ${outlet}`;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** A moment counts as news only when it went live within this many days of the event. */
const NEWS_LAG_MS = 30 * 24 * 60 * 60 * 1000;

type PublishedMoment = Pick<ContentItem, 'date' | 'publishedOn' | 'sources'>;

/** When a curated moment went live, or null when unknown or when it is a backfilled older story. */
function newsPublishedMs(moment: PublishedMoment): number | null {
  const published = Date.parse(moment.publishedOn ?? '');
  const happened = Date.parse(moment.date);
  return published - happened <= NEWS_LAG_MS ? published : null;
}

/** "today" / "yesterday" / "3 days ago" for a bare date, on the reader's own calendar. */
function daysAgoLabel(dateMs: number, nowMs: number): string {
  const now = new Date(nowMs);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((today - dateMs) / (24 * 60 * 60 * 1000));
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
}

/**
 * The masthead's "Updated Nh ago · N new this week" line (PLAN.md Stage 5) —
 * null when there's no live data yet, so the masthead keeps its static copy
 * rather than claiming freshness it can't back up.
 *
 * Covers both lanes: live items and curated `moments`. A moment counts by the
 * day it went live (`publishedOn`), never by its event date, and a backfilled
 * older story never counts. A story told in both lanes (a shared source link)
 * counts once.
 */
export function summarizeCurrentActivity(
  items: readonly CurrentItem[],
  nowMs: number,
  moments: readonly PublishedMoment[] = [],
): { updatedLabel: string; newThisWeek: number } | null {
  if (items.length === 0) return null;
  const mostRecentMs = items.reduce((latest, it) => {
    const t = Date.parse(it.updatedAt);
    return Number.isNaN(t) ? latest : Math.max(latest, t);
  }, 0);
  const weekAgo = nowMs - WEEK_MS;
  let newestMomentMs = 0;
  let newMoments = 0;
  const countedUrls = new Set<string>();
  for (const moment of moments) {
    const t = newsPublishedMs(moment);
    if (t === null) continue;
    newestMomentMs = Math.max(newestMomentMs, t);
    if (t < weekAgo) continue;
    newMoments++;
    for (const source of moment.sources ?? []) if (source.url) countedUrls.add(source.url);
  }
  // A bare date has no time of day, so it wins only over a live edit from an earlier day.
  const updatedLabel =
    newestMomentMs > mostRecentMs
      ? daysAgoLabel(newestMomentMs, nowMs)
      : mostRecentMs > 0
        ? (formatRelativeTime(new Date(mostRecentMs).toISOString(), nowMs) ?? 'recently')
        : 'recently';
  const newLive = items.filter((it) => {
    const t = Date.parse(it.observedOn);
    return !Number.isNaN(t) && t >= weekAgo && !it.sources.some((s) => countedUrls.has(s.url));
  }).length;
  return { updatedLabel, newThisWeek: newLive + newMoments };
}
