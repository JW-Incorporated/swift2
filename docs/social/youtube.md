# YouTube Shorts through Zernio

Our reels also go to YouTube as Shorts (owner decision 2026-12-20, `docs/decisions.md`). Same video, same caption as on Instagram, Facebook and TikTok. **Off until the owner connects the channel**; as of 2026-12-20 nothing has been posted. Zernio's docs: <https://docs.zernio.com/platforms/youtube>.

## What it does

- **The adapter**, `scripts/social/lib/platforms-youtube.mjs` (`youtubeAdapter` in `reelAdapters()`, `lib/platforms-reel.mjs`), has the five calls every reel outlet has (`missing`, `find`, `prepare`, `publish`, `settle`). It uploads the approved bytes to Zernio and makes one `POST /v1/posts` with `platform: "youtube"`:
  - **title**: the caption's first line, links and `<` `>` taken out, cut at a word boundary to 100 characters (`…` marks a cut). Never empty.
  - **description**: the whole caption, its site links tagged `utm_source=youtube&utm_medium=social` (`lib/caption-links.mjs`); the site counts that source already.
  - `visibility: "public"`, `madeForKids: false`, `categoryId: "24"` (Entertainment). A 9:16 video under three minutes is a Short by itself; there is no flag.
- **One post per piece.** Every post carries a fixed key (`longlive-youtube-reel:<reelId>`, as `externalId` and `Idempotency-Key`). A second try finds the first post by its key instead of posting again. An unclear answer is never sent again: the lane records it `unclear` and a later run looks the key up (`settle`). Only a definite refusal (nothing created) lets the lane retry.
- **The channel**: exactly one YouTube account in the Zernio workspace. None: `missing` names "a YouTube channel connected in Zernio" and the lane skips YouTube for that piece with a "not set up" line, which turns the run red after 24 h like any stuck outlet. With the switch off no piece names YouTube, so nothing is tried and nothing goes red. Two or more: refused, nothing is chosen. Its health must be `healthy` or `warning`, with a valid sign-in and upload permission.
- **The lane** (`lib/reel-lane.mjs`) treats YouTube like TikTok: it goes in a run of its own after Instagram and Facebook are recorded, and its unclear tries are settled only in a run that sent nothing. The reel slot counts for it too (one a day, four a week). `SOCIAL_VIDEO_ENABLED`, `media.allowedKinds` and `SOCIAL_FREEZE` stop it like every reel; the freeze is read again right before the post.
- **Numbers**: `readYouTubeStats` gives views, likes, comments and shares to the reel snapshot (`lib/piece-metrics.mjs`); reach, watch time and the rest are recorded as not offered.

## When pieces go there: `YOUTUBE_ENABLED`

A repo variable, read like the other `*_ENABLED` switches: only the exact text `true` is on, and it is off when unset. `lib/youtube-rollout.mjs` reads it **when a piece is planned** (`planner/record.mjs`, in `social-reel-planner.yml`) and then adds `youtube` to the piece's `targets`. The approval signs `targets`, so:

- a piece planned before the switch is on never goes to YouTube, also once its draft opens (`series-drafts.mjs` leaves `youtube` as planned);
- a piece planned while it was on keeps YouTube even if the switch goes off later. To stop those, use `SOCIAL_FREEZE`, or disconnect the channel in Zernio (the lane then skips YouTube).

## The owner's one-time steps

1. Create or choose the YouTube channel for the account (youtube.com, your profile picture, "Create a channel"; a Brand Account works too).
2. Verify it by phone at <https://www.youtube.com/verify>.
3. In the Zernio dashboard: Connect, YouTube, and in Google's account chooser pick **the identity that owns the channel** (for a Brand Account, the Brand Account entry, not your personal one). Zernio has no channel picker, and Studio-only "Manage access" is not enough.

Then an agent sets the switch: `node scripts/ops/set-switch.mjs YOUTUBE_ENABLED true --reason "the owner connected the YouTube channel"` (allowlisted, ledgered in `docs/ops/switch-ledger.md`). From the next planner run, new pieces go to YouTube too.

## Not proven

Built against Zernio's documentation and a fake Zernio in `platforms-youtube.test.ts`; no real call has been made. The first real post shows whether Zernio's answers match the docs (the address field `platformPostUrl`, the health shape, the analytics names).
