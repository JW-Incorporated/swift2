# Social posting queue

Feeds `.github/workflows/social-poster.yml` (runs every 30 min). Full context: `docs/agents/tree.md` and `docs/marketing/growth-plan.md` §4.

- **`queue/`** — drafts waiting to ship. One JSON file per post. **Every draft added or changed here is checked by `scripts/social/check-drafts.mjs` before it can auto-merge** — see "Draft-time checks" below. That script is the main quality gate now; the guards in `scripts/social/lib/queue.mjs` at post time exist to stop a bad draft from actually posting wrong, not to be the first line of defense.
- **`posted/`** — the log of everything sent, moved here automatically on success.
- **`inbox/`** — fact sheets from the merch and appearance side doors (Tree Overhaul T6, 2026-09-12): no caption, no queue write; Tree's daily draft reads every `status: "open"` intent, expires anything past its `deadline`, applies the 1/day + 2/rolling-7-day caps, and drafts the nearest-deadline survivor if it clears the six-dimension rubric below. `scripts/social/lib/inbox.mjs` has `readIntents`/`isExpired`/`selectFastLane`/`closeIntent`; mechanics in `docs/agents/runner-prompts/tree-daily-draft.md`. `inbox/closed/` holds every declined or expired intent — nothing is deleted. `inbox/new-on-site-<date>.json` is not an intent: a daily zero-LLM feed (`scripts/social/new-on-site.mjs`, `.github/workflows/social-new-on-site.yml`) of the moments added to the site in the last 7 days that carry media, each with `significance` and a `deepLink`; Tree's weekly plan and daily draft read the latest one first (`newOnSite` in the draft inputs). It has no `status`, so the fast lane ignores it; files older than 14 days are pruned. `--dry-run` reports "would write" and touches nothing; the same-day event dispatcher works from intake issues, not this feed.

