// Fast-lane inbox intent — builds a `social/inbox/*.json` v:1 intent from a
// deterministic appearance-discovery detection candidate (the same shape
// discover.mjs's `plan.toFile` entries carry). Tree Overhaul T6, 2026-09-12:
// replaces this lane's old caption-writing `buildSocialDraftPair`
// (scripts/appearance-discovery/lib/social-draft.mjs, deleted) — this module
// writes no body, no caption text of any kind, only the RSS metadata the
// feed itself already asserts (channel name, video title, publish date,
// video id, watch URL, and the channel's own description of the video).
// Pure — no gh/fs/network calls, same split as
// scripts/merch-engine/build-drop-draft.mjs.

// appearance lane deadline (T6 spec's Deadlines table): an appearance is
// stale almost immediately.
const APPEARANCE_DEADLINE_MS = 48 * 60 * 60 * 1000;

// Issue #7535: a bare-title intent is an intent Tree must decline. 2 of the
// week of 2026-12-07's 12 fast-lane declines (GMA 12-02, TODAY 12-06) were
// declined with the same sentence — "the only fact is a video title" — and
// any caption written off a title alone would embellish an unwatched video.
// So the lane now either carries a verified fact beyond the title, or writes
// no intent at all (discover.mjs gates on `hasContentBeyondTitle`).
//
// The one verified beyond-the-title fact available without watching the
// video or calling a model is the channel's own `media:description` from the
// same feed entry the title came from — traceable to the feed, which is the
// T6 standard for `facts` ("observed metadata only, restated never
// fabricated"). It is NOT used for relevance matching: channels.mjs settled
// that in 2026-08 (descriptions on these channels are segment lists and
// subscribe boilerplate, and matching on them produced a textbook false
// positive). Restating a description Tree can read is a different question
// from deciding relevance from it, and the scrub below exists precisely
// because that 2026-08 finding is still true.

// Prose has to survive the scrub in this quantity to count as a fact Tree can
// write from. Below it, what is left is a fragment, not a description.
const MIN_DESCRIPTION_CHARS = 60;
// A kept segment has to read as a sentence about the video, not a label.
const MIN_SEGMENT_WORDS = 8;

// `feed.mjs`'s `tag()` has already collapsed the description to one line and
// capped it at 300 chars, so segments are split on sentence/list punctuation
// rather than on newlines.
const SEGMENT_SPLIT_RE = /(?<=[.!?])\s+|\s+[|»·•]\s+/;
const URL_RE = /\bhttps?:\/\/\S+|\bwww\.\S+/i;
const TIMESTAMP_RE = /\b\d{1,2}:\d{2}(?::\d{2})?\b/;
const HASHTAG_RE = /#\w/;
// Near-certain promo boilerplate. Deliberately narrow: a word that also
// appears in real prose about an appearance ("watch", "stream") is left to
// the word-count and URL tests instead of being banned outright.
const BOILERPLATE_RE =
  /\b(subscribe|subscribed|subscription|follow us|follow me|sign up|download the|app store|google play|connect with|like us on|click here|all rights reserved|newsletter|free trial|promo code)\b/i;

/** Strip a leading verbatim restatement of the title — it is not new. */
function withoutTitle(prose, title) {
  const t = String(title ?? '').trim();
  if (!t) return prose;
  const lead = prose.toLowerCase().startsWith(t.toLowerCase()) ? prose.slice(t.length) : prose;
  return lead.replace(/^[\s\-–—:,.|]+/, '').trim();
}

/**
 * The part of a candidate's feed description that is a verified fact about
 * this video, or `''` when nothing is. Pure and deterministic — no model, no
 * network, no judgment: a segment is kept only when it carries no URL, no
 * chapter timestamp, no hashtag and no promo boilerplate, and reads as a
 * sentence (`MIN_SEGMENT_WORDS`+ words). What survives must still add
 * `MIN_DESCRIPTION_CHARS` beyond a restatement of the title.
 */
export function verifiedDescription(c) {
  const raw = String(c?.description ?? '').trim();
  if (!raw) return '';
  const kept = raw
    .split(SEGMENT_SPLIT_RE)
    .map((s) => s.trim())
    .filter((s) => {
      if (!s) return false;
      if (URL_RE.test(s) || TIMESTAMP_RE.test(s) || HASHTAG_RE.test(s)) return false;
      if (BOILERPLATE_RE.test(s)) return false;
      return s.split(/\s+/).filter(Boolean).length >= MIN_SEGMENT_WORDS;
    })
    .join(' ')
    .trim();
  if (!kept) return '';
  return withoutTitle(kept, c?.title).length >= MIN_DESCRIPTION_CHARS ? kept : '';
}

/**
 * Whether this candidate carries any verified fact beyond its video title —
 * the gate discover.mjs applies before staging an intent (issue #7535).
 *
 * Two ways to clear it:
 *   1. `verifiedDescription` found prose about the video, or
 *   2. the candidate is `all-uploads` — Taylor's OWN channel, where
 *      first-party provenance is itself the beyond-the-title fact ("she
 *      posted this today"), and a description-less music-video upload is
 *      the lane's single highest-value item. Suppressing those would trade
 *      the decline problem for a worse recall one.
 *
 * Everything else — a talk show's or news channel's upload whose only
 * content fact is the title — is NOT staged. Its intake issue (the slow
 * lane's own record) and its `official_youtube` event are unaffected.
 */
export function hasContentBeyondTitle(c) {
  return c?.rule === 'all-uploads' || verifiedDescription(c) !== '';
}

/**
 * Builds the `social/inbox/*.json` intent for one appearance-discovery
 * candidate (T6 spec's appearance `facts` shape). `issueNumber` is the
 * intake issue already filed for this same candidate (discover.mjs files it
 * first, unchanged); `links.issue` points at it — `null` when unknown (e.g.
 * a dry-run preview, where no issue is actually filed).
 *
 * `facts.videoDescription` is present only when the feed supplied prose that
 * survived `verifiedDescription` — an empty or scrubbed-away description is
 * omitted rather than written as `''`, so a reader never mistakes "the feed
 * said nothing" for a fact.
 */
export function buildAppearanceIntent(c, { now = new Date(), issueNumber = null } = {}) {
  const createdAt = now.toISOString();
  const description = verifiedDescription(c);
  return {
    v: 1,
    id: `appearance-${createdAt.slice(0, 10)}-${c.videoId}`,
    source: 'appearance-discovery',
    lane: 'appearance',
    createdAt,
    deadline: new Date(now.getTime() + APPEARANCE_DEADLINE_MS).toISOString(),
    status: 'open',
    facts: {
      channelName: c.channelName,
      videoTitle: c.title,
      publishedAt: c.published,
      videoId: c.videoId,
      url: c.url,
      ...(description ? { videoDescription: description } : {}),
    },
    media: [],
    links: { pr: null, issue: issueNumber },
  };
}