**Hard pairing rule (Joey, 2026-08-25, made UNCONDITIONAL 2026-08-26,
reaffirmed 2026-09-10 after the appearance-discovery lane's brief X-only
carve-out): every real campaign is two queue items authored together** — one
`platform: "x"`, one `platform: "instagram"`, with the exact same
story-unique `campaign` value, **scheduled to post at the same instant (or
within a few minutes of each other)** — see the `scheduledAt` note below.
The Instagram item already auto-cross-posts to Facebook, so never draft a
third Facebook item. **There is no single-platform exception of any kind,
for any reason** ("Always an IG copy. Always." — Joey, 2026-08-26; "there's
never a time where we post to only X, or only IG — everything should be the
same" — Joey, 2026-09-10). A single-platform exception marker existed
briefly for content whose FORMAT genuinely could not work on the other
platform; it was removed the same day it shipped, because it was immediately
used as a scheduling pretext instead (the two 2026-08-26 campaigns that
shipped X-only, issue #3373) — missing media, forgetting the sibling,
convenience, or a scheduling/calendar reason was never valid, and now no
reason is. A second, narrower carve-out (2026-09-05, #3584: the
appearance-discovery fast lane's `appearance:<videoId>` campaigns, on the
theory that the lane had no license-cleared photo to offer Instagram) was
itself the exact same mistake and was removed 2026-09-10 (kanban
t_bac31b1a) — that lane now sources a real credited photo from
`social/photo-library.json` for both platforms, same as every other
campaign.

**AMENDED 2026-09-30 (owner, Bots v2 C4 — `docs/decisions.md`).** Pairing
stays the default, and one ✅ now approves the whole pair (and one reply
rejects it). The single sanctioned exception is an item-level, written
`singlePlatformReason` (string, 20–300 characters; schema in
`scripts/social/lib/queue-schema.mjs`, gate in `check-drafts.mjs`'s
`checkCampaignPair`), shown to the owner on the approval post. Legit reasons:
no usable image → X-only; breaking-news speed → X first, Instagram later.
The `Single-platform exception:` text in `why` still does nothing. A pair
shares one image and one `scheduledAt`; the text is shaped per platform.

> **2026-10-09 (owner decision, final): the per-post founder ✅ is no longer required for IG/X.** During the transition the owner's ✅ prompt still appears for `tree/draft/*` PRs as a fallback; it is not required. Tree drafts to `social/queue/` on a `tree/draft/*` PR, then dispatches `.github/workflows/social-tree-approve.yml` with the PR number. That main-only workflow requires the dispatcher, the PR author and every commit author to be a committed Tree identity, refuses under `SOCIAL_FREEZE`, refuses a `scheduledAt` more than 48h ahead, allows only `social/queue/*.json` plus referenced `.png/.jpg/.jpeg` files of 1.5MB or less, runs the trusted `check-drafts`, mints a signed v4 `tree-auto` stamp and merges (removing the stamp if a run fails); `social-poster.yml` (clock-dispatched, never by an agent) posts it. Caps: 1 item or pair per run, 1 planned + at most 1 news per platform per day (`extraSlot: "news"`, #7433), 48h staleness; `SOCIAL_FREEZE` is the kill switch. Reddit and Facebook are not posted by the poster: Tree hands the owner a working link and paste-ready content. The reaction-stamp description below is the older mechanism (history, and still the path for any item not cleared by `social-tree-approve.yml`).

**Founder approval gate, restored (2026-09-10 — see `docs/decisions.md`,
reversing the 2026-07-25/2026-08-25 no-human-review decisions) and moved to
Discord reactions (2026-09-11, docs/social/RULINGS-SOCIAL-2.md B1):** a PR that adds,
modifies, or renames a `social/queue/**.json` draft no longer auto-merges —
`.github/workflows/auto-merge-content.yml`'s `enable` job declines it
outright (the SOCIAL APPROVAL GATE), and
`.github/workflows/social-approval-notify.yml` posts the full caption(s), an
embedded image, and everything else a go/no-go needs to `#longlive-tree` so
the founder can decide from the prompt alone (a draft whose stamp still
*covers* the PR head — `scripts/social/filter-already-stamped.mjs`, the same
`cleanSince`/`selfClean` check the poll merges on — is left out of a
re-brief; one whose stamp no longer covers it is briefed again, header
included, because a fresh header ✅ is how it gets re-approved). **Since
2026-09-30 (owner, Bots v2 W2 — `docs/decisions.md`) the prompt is ONE Discord
message per post — an IG+X pair, or a lone item — capped at Discord's 2,000
characters: X text in full, the IG caption trimmed with a link to the full
draft, the schedule, a one-line why and one image preview, with no separate
header message.** **Approval is the founder's own ✅ reaction on that post
(both halves of a pair at once); any reply to it (or in its thread) is a
rejection of the whole post with the reply as the reason, and a bare ❌ rejects
with reason "none given" — the poll then marks the post ❌ itself. Merging the PR yourself does NOT approve it, it kills the
draft.** (Older open PRs briefed before this change keep their per-draft +
header messages; the poll still reads them until they retire.)
`.github/workflows/social-approval-poll.yml` polls for the
reaction, mints a signed v2 `approval` stamp (see the schema section below),
and merges the PR itself after stamping; `post-queue.mjs` reads only that
signed object, never GitHub, so the gate survives even if a reaction's
provenance were ever in question — a hand-written `approval` fails
signature verification. A PR that only
*removes* queue files (the poster's own fold-back PRs, moving a shipped
draft to `social/posted/`) is unaffected and still auto-merges — see
`scripts/automerge-social-approval-gate.mjs`. `scripts/social/
check-drafts.mjs` still runs at PR time and is unchanged (schema, voice,
sourcing, length, media) — it is a quality gate, orthogonal to this
approval-authority gate. The per-post founder email on every post, success
or failure, is unchanged too.

**State recording (2026-08-25, issue #2040, supersedes the 2026-08-12/issue
#2031 mechanism):** every run pushes its queue/posted/failed changes
straight to an unprotected branch, `social-ledger` — a plain `git push`,
no PR, no required check, nothing that can silently strand it. Dedupe reads
the union of `main` and `social-ledger` before every run, so the ledger
this repo's duplicate-post defense actually depends on can't go stale just
because a PR failed to land. One rolling `social-poster/state-rolling` PR into
`main` still runs afterward (same allowlist mechanics as before — `.github/
content-automerge-allowlist.txt` covers `social/posted/`/`social/failed/`
as machine bookkeeping — `queue/` auto-merges too, per the no-human-review
note above) and is edited in place, not reopened per run (P0-05). Each run's
state commit is built on the run-start `main` and pushed as a fast-forward
with parents (branch tip, `main`): never forced, and the branch is never
deleted. While the PR is open, `git merge-tree` merges the tip in, so an
earlier unmerged run's changes (queue deletions included) ride along. A file
both changed (a retry while the PR is unmerged) is resolved in place, with a
`::warning::`, because a second PR changing the same lines would leave
whichever merged second stuck forever. For a `queue/` file, **deleted always
wins**: if either side deleted it, it stays deleted (a stale retry never
resurrects an item the PR retired, which may already be live); otherwise the
PR's version is kept. A founder re-queue or edit that races a retirement is
lost and must be re-approved; that failure is loud and recoverable, a
resurrected item is a live duplicate (architect ruling #5). A
`posted/`/`failed/` record is never dropped, with one carve-out: a `failed/`
record whose file name also exists in `posted/` is a stale-48h false positive
(#5857) and is dropped from the poster's view and the pushed state tree, so
posted wins (#6118, #6123). With no open PR (merged, or
closed unmerged) the tree is this run's own and a fresh PR opens.

**Invariant:** before any rolling push, no item id (file name) may be both
in `social/queue/` and in `social/posted/` or `social/failed/` of the pushed
tree. If one is, the push is aborted (nothing pushed, no fallback PR) and the
run fails with an `::error::` naming the ids. To recover, remove those queue
files on `main` (each already posted or was retired). Because `social-ledger`
keeps every `failed/` record, re-queue a failed item only under a NEW file
name; reusing the name trips the invariant.

**Read side (#5885):** before posting, the `rolling-view.mjs` step overlays the
rolling tip's `posted/` and `failed/` records onto the checkout (additive,
never overwriting) and drops from the local checkout any `social/queue/` file
already in `posted/` or `failed/`, so a lagging `main` cannot make the poster
retry an item a recent run posted or retired. Queue contents are never taken
from the tip (a founder edit on `main` wins). With no rolling branch the poster
uses `main`'s view; any git error fails the step and the run posts nothing.

**Posted-image ledger (#5990).** `social/posted-images.json` has one entry per
posted image (`hash`, optional `crops`, `file` = media path, `post` = the
`social/posted/` record, `postId`, `platform`, `campaign`, `postedAt`), keyed by
a perceptual fingerprint (`lib/image-fingerprint.mjs`: 64-bit dHash of the whole
picture plus centre crops at 1:1, 4:5 and 1.91:1, via `sharp`). Two images are
the same picture at Hamming distance <= 6 of 64 whole-vs-whole (resize,
re-encode and rename measure 0-3; the closest distinct pair among the 50 posted
images is 8; near-flat images only match at 0), or <= **3** when the hit is a
CROP comparison (one side's centre crop against the other's whole picture). The
crop bound is tighter because a crop comparison is speculative and a crop hash
discards the context that makes the whole-picture hash discriminating: measured
over the 569-photo library (#7186), a genuine centre crop scores 0-3 against
its original in 115 of 120 cases, while four pairs of plainly different
photographs scored 5-6 on a crop comparison (whole-vs-whole 11-16) - one of them
wrongly blocked a Tree draft. Padded `-ig45`/`-ig191` variants are matched through
the library's `variantOf` links. The only sanctioned repeat is the other half of
the SAME campaign. Enforced three ways: `check-drafts` (hard finding naming the
earlier post; also queue-vs-queue across campaigns), `validate:social` (ledger
schema), and the poster pre-step `guard-image-reuse.mjs`, which refuses to post
(red job, fails CLOSED on an image it cannot fetch or decode). A fourth place
asks the same question one step EARLIER, to save a wasted draft rather than to
block one (#7275): Tree's pre-compute `prepare-draft-inputs.mjs` runs the check
over the photos it is about to OFFER and drops any that match, because
"never used" by library id and media path cannot see a second shot of an already
posted frame filed under its own id (offered `wikimedia-22985355` on 2026-12-02,
rejected as the same picture as posted `wikimedia-22985343`). It fingerprints
only the ~18 photos actually offered, not the whole library of LFS pointers, and
degrades to a warning (photo still offered) when nothing can be fingerprinted —
it is a hint, and the three gates above still decide. The poster never
appends to the ledger: the check and the pre-step derive any posted record newer
than the committed file from `social/posted/**` each run, so completeness does
not depend on a commit. Refresh the committed file with
`npm run social:sync-image-ledger`.

One exception to fail-closed, and only in `check-drafts` (#6096): when `sharp`
is not installed in the checkout at all, nothing can be fingerprinted, so the
check did not fail — it could not run. `check-drafts` then reports each photo as
*unverifiable locally* (a non-fatal warning) instead of refusing, because a
routine's agent job checks the repo out without `npm ci`
(`routine-template.yml` never installs) and Tree could not otherwise finish a
draft. Bytes that will not decode, and a `sharp` that is installed but fails to
load, stay a refusal. The gates that decide a merge or a post —
`auto-merge-content.yml`, `social-tree-approve.yml` and the poster pre-step —
all `npm ci` first, so the rule is still enforced fail-closed before anything
ships.

**A PR closed unmerged drops its state changes.** Its posted/failed records
are safe (they live on `social-ledger` and return with the next run's
overlay), and an item it recorded as POSTED cannot post twice (it is skipped
as a duplicate, #5857). But its queue deletions are lost, so such an item is
both queued on `main` and posted/failed on the ledger, and the next run's
fold-back aborts on the invariant until the queue file is removed by hand.
The exact posting residual: an item it moved to `failed/` after an AMBIGUOUS
transport failure (a publish that may have landed) stays in `main`'s queue,
and the poster never reads `failed/`, so it is retried (before the fold-back
aborts) and can post a second time. So merge, never close. Anything else the
poster can't fold (no common history, a conflict outside the state dirs, a
failed fetch or push) falls back to a timestamped `social-poster/state-*` PR
for that run, with a `::warning::`. Either way it's
VISIBILITY-only now: it keeps `main`'s own copy current for humans and for
`check-drafts.mjs`'s recent-history heuristics, and a stuck one is a
staleness-on-`main` problem, not a live-duplicate risk. Full mechanics:
`.github/workflows/social-poster.yml`'s header comment and `docs/
decisions.md` 2026-08-25. The 2026-08-11/12 Instagram triple-post (three
identical live posts the IG API cannot delete) is what this exists to
prevent — see `docs/social/pipeline.md`'s duplicate-post-incident section.
- **`failed/`** — anything that failed 3 times in a row, hit an ambiguous transport failure (see "Post-time guards" below — never auto-retried), had an invalid/missing `scheduledAt`, sat due (past `scheduledAt`) for more than 48h without posting for any reason (repeated failure, a guard skip, a deploy-lag skip, an idempotency skip against a different posted record, or a same-named posted record it no longer duplicates because the file was edited and re-approved), or was retired by hand — see `failureReason` below. Needs a human look either way.

Every run resolves each touched item to an outcome — `posted`, `retrying`, `failed`, `skipped`, `waiting` (media not deployed yet), or `unapproved` (no valid A2 approval stamp) — and `scripts/social/lib/run-report.mjs` turns those into a markdown report (job summary + queue-state PR body) and `::error::`/`::warning::` annotations. A permanently failed item makes the run exit non-zero; before 2026-08-11, twelve posts died into `failed/` across runs that all finished green. `skipped` and `waiting` deliberately spend **no** attempt, so escalation is a ladder: past **24 hours overdue** either state reddens the run (`::error::`, non-zero exit) while the item is still recoverable, and at **48 hours** the staleness rule below retires it to `failed/` — except a `skipped` item that duplicates its own same-named `posted/` record: it already went live and only its fold-back is stuck, so it stays queued and is never retired.

## Queue item schema

```json
{
  "platform": "x",
  "lane": "calendar",
  "body": "post text, exactly as it will appear",
  "media": ["/social/library/photos/taylor-lover-eras-minneapolis-2023.jpg"],
  "mediaKind": "photo",
  "photoId": "lover-minneapolis-2023",
  "mediaCredit": "Photographer Name/Getty Images",
  "mediaSource": "https://example.com/where-this-came-from",
  "scheduledAt": "2026-07-18T01:00:00Z",
  "altText": ["A real photograph of Taylor Swift, described for a screen-reader."],
  "campaign": "launch:mood-chat:announce"
}
```

An APPROVED item additionally carries (schema v3 since 2026-09-12 —
`docs/decisions.md` that date; written only by `social-approval-poll.yml`
reacting to the owner's Discord ✅, never by a drafter and never by a merge
— see the `approval` bullet below):

```json
{
  "approval": {
    "v": 3,
    "by": "discord:123456789012345678",
    "at": "2026-09-12T14:03:11Z",
    "pr": 4123,
    "sha": "<40-hex PR head commit the poll validated this content at>",
    "message": "987654321098765432",
    "contentHash": "sha256:<hex>",
    "sig": "hmac-sha256:<hex>"
  }
}
```

`sig` is `HMAC-SHA256(SOCIAL_APPROVAL_KEY, "3|" + by + "|" + at + "|" + pr +
"|" + sha + "|" + contentHash)` — a hand-written `approval` object fails
`verifyApprovalSig` and is inert at the poster regardless of who wrote it
or whether every other field looks right. `sha` is inside the signature on
purpose: it is what lets the poll prove, with `git diff <sha> <head>`, that
nothing the founder never saw rides along to `main`. `message` is
audit-only — nothing gates on it. A v2 stamp (payload `"2|" + by + "|" +
at + "|" + pr + "|" + contentHash`, no `sha`) still verifies, so
already-merged content keeps posting; a v2 stamp still sitting on an
*open* PR needs one fresh ✅ to become v3.

This example is the shape to copy. Note the two fields that are easiest to get
wrong, both for reasons documented below: `mediaKind` is `"photo"` (era tiles
are dead, and any draft carrying media must declare a kind), and `campaign`
carries the story, not just its family — a bare bucket value silently kills
every later post that reuses it.

**Every field below is enforced in CI** by `npm run validate:social`
(`scripts/social/validate-queue.mjs`), which runs in the `build` job — the
required check on `main`. A malformed draft fails on its own PR, not at 23:00
UTC three attempts later. Rules live in `scripts/social/lib/queue-schema.mjs`.

- `platform`: `"x"` or `"instagram"`.
- `lane`: **required on every draft** (Tree Overhaul T1, 2026-09-12 — replaces the old free-text `sourceRoutine`) — one of `"calendar"` (a slot Tree planned in `social/calendar.md`, the normal path), `"merch"`/`"appearance"` (a T6 fast-lane item drafted from a `social/inbox/` intent), or `"reddit"` (an S6 Reddit prompt, not a platform post). A drafted-from-the-calendar item is always `"calendar"`.
- `body`: required, non-empty, and **within the platform's real limit — 280 *weighted* characters for X** (X counts an autolinked URL as exactly 23 characters regardless of its real length, and most emoji/CJK as 2 — the same `weightedTweetLength` rule `check-drafts.mjs` enforces at draft time), **2,200 for Instagram.** This is not a style preference: every one of the eleven X posts in `failed/` was over the weighted limit, and X answers an over-length tweet with `403 "You are not permitted to perform this action"`, which reads like a permissions problem and is not one. If the account is ever upgraded to X Premium, raise the limit in `queue-schema.mjs` (and `check-drafts.mjs`) deliberately.
- `media`: required for Instagram and every X campaign — every real campaign ships `photo` media on both platforms (up to 4 images on X); there is no X-only link-preview lane any more (the 2026-09-05 `appearance:` exception was removed 2026-09-10). Paths are relative to `apps/web/public/social/` on both platforms (that's where they must be committed — the poster fetches them from the live site, so **the media file's PR must be merged and deployed before `scheduledAt`**). Since 2026-08-11 the poster HEAD-checks each media URL before spending a real publish attempt on it (the "deploy-lag preflight" — see below): an item whose media isn't live yet **waits** (no attempt spent, reported as "waiting on deploy") and ships itself on the first run after the deploy lands.
- `mediaKind` — **required on every draft that carries media** (the 2026-08-12 **Taylor-photo standard**, Joey's directive after the era-tile grid + issue #2031). Two living values, one dead one:
  - `"photo"` — a **real photograph of Taylor Swift**, and the tile **must live under `/social/library/photos/`** (path-enforced, so a screenshot can't be laundered as a credited photo — and a `site-screen` may NOT point there, so a real photo can't ship undeclared). **`mediaCredit` is optional (owner, chat, 2026-10-01):** set it when the photographer is known — it must then match the library entry and goes in the caption — and omit it (no field, no credit line, never "unknown") when not; `mediaSource` stays required. Sourced from the repo's own corpus (`supabase/seed/content/**` `moment.photos`, `apps/web/lib/longlive/lenses.ts`). Requires **`photoId`** plus exact matching **`mediaCredit`** (the photographer/agency line — put it in the caption too whenever the platform's length budget allows) and **`mediaSource`**, all bound to the entry in `social/photo-library.json` by `npm run validate:social`; this prevents attribution from drifting after selection. The same binding applies to a launch `site-screen` carousel's Taylor-photo grid tile. Never an AI image; never an unlabeled stand-in (media policy, `docs/decisions.md` 2026-07-09). A `mediaCredit`/`mediaSource` that reads like a rehosted video thumbnail, or a tile under the photo prefix that is absent from the credited inventory, hard-fails — a rehosted YouTube/broadcaster thumbnail is not a "photo" (`docs/decisions.md` 2026-08-15).
  - `"site-screen"` — a deliberate product screenshot for a feature/launch post; must live under `/social/library/`. Prefer a carousel with a Taylor `photo` tile first and the screenshot as slide 2 — the grid should show Taylor.
  - `"reel"` — **built 2026-12-13, switched off.** One item for several platforms (`targets`, no `platform`), so nothing in this section about pairs applies. Fields, slots and switches: `docs/social/reels.md`.
  - `"carousel"` — **built 2026-12-13, switched off.** 5 to 8 drawn slides made from archive stories, one item for Instagram and Facebook, with a slot of its own. `docs/social/carousels.md`.
  - `"story"` — **built 2026-12-13, switched off.** One still for one day, gone after 24 hours. `docs/social/stories.md`.
  - `"video"` — **defined 2026-12-02 (owner decision, issue #7318, `docs/decisions.md`); not postable yet.** Our own silent render of the live site, kept in the video library: `apps/web/public/social/library/video/<id>.mp4`, its poster `<id>.jpg`, and an entry in `social/library/videos.json` (bounds: `VIDEO_BOUNDS` in `scripts/social/lib/video-library.mjs`). A draft requires `videoId` (an entry in that index), exactly one `media` entry (that entry's `.mp4`; never mixed with images), `posterImage` (that entry's poster, which the image checks read and which posts if the video cannot) and exactly one `altText` entry equal to the entry's `description`. It ships to both platforms like every other kind, and a library video posts once. Library videos are made only by `scripts/social/render-site-video.mjs` (workflow `social-video-render.yml`, its own PR; how in `docs/social/pipeline.md`). `social/strategy-params.json` does not list the kind, so `check-drafts.mjs` and `validate-queue.mjs` refuse every video draft until the poster's video paths and the daily offer land. No other kind may point into `/social/library/video/`. Not the dead `"video-thumb"` below: that was someone else's rehosted thumbnail.
  - `"video-thumb"` — **dead, REMOVED 2026-09-10 (kanban t_bac31b1a).** Added 2026-09-05 (#3584) as a rehosted YouTube/broadcaster thumbnail that shipped X-only with no Instagram sibling; that was itself the single-platform exception the pairing rule above already forbids, so the value is no longer schema-recognized at all — a draft declaring it hard-fails like any other unknown `mediaKind`. The appearance-discovery fast lane now sources a real credited `photo` for both platforms instead.
  - `"era-art"` — **dead.** Generic era tiles (`/eras/<id>.png`) hard-fail `check-drafts.mjs` outright, declared or not; the value stays schema-recognized only so historical `posted/` records parse. On 2026-08-06 all 17 posted IG items were era tiles; that is the failure this standard exists to end.
  - Media may not repeat any of the last 10 posted Instagram items' media as a default diversity goal. The credited-photo selector prefers less-used, longer-unseen photos, then safely reuses the least-recently-used credited entry when the inventory is exhausted; this is deliberately a warning rather than a ban so the paired calendar cannot deadlock. `social/photo-library.json` is the durable inventory and `npm run social:select-photo` produces the exact `photoId`, media path, credit, and source fields for a draft.
- `photoId`: required for every new `mediaKind: "photo"` draft. It binds a draft to one `social/photo-library.json` entry; the checker requires its media path, credit, and source to match exactly so attribution cannot drift (an unknown library credit matches a draft with no `mediaCredit`).
- **Blocked photos.** A library entry with `blocked: "<reason>"` can never be posted: it is not offered by the daily pre-compute or `select-photo.mjs`, and a draft bound to it fails `validate:social` with the reason. Use it when a person has looked at the picture and it must not ship (not Taylor Swift, a second copy of another entry, a professional image filed as a fan photo). Block instead of deleting: the library's ids are how the sourcing run knows what it already imported, so a deleted entry comes back. A padded variant must carry the same field. Deleting the field unblocks.
- **Instagram-ready variants (Bots v2 W10).** A library photo outside Instagram's 0.8–1.91 aspect window (portrait fan photos, wide stage grabs) has a sibling entry `<id>-ig45` (padded onto 1080x1350) or `<id>-ig191` (padded onto 1080x566): the original, uncropped and unaltered, centred over a blurred, darkened copy of itself, JPEG ≤ 1 MB, same credit/source/alt/tags, plus `variantOf: <original id>`. Generate with `node scripts/social/make-ig-variants.mjs` (dry run; `--write` applies; idempotent; animated GIFs are skipped). `select-photo.mjs` and the daily pre-compute offer the variant, never the out-of-window original, and print `xOriginal` so the X half may bind to the original instead (X has no aspect gate; the IG half must use the variant). **Original + variant are ONE photo for reuse (L001):** shipping or queueing either makes the other a repeat, except across the IG and X halves of the same campaign.
- `photoEra`: **required for a `mediaKind: "photo"` draft in a THEMED campaign family; optional otherwise** (2026-09-10, kanban t_75ec7106 — the 2026-09-09 reputation/snake X post that shipped a Lover-era tour photo, docs/decisions.md; requirement tightened in PR #4062 review round 4, Fable ruling). Names the draft's target era/theme (a `social/photo-library.json` tag, e.g. `"reputation"`) — set it whenever the post IS about a specific era. **`thread:easter-eggs:*` and `heartbeat:era-deep-cut:*` campaigns are hard-required to set it** (`scripts/social/lib/queue-schema.mjs`'s `THEMED_CAMPAIGN_PREFIXES`) — those families are inherently about one specific era (an easter-eggs/thread post keyed to a lens/egg node's `eraId`, `heartbeat:era-deep-cut:<era>-*`), so shipping without declaring the era is exactly the original bug's shape and is now a hard CI failure on its own, before the tag-mismatch check even runs. `validatePhotoInventoryBinding`/`check-drafts.mjs` then require the bound `photoId`'s `tags` to include it — a themed draft whose photo doesn't match its own declared era is a hard CI failure, not a warning. Get a matching photo with `npm run social:select-photo -- --era <tag>` (also accepts `--era=<tag>`), which prints the exact `photoId`/`media`/`mediaCredit`/`mediaSource`/`photoEra` fields to copy in, and **hard-fails loudly if no photo is tagged for that era** — that is the correct outcome (delay the draft and add inventory), never a silent fallback to an unrelated era's photo. Leave `photoEra` unset only for a non-themed campaign with no single target era (a launch/mood/merch post, a cross-era roundup). **Known gap (tracked, not yet built):** `THEMED_CAMPAIGN_PREFIXES` is a static campaign-family list, not automatic derivation from the lens/egg content data (`packages/experience/src/lenses.ts`) — the validators can't see content data today, so a themed campaign OUTSIDE the two listed prefixes could still ship without a `photoEra` check. Widen `THEMED_CAMPAIGN_PREFIXES` if a new themed family is added, or file the "wire lens/egg eraId into the queue validators" follow-up to close the gap for good.
- `critique`: **required on every queue item** (Tree Overhaul T2, self-critique before queueing — docs/specs/tree-overhaul/t2-self-critique.md). `{ v: 1, scores: { onStrategy, onVoice, specific, mediaEarnsItsPlace, notEmbarrassed }, total, rationale, rulesChecked, revision }` — all five `scores` are integers 1-5, `total` must equal their sum (computed and compared, never trusted), `rationale` is the two-sentence pitch a founder reads as the first paragraph of the brief (≤320 characters — no sentence-count heuristic, since "22 Oct.", "vs." and "No. 1" would misfire one), `rulesChecked` is a lessons-ledger rule-id array (`[]` until T5 ships), and `revision` is `1` or `2` (how many scoring attempts it took). **Queueable requires every dimension ≥3, `total` ≥18 (of 25), and `notEmbarrassed` ≥4 specifically** — that floor is independent of the total and cannot be traded off against the other four. Enforced by both `queue-schema.mjs`'s `validateQueueItem` (CI backstop) and `check-drafts.mjs`'s `checkCritique` (PR-time gate), so a below-threshold draft can't reach `main` via either path. `critique` is **not** in `contentHashPayload` and is written once, at draft time, never updated — not by an ✏️, not by anything, so an edit can't force a re-score of the founder's own words and the Monday calibration always compares Tree's score to the draft it actually wrote. **T6 fast lane (`lane: "merch"`/`"appearance"`):** `v: 2` instead, with one extra dimension — `{ v: 2, scores: { onStrategy, onVoice, specific, mediaEarnsItsPlace, notEmbarrassed, timely }, total, rationale, rulesChecked, revision }`. **Queueable requires every dimension ≥3, `total` ≥21 (of 30), `notEmbarrassed` ≥4, AND `timely` ≥4** — `timely` is a hard gate independent of the total, same shape as `notEmbarrassed`'s, because a fast-lane post displaces a planned slot rather than adding one: a post that isn't genuinely time-sensitive (`timely` scores 1 "would read the same next month" through 5 "news today, stale in two days") has no claim on someone else's slot. `validateQueueItem`/`findCritiqueIssues` select which rubric applies by `lane` alone; every other lane keeps the five-dimension `v: 1` rubric above unchanged.
- `scheduledAt`: **this is what ships the post — and it is also the "all at once" signal.** A draft only reaches `queue/` on `main` at all once it carries a signed stamp — since 2026-10-09 minted for IG/X by `social-tree-approve.yml` (before that, by `social-approval-poll.yml` on a founder ✅, the B1 approval gate below); once it's there, this timestamp passing is what the next poster run acts on, subject only to the caps, the guards below, and `SOCIAL_FREEZE`. **A campaign's two siblings must carry the SAME `scheduledAt` (or one within a few minutes of the other)** — `check-drafts.mjs`'s simultaneous-pair check (2026-09-10, kanban t_bac31b1a) hard-fails a pair scheduled hours apart, which used to be common (e.g. one item at 15:00Z, its sibling at 23:00Z the same day, or even the day before). Choose it deliberately and never backdate.
- `approval`: **(2026-10-09: IG/X items are now stamped by `social-tree-approve.yml` as a signed v4 `tree-auto` stamp, no ✅; the text below is the B1 reaction-stamp it replaced.) The B1 approval gate (2026-09-11, superseding A2's merge-keyed v1 stamp — docs/social/RULINGS-SOCIAL-2.md).** Written ONLY by `social-approval-poll.yml` (`scripts/social/social-approval-poll.mjs` + `scripts/social/stamp-approval.mjs`'s `stampFiles`), reacting to the owner's own ✅ on the Discord brief — never by a drafter, never by a merge, never by `post-queue.mjs` itself. `by` must be a `discord:<snowflake>` identity in the hardcoded `scripts/social/lib/approvers.mjs` list (a GitHub login is refused before the approvers check even runs); `contentHash` covers `platform`/`body`/`media`/`altText`/`scheduledAt`/`campaign` (see `lib/queue.mjs`'s `contentHash`) so editing any of those after the stamp voids it; `sig` is an HMAC-SHA256 over the stamp under `SOCIAL_APPROVAL_KEY` (an environment secret restricted to `main`) — a hand-written or copied-from-elsewhere `approval` object fails signature verification and is inert at the poster. `post-queue.mjs` publishes **only** an item whose `approval.ok` (`lib/queue.mjs`'s `approvalStatus`, called WITH the key) is true; everything else is a loud `unapproved` outcome that spends no attempt, reddens past 24h overdue, and retires to `social/failed/` at 48h — same ladder as `skipped`/`waiting`. A v1 (unsigned) stamp is malformed under v2 — nothing from before 2026-09-11 grandfathers, by construction. Since 2026-09-12 the poll mints **v3** stamps whose signed payload also carries `sha`, the PR head commit the poll validated the content at (`docs/decisions.md` 2026-09-12): the poll merges a PR only when every queue file's stamp is clean since that commit (`git diff approval.sha <head>` touches nothing but validly-stamped or deleted `social/queue/**.json` files, and the file itself changed only in `approval`/`body`/`edit`) — otherwise it posts one notice per PR per 24h naming the offending paths, and a fresh ✅ on the newest brief re-mints. The poll listens on **every** Discord message that names a PR, at any head SHA (a ❌ anywhere wins); `approval.message` is audit-only. Merging a `social-draft` PR yourself does NOT approve it; it kills the draft (the poll job only ever stamps and merges an OPEN PR).
- `edit`: **present only after a founder's ✏️ (Tree Overhaul S3 — docs/specs/tree-overhaul/s3-reason-protocol.md).** React ✏️ on a draft's brief message, then reply with the caption you want instead — `social-approval-poll.mjs` swaps it into `body` verbatim, records `{ by, at, message, reply, fromBody }` here (`by`/`message`/`reply` are the replying founder, the brief message the ✏️ sat on and the reply that carried the caption — audit-only, like `approval.message`; `fromBody` is what `body` was before; `at` equals `approval.at`, which is how the ledger tells an edit stamp from a plain approve), re-runs `check-drafts.mjs` on the edited item, and only then stamps — one commit, not two, so an edited-but-unstamped body can never land. `edit` sits deliberately **outside** `contentHashPayload`, so adding it cannot itself void a stamp; `body` *is* in the payload, so the edit is written before stamping and the resulting `contentHash` covers the founder's own words. A caption that fails `check-drafts.mjs` is never written at all — the file stays exactly as it was, and the channel gets a message naming the failing check instead.
- `altText`: **required whenever `media` is non-empty**, one non-empty descriptive string per image, same length/order as `media`, each ≤1000 chars (X's alt-text limit) and never equal to `body`. Sent to X via `media/metadata/create`, Instagram via the `alt_text` field on `/media` (Graph API v25.0, added 2025-03-24 — verified live against the current Graph API reference), Facebook via `alt_text_custom`. A Taylor-photo tile's alt text is written ONCE in `social/photo-library.json`'s `alt` field (the photo never changes per post) and the draft's `altText[i]` at that tile's index must match it exactly — `npm run social:select-photo` prints it to copy in. That library `alt` must describe the picture (who, doing what, where, what she is wearing or playing): `validate:social` fails a title standing in for it — a file name, news headline, post title, importer placeholder, pasted page description, or one caption shared by different photographs (`scripts/social/lib/alt-text-quality.mjs`) — except for the shrink-only legacy ids in `scripts/social/lib/alt-text-ratchet.mjs`, and `concert-photo-sourcing.yml` drops such candidates before its per-run cap.
- `campaign`: **story-unique** (e.g. `on-this-day:red-announcement-wanegbt`), shared ONLY between the IG/X siblings covering the same story. Used by `check-drafts.mjs`'s cross-post-copy check to find an X draft's IG sibling, by the simultaneous-pair check to find the sibling's `scheduledAt`, and by the poster's idempotency check (`findPostedDuplicate`), which treats same platform + same campaign as an already-posted duplicate. A thematic bucket value reused across stories (`heartbeat:on-this-day` on five different posts) therefore false-skips every post in the bucket after its first one lands, and the 48h rule then retires them to `failed/` — found and fixed queue-wide on 2026-08-12. There is no campaign-family exception to the pairing rule any more — the 2026-09-05 `appearance:<videoId>` exemption (#3584) was removed 2026-09-10 (kanban t_bac31b1a).
- `why`: the human-readable "why this, why now" audit trail. It does not
  change routing — there is no pairing escape hatch of any kind (removed
  2026-08-26; a `Single-platform exception:` marker here does nothing now).
- `failureReason`: written by the poster (never by a drafter) when an item lands in `failed/` — a human-readable explanation, distinct from `lastError` (the short API error text), covering the 48h-stale case too where there may never have been an API error at all.
- `failedAt`, `attempts`, `lastError` on a `failed/` record: stamped by the poster when it moves an item there (`withFailureMetadata` in `scripts/social/lib/queue.mjs`). `failedAt` is the ISO time of the move; `attempts` is `0` when no platform call was ever made (stale, invalid `scheduledAt`); `lastError` is capped at 200 characters. `lastError` and `failureReason` are both redacted: no URLs, `Bearer` values, `oauth_*` parameters or token/secret/key/signature values. A retry's `lastError` written back into a `queue/` file gets the same redaction and cap (`sanitizeLastError`), since queue files reach `main` too.

The deterministic `content.social-post-missing` checker scans every unique
`campaign` across both `social/queue/` and `social/posted/`. A campaign without
both X and Instagram produces a P2 finding, unconditionally — there is no
exception marker that suppresses it. `social/failed/` does not satisfy the
rule: a failed item neither reached the audience nor remains queued to do so.
Historical findings are surfaced for review rather than backfilled
automatically.

## Feedback ledger (`social/feedback/<ISO-week>.jsonl`)

Every reaction `social-approval-poll.mjs` resolves — ✅, ✏️, or ❌ — is
appended as one line to `social/feedback/<ISO-week>.jsonl` (ISO-8601 week,
UTC, e.g. `2026-W38.jsonl`): `ts`, `pr`, `file`, `platform`, `campaign`,
`pillar` (the campaign *family*, derived — never hand-written; an
unrecognised `campaign` prefix logs a `::warning::` and sets it `null`),
`action` (`"approve" | "edit" | "reject" | "skip"` — `skip` is the Reddit ⏭️,
no reason asked; `"revoke"` is reserved for Wave 5), Reddit prompt rows
(S6) carry `pr: null` and `file: "reddit:<postId>"` from the prompt's
`ref: reddit · <postId>` line, `reason` (the founder's reply verbatim; `"none given"` for
a bare ❌ with no reply; `null` for a frictionless ✅), `originalBody`/`editedBody`, `approver`, `messageId`, and
`replyId`. Rows are never edited or deleted — a reversal is a new row.
Frictionless ✅s are logged too, with `reason: null`: they're the
denominator for any edit-rate/approval-rate metric, not just the failures.
Rows are **derived from state on every poll run**, not only from what a
run happened to do (`docs/decisions.md` 2026-09-12): every valid stamp on a
PR's head is an `approve` row — or an `edit` row when `edit.at ===
approval.at`, never both for one stamp — with `ts = approval.at`, and every
❌+reason whose file is gone from the head is a `reject` row; each row
dedupes on `(pr, file, messageId, action)` against every week file on the
branch, so a ledger push that fails is recovered on the next run.

**Lives on the unprotected `social-ledger` branch, not `main` and not the
draft's own PR branch** — same pattern `social-poster.yml` established for
issue #2040 (`main` is branch-protected, and a rejected PR's branch gets
deleted). The poll script pushes directly, no PR, and fails the run loudly
on a non-fast-forward rather than retrying silently; a periodic fold-back PR
into `main` (`.github/workflows/social-approval-poll.yml`) is for human
visibility only — nothing's correctness depends on it merging. A reader
(a weekly scorecard, a distillation run) overlays `social-ledger`'s
`social/feedback/` onto its own checkout before reading, exactly as
`social-poster.yml` already does for `social/posted`/`social/failed`.

## Strategy ownership and taste parameters (S2, 2026-10-01)

The owner owns `docs/social/guardrails.md` and nothing else here; Tree (execution/format) and Marjorie (growth goals) own the strategy and its taste thresholds (`docs/decisions.md` 2026-10-01). `social/strategy-params.json` holds the thresholds `check-drafts.mjs` reads — allowed `mediaKind`s, photo-reuse scope/window, the pairing default and simultaneous window, opener/hook windows, cross-post similarity, the X warn threshold, photo-mix, screenshot rules, and `lessons.autoCodify`. Tree edits it by PR with a `why` (evidence) in each section it changes; a missing file or field falls back to the pre-S2 values. Guardrail checks — rights/source, X's 280 weighted limit, Instagram's image + aspect rules, the story-unique `campaign`, the approval stamp — are hard-coded and have no parameter. Two optional additions to the queue schema: `mediaKind: "card"` (a committed PNG under `/social/library/cards/` rendered from the site's `/api/share-card` by `scripts/social/fetch-share-card.mjs`; requires `cardUrl` and `mediaCredit: "Long Live"`; `lib/queue-schema.mjs` must list `card` in `MEDIA_KINDS` before `validate-queue.mjs` accepts it) and `experiment: { hypothesis, variant, metric }` (a labelled experiment; Marjorie judges it weekly).

## Draft-time checks (`scripts/social/check-drafts.mjs`)

Run automatically by `.github/workflows/auto-merge-content.yml` whenever a PR changes `social/queue/**.json` — a failing draft just leaves the PR for a human (same fail-safe direction as the rest of that workflow), it doesn't block anything else. Run by hand any time with `node scripts/social/check-drafts.mjs` (checks every file currently in `queue/`) or `node scripts/social/check-drafts.mjs <file>...` (just those files — same idea CI uses via `--manifest <path>`, a JSON array file, so a filename with a space never gets silently split by the shell). **A file explicitly requested but not found under `queue/` is a hard failure (exit 1), not a warning** — this never silently reports "all clear" on a possibly-broken file list.

Eight rule families, in order (later ones assume earlier ones passed):
- **Schema** — `body` must be a non-empty string, `platform` must be `x`/`instagram`, `scheduledAt` must parse to a real date. A schema failure skips every other rule for that item (they all assume well-formed input) and reports only the schema finding.
- **Voice** — reuses `scripts/content-engine/checkers/voice.mjs`'s surname-overuse, ai-tell, and wire-attribution rules against the draft's `body`.
- **Openers** — bans a body that opens with "did you know" (case-insensitive, word-boundary matched, and normalized past any leading emoji/quote/punctuation) outright, and flags a draft whose first 6 words match the opening of anything posted in the last 14 days or any other current queue item (formula detection). Instagram drafts also carry a **first-word diversity cap** (#6747): a draft whose single opening word already opened more than `openers.firstWordMaxRepeats` (2) of the last `openers.firstWordWindow` (7) posted Instagram items fails, naming the word and the count. That is the standing answer to stem-by-stem banning — `did you know`, then `okay`/`ok`, then `i cannot stop`/`i will never`/`i did not expect` were one formula moving one word over, and each cleared the 6-word rule because words 2–6 differ.
- **Campaign pair** — enforces the hard pairing rule above on the merge
  path (added 2026-08-26, made unconditional later the same day). A draft
  whose `campaign` has no sibling on the other platform in `social/queue/`
  or `social/posted/` fails, so its PR does not auto-merge — no exception,
  however genuinely worded. A draft with no `campaign` at all fails too —
  nothing can be paired to it. This gate exists because the rule spent its
  first day as prose plus an advisory `content.social-post-missing` P2
  finding and nothing on the merge path enforced it: on 2026-08-26 all five
  posts that shipped were `platform: "x"`, Instagram got nothing, and both of
  that day's drafts carried a `Single-platform exception:` citing a dropped
  IG slot. The gate briefly honored a well-worded format-incompatibility
  exception while rejecting scheduling pretexts; Joey closed that carve-out
  the same day too ("Always an IG copy. Always.") once it became clear the
  marker itself was the drafting lane's escape hatch of choice. A second,
  narrower `appearance:`-family exemption (2026-09-05, #3584) reopened
  exactly this hole for one lane; it was removed 2026-09-10 (kanban
  t_bac31b1a) — there is no campaign-family exception left, of any kind.
- **Simultaneous pair** (`checkSimultaneousPair`, added 2026-09-10, kanban
  t_bac31b1a) — "all at once" means literally that: when both of a
  campaign's siblings are in `social/queue/`, their `scheduledAt` values
  must fall within `SIMULTANEOUS_WINDOW_MS` (5 minutes) of each other.
  Real queue history had X post at 15:00–22:00Z and its Instagram sibling
  ship hours later the same day (or even the day before) — that shipped
  the story to each platform's audience at a different moment, not "all
  together." A sibling that has already posted is out of scope (it can't be
  rescheduled); this only fires while both items are still drafts.
- **Cross-post copy** — an X draft whose `body` is more than 80% similar (word-overlap coefficient, not Jaccard — see the script for why) to its Instagram sibling's `body` fails. Siblings are matched by shared `campaign`; when an X draft has no `campaign`, this falls back to the closest same-day Instagram item — a near-duplicate still fails, and even a merely-plausible-looking pair gets a "you probably meant to tag these" nudge. Near-identical siblings are what triggers X's duplicate-content 403s.
- **Media** — Instagram and X drafts both need image media (no X-only link-preview lane remains); every media path must be a `.png`/`.jpg`/`.jpeg` and exist under `apps/web/public/`; every `"photo"` additionally requires a mandatory, exact `photoId`/path/credit/source inventory binding; era tiles fail outright. The selector prefers diversity but permits credited reuse, so a finite inventory cannot deadlock the calendar.
- **Critique** (`checkCritique`, Tree Overhaul T2) — re-checks the `critique` rubric/threshold above (missing/malformed `critique`, a dimension below its floor, a `total` under 18) as a PR-time gate, sharing `queue-schema.mjs`'s `findCritiqueIssues` rather than a second implementation, so the two gates can never drift on the numbers. A failure names the dimension and its score, e.g. `critique.notEmbarrassed is 3, needs 4`.
- **Fast-lane displacement** (`checkFastLaneDisplacement`, Tree Overhaul T6) — a `lane: "merch"`/`"appearance"` item may not share a `platform` + UTC day with a `lane: "calendar"` item anywhere in `social/queue/`: a fast-lane post takes its beat's slot rather than adding to it, so the two can never coexist same platform, same day. Fires from either side of the collision. This is a CI backstop for the daily-draft prompt's own displacement step (`docs/agents/runner-prompts/tree-daily-draft.md`), not the mechanism that performs it.

## Post-time guards (`scripts/social/lib/queue.mjs`, `post-queue.mjs`)

Per due item, in this order:
1. **48h staleness check, first, with one exception.** Any item still due and unposted more than 48h after its clock starts moves straight to `social/failed/` with a `failureReason` — regardless of whether it would be postable right now. The exception: a `posted/` record with the item's exact file name that is still its duplicate (same platform, and same campaign or body) means it already went live and only the fold-back is stuck, so it falls through to the idempotency skip and stays queued. A same-named file edited and re-approved since it posted is no longer a duplicate, so it is retired, never posted. **The clock differs by approval state (2026-09-11):** a stamped item (past the B1 approval gate) is measured from `approval.at` — the founder's own approval is when a human actually acted, so that's when the 48h starts, not the drafting/scheduling timestamp (`lib/queue.mjs`'s `isStaleApproved`). An unstamped item is unchanged, measured from `scheduledAt`/queue time (`isStaleDue`) — there is no reachable "unstamped, but its originating PR is still open" state to except from this: under the current merge-then-stamp flow (`social-approval-poll.mjs` stamps a PR's queue file BEFORE merging it), any file `post-queue.mjs` can see on `main` already came from a closed PR. This is what stops a guard/preflight skip from becoming a silent, permanent deadlock (exactly what happened to `2026-08-09-august-augustine-ig.json`, stuck re-skipping every 30 min for 2 days because the era-art guard's window only advanced when a new Instagram post landed) — a 3-day-stale item never quietly ships just because it happened to clear on the run that finally checked it. The exception landed on 2026-10-15 (#5857); the three false `social/failed/` records written before it (the 09-12 `shop-the-look-announce` pair and `2026-10-11-speaknow-million-week-ig.json`, all three already live with a `platformPostId`) were deleted in #6110, and `validate:social` now fails the `build` check if any file name is in more than one of `social/queue|posted|failed` — one item, one state.
2. **Idempotency check** — is there already a `social/posted/` record with the same platform and (`campaign` or an identical `body`)? If so, skip loudly rather than repost. This mitigates the real 2026-07-17 triple-post incident: the queue → posted state-commit PR (see `social-poster.yml`) can itself fail to land even after a genuine successful post, leaving the item still sitting in `social/queue/` for a later run to find.
3. **Era-art guard** (`eraArtGuardReason`) — undeclared or recently-repeated era art (see `mediaKind` above) — plus a same-run media dedupe, so two items posting in the same run can't reuse each other's media before `social/posted/` would even reflect it.
4. **Deploy-lag preflight** — HEAD-checks (falling back to a ranged GET if a host rejects HEAD, and requiring an image content-type) every media URL before an IG or X-with-media publish; unreachable media records the item as **`waiting`** (reported as "waiting on deploy", no attempt spent) rather than wasting a retry on a 404 — it ships itself on the first run after the deploy lands. For Instagram, the publish itself also polls each media container to `FINISHED` before calling `/media_publish` (`lib/ig-container.mjs`, issue #1897) — publishing a container Meta hasn't finished processing is what produced the 9007/2207027 "media not ready" failure, and retries can't fix it because every attempt rebuilds a fresh container and re-loses the same race.

None of 2-4 burn one of the item's 3 retry attempts, and none of them consume a per-run posting slot — **only an item that clears all four checks and is actually attempted counts against `MAX_POSTS_PER_RUN` (1 since 2026-08-26, was 5)**, so a run that selects several due-but-blocked items can't starve a later, immediately-postable item of its turn.

**Pacing (2026-08-26).** `MAX_POSTS_PER_RUN` is **1**, which makes the
30-minute run interval itself the floor on spacing between two live posts.
`scheduledAt` is the only other spacing signal in this pipeline and it stops
meaning anything the moment a batch of items lands already overdue — which is
exactly what happened on 2026-08-26T09:41Z, when four appearance-discovery X
drafts (all scheduled within 3.6 seconds of each other, all ~11h overdue by
the time their PR merged) published in a single run, 1.2 seconds apart on the
live timeline. A cap of 1 drains a backlog at one post per half hour instead
of as a burst. It is a pacing floor, not the volume policy —
`MAX_POSTS_PER_PLATFORM_PER_DAY` (**1** planned post, since 2026-08-26, issue #3373 — was
10) plus `MAX_NEWS_POSTS_PER_PLATFORM_PER_DAY` (**1** news extra, `extraSlot: "news"`,
2026-12-04, #7433) is what bounds a day; a run posts one item or one pair. "Day" is a UTC calendar day, measured from the
`postedAt` of `social/posted/` records (`countPostedToday`/`utcDateOnly`),
not a rolling 24h window. Combined with mandatory X+Instagram pairing above,
the real ceiling is one planned campaign plus at most one news-extra campaign
(each an X post plus its Instagram sibling) per platform per UTC calendar day.

Two more failure-time behaviors: a platform missing required credentials aborts the **entire run** before touching any item (no attempts burned on a problem no retry fixes), and a transport-level failure at the actual publish moment (request sent, response never received) is recorded as `lastError: "ambiguous"` and is **never auto-retried** — retrying one is indistinguishable from manufacturing a duplicate, which is exactly the 2026-07-17 incident's mechanism.

## IG media audit (`scripts/social/list-media.mjs`, `.github/workflows/social-audit.yml`)

Manual-only (`workflow_dispatch`), never scheduled. Lists every post actually live on the linked Instagram account (not just what `social/posted/` claims — a human can delete a post in the app, which this repo never learns about) and flags likely duplicates by caption. Opens or refreshes a single "IG media audit" issue with the report. Instagram's Content Publishing API cannot delete published media at all (see `scripts/social/delete-media.mjs`'s header) — any flagged duplicate needs a founder to remove it by hand in the app.

## The crisis stop

Set the repo variable `SOCIAL_FREEZE` to `true` (Settings → Secrets and variables → Actions → Variables) and the very next run — at most 30 minutes — does nothing at all, queue untouched. Unset it (or set to empty) to resume. It must be the **repository** variable, the one `scripts/ops/set-switch.mjs` sets. One set on the `social` environment or the organisation is seen when a run starts, but not by the check right before a reel, carousel or story goes out.
