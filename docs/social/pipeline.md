# Social posting pipeline — mechanics and incident history

Engineering mechanics and incident history for the social posting pipeline,
moved out of the charter (`docs/agents/tree.md`, linked from its "Mission +
scope" area) so the charter stays something a founder actually finishes
reading (Tree Overhaul T1, 2026-09-12 — `docs/agents/growth.md` folded into
Tree; this file holds what moved out as history/mechanics rather than
charter). Nothing here is a rule Tree must follow going forward — those live
in `docs/agents/tree.md`'s Hard invariants; this is how the pipeline works
and what has broken before.

## The automated posting pipeline (built 2026-07-17, issue #738)

`social/queue/**.json` → `.github/workflows/social-poster.yml` (runs every
30 min; cadence is driven by the 5-minute clock, `scripts/ops/clock-dispatch.mjs`
+ `clock-table.json`, which dispatches it and `social-approval-poll.yml` when
their newest run is older than 28 / 14 min — GitHub's own cron is only the
backup, since it delivers a fraction of its fires) → `scripts/social/post-queue.mjs`, which posts to X and Instagram
and files each item under `social/posted/` (success) or `social/failed/`
(3 failed attempts). Full schema and the founder crisis-stop switch
(`SOCIAL_FREEZE` repo variable — instant halt, no PR needed) are documented
in `social/README.md`. Agents can engage the freeze themselves
(`node scripts/ops/set-switch.mjs SOCIAL_FREEZE true --reason "..."`, logged
in `docs/ops/switch-ledger.md`); the wrapper refuses any other value, so only
the founder lifts it (founder decision 2026-10-06). As of 2026-10-09 (owner decision), reaching `social/queue/` on `main`
for IG/X goes through `social-tree-approve.yml`, which Tree dispatches with
his draft PR number (it requires the dispatcher, the PR author and every commit author to be a committed Tree identity, refuses under `SOCIAL_FREEZE`, refuses a `scheduledAt` more than 48h ahead, allows only `social/queue/*.json` plus referenced `.png/.jpg/.jpeg` files of 1.5MB or less, runs the trusted
`check-drafts`, mints a signed v4 `tree-auto` stamp and merges (removing the stamp if a run fails); before that
date it required a founder's ✅ reaction, which now remains only as a manual override). Since 2026-12-17 (owner
decision, `docs/decisions.md`) the stamp is kind `peer-review` and is minted only after the Opus peer review passes —
see "Peer review instead of the owner's ✅" below. `social-poster.yml` stays
clock-dispatched and is never dispatched by an agent. From there,
`isDue` still just checks `scheduledAt`, so an approved item posts when its
`scheduledAt` arrives with no further per-item check. `approvedBy`/
`approvedAt` are written automatically by the poster as an audit trail
(not hand-set by a drafter) via a GitHub API lookup (`merged_by`/
`merged_at` on the commit's associated PR) — local git metadata can't
identify who clicked Merge on a GitHub squash merge, so this deliberately
isn't a `git log` field; see `social/README.md`'s note and `DEBUG.md`.
Either way, not something the poster blocks on. What still bounds posting
is all code, not trust: per-run and daily
per-platform caps in `scripts/social/lib/queue.mjs` (changing them is a
normal reviewed code change), the `SOCIAL_FREEZE` repo variable, and the
`social/posted/` dedupe ledger. As of 2026-08-25 (issue #2040) that ledger's
correctness no longer depends on any PR merging: the workflow pushes
directly to an unprotected `social-ledger` branch (no PR, no required
check) immediately after posting, and reads the union of that branch and
`main` before every run, so a stuck fold-back PR into `main` is a
visibility problem now, not a duplicate-post risk. `social-poster.yml`'s
own header comment is the fullest account of the mechanics.

**What this still means for the drafting run.** No founder reads IG/X captions before
they ship (owner decisions 2026-10-09, 2026-12-17 and 2026-12-21): the gates are the
desk's own judgment, `check-drafts`, and the independent judge's peer review. That review
checks duplicates, engagement and voice for every piece, and the facts only of a claim or
a hand-made reel (the strict bar, below). The
#36/Clownbot blocklist, the sourcing standard, and the "never invent a stat,
quote, or trend" rule are still things only the desk reliably catches; don't
draft assuming anyone will fact-check for you. Draft accordingly.

**How the independent judge starts (2026-12-02, #7355).** `social-draft-judge.yml`
scores every changed caption and signs a `critique.judge` record; without it
`social-tree-approve.yml` refuses the draft. It has two entry points: the
`pull_request_target` event on a `tree/draft/*` PR, and a `workflow_dispatch` on
`main` with input `pr`. GitHub stopped starting `pull_request_target` runs on this
public repo on 2026-12-02 (observed on `auto-merge-content.yml` from 22:46 UTC;
inferred for the judge, which has had no pull request event since), so `social-judge-sweep.yml` (5-minute clock,
`clock-table.json`, 14-minute gap) dispatches the judge for any open draft that
still needs it, at most 3 per sweep. Both paths go through one `resolve` job
(`scripts/social/judge-target.mjs`: open, base `main`, same-repo head,
`tree/draft/*` ref, Tree PR author and commit authors, and for a dispatch a
triggering actor of `sffan15-sys` or `github-actions[bot]`); the judge then
fails, rather than judges, a head that moved after `resolve` checked it. A draft is judged
once: the sweep skips a PR whose head is the judge's or the stamp's own commit,
whose changed queue files already carry a judge record for their current body,
or that has a judge run for this PR newer than its head commit (a dispatch the
judge's `run-name` titles `social-draft-judge pr=<N>`, or a
`pull_request_target` run on its head branch; a `pull_request_target`
`startup_failure`, calibration runs and other PRs' runs never count, while a
dispatch that fails to start counts as a failed attempt) that is still running or succeeded. One
failed, cancelled or timed-out run gets one retry; never more than two judge
runs per head commit. The bar, the keys and who may approve did not change.
The sweep also adds the `social-draft` label (#7394) to each such draft that changes a queue file and lacks it,
before any dispatch and whatever the judge outcome; `social-approval-notify.yml` still labels when its trigger can start.

**A fork's PR is outside this pipeline (2026-12-23 security sweep).** The repo is public and `pull_request_target`
starts for anyone's fork with no approval. `social-approval-notify.yml` therefore sends an approval message (and adds
the `social-draft` label) only for a PR whose head is in this repository, in both the per-PR job and the daily digest;
`social-approval-poll.mjs` reads `isCrossRepository` and acts on no reaction to a fork's PR (no checkout, stamp, push,
close or merge), because its pushes go to `origin` under the PR's own branch name with the owner's token. The judge
(`judge-target.mjs`) and `social-tree-approve` (`tree-approve-gate.mjs`) already refused forks. Pinned by
`scripts/social/social-approval-fork-guard.test.ts`; the rule for every workflow is `scripts/check-workflow-security.mjs`.

Live once these exist (founder TX, issue #738): an X (Twitter) developer
App on `@longlivetscom` with Read+Write permissions → repo secrets
`X_API_KEY`, `X_API_KEY_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_TOKEN_SECRET`;
and a Meta Graph API long-lived token + the linked IG account's numeric ID →
repo secrets `IG_ACCESS_TOKEN`, `IG_BUSINESS_ACCOUNT_ID`. X posts can carry
images too (as of 2026-08-11, WS1+WS5 — up to 4, uploaded via the v1.1 media
endpoint in `scripts/social/lib/platforms.mjs`).

**Reels (2026-12-13) are a separate path: one item for Instagram, Facebook,
TikTok and YouTube Shorts ([`youtube.md`](youtube.md), from 2026-12-20, uploaded by us
through the YouTube Data API, off until the channel is signed in; private until Google's audit passes), with our own music, its own daily slot and its own records. Its
switches: [`switching-on.md`](switching-on.md); its rules: [`reels.md`](reels.md).** A posted reel is not a photo post: it
does not use the photo slot, count in a pair or get the Facebook cross-post below.

**Carousels of archive stories (2026-12-13) use the same path with a slot of their
own: [`carousels.md`](carousels.md). So do daily stories,
gone after 24 hours: [`stories.md`](stories.md).**

**Silent library video (owner decision 2026-12-02, `docs/decisions.md`, issue #7318): allowed
on Instagram and X; the poster can send one, nothing can queue one yet.** The rules: only our own silent render of
the live site, never downloaded or re-uploaded official or broadcast footage
and never music; a video is a library asset
(`apps/web/public/social/library/video/<id>.mp4` plus its poster `<id>.jpg`,
indexed in `social/library/videos.json`) that a draft references by `videoId`;
the poster posts as a photo if the video cannot; the judge, the signed stamp,
the caps (1 per run, 1 planned + at most 1 news per platform per day, 48h staleness) and `SOCIAL_FREEZE`
apply unchanged; `SOCIAL_VIDEO_ENABLED` is the kill switch. What exists today
is slices 1 to 3: the `video` media kind, the index and the gates
(`scripts/social/lib/video-item.mjs`, `lib/video-library.mjs`), the renderer
and the poster's send paths below. `social/strategy-params.json` does not list
the kind, so `check-drafts.mjs` and `validate-queue.mjs` refuse every video
draft. Nothing offers a video until slice 4 lands (the offer in Tree's daily
inputs).

**How a library video is made.** `scripts/social/render-site-video.mjs` is the
only thing that adds one, and it posts nothing. For each site item id (the value
after `?item=`) it opens the moment's sheet on `https://www.longlivets.com` in
Playwright's chromium at a 9:16 phone viewport (432x768 CSS, captured at
1080x1920), through the same page-opening helper `capture-screens.mjs` uses,
waits until the sheet is up and its lead image has loaded, then steps the sheet
through a timeline one screenshot per frame: 2.5 s on the lead image and
headline, one slow eased scroll, a hold of at least 2 s, 8 to 10 s in all. The
scroll ends where the first in-body picture (a video thumbnail or second photo)
is whole in the frame with only its caption and the first lines of text under
it, never more than one screen down, and is pulled back until pictures cover at
least 30% of the final frame's height; with no in-body picture that keeps the
lead image in view. A video never ends on a text-only frame, and a sheet whose
opening frame is under 30% picture is refused. The picture is content only: the
sheet's own row of round controls (home, favourite, share, save, close) is
hidden for the capture through the same injected style as the
`data-social-hide` widgets (`SHEET_CHROME_SELECTORS`; the site is not
changed), and the render fails if a control, a pinned bar or anything outside
the sheet is still over the opening or final frame. It never clicks, so a
YouTube player on the sheet is never played. ffmpeg encodes the
frames to a silent 720x1280 H.264 mp4 (yuv420p, 30 fps, moov atom first, no edit
list, no audio stream); 720x1280 because X's upload limits stop at 1280x1024
and name it as the portrait size. ffprobe then gates the file against
`VIDEO_BOUNDS` and the render is thrown away with a specific message if it is
outside them, if a sampled frame is blank, or if the poster fails the image
rules. The poster is the settled first frame, cropped from the top to 1080x1350
(inside Instagram's image window, under the 1.5MB social image cap). Output:
`apps/web/public/social/library/video/<videoId>.mp4` and `<videoId>.jpg`, and
the entry in `social/library/videos.json`; `videoId` is
`<itemId>-r<RENDERER_VERSION>` and `description` (the alt text) is one sentence
built from the sheet's own headline. A re-run for an item that already has a
video at the current renderer version does nothing unless `--force`; bump
`RENDERER_VERSION` in `lib/video-render.mjs` when the capture or the encode
changes what a video looks like. `--out-dir <elsewhere>` is a trial render
that leaves the index alone. It needs ffmpeg and ffprobe on PATH.

**Where a library video lives.** The `.mp4` and its poster are Git LFS objects
like the library photos (`.gitattributes`, `.lfsconfig` fetchexclude,
`apps/web/.vercelignore`), never served by the site: `next.config.mjs`
redirects `/social/library/video/*` to GitHub's LFS media endpoint, which is
where the platforms must fetch them from. `.github/workflows/social-video-render.yml`
runs the renderer on `main` only: by hand with item ids, and weekly (Sunday
09:14 UTC) for the newest moments in the latest `social/inbox/new-on-site-*.json`
that have no library video yet, at most 3 a run. It checks out without LFS, runs
`npm run validate:social`, then opens one ordinary PR (branch
`social/video-render`) in which the new files become LFS pointers through the
clean filter; a step fails the run if any landed as a raw blob. That PR is not
auto-merged: someone looks at the poster and the video before a library video
exists on `main`.

*How a video is sent* (`scripts/social/lib/platforms-video.mjs`, called by
`post-queue.mjs` for an item whose one `media` file is a library video):

- **Instagram:** a Reels container (`media_type=REELS`, `video_url`,
  `caption`, `share_to_feed: true`), polled once a minute for up to 5 minutes
  (Meta's own guidance; an image keeps its 90 seconds), then the same
  `media_publish` call an image uses. Reels take no `alt_text`, so none is
  sent.
- **X:** the chunked v2 media upload — `POST /2/media/upload/initialize`
  (`media_category=tweet_video`), `/{id}/append` in 4MB chunks,
  `/{id}/finalize`, then `GET /2/media/upload?command=STATUS` until
  processing succeeds — and then the same tweet-create call an image uses,
  signed with the same OAuth 1.0a keys. Alt text is attempted and a refusal
  is only logged.
- **Facebook cross-post:** the poster still as the photo ("image 1 only").
- The video and its poster are fetched from the Git LFS media host, like
  library photos (`mediaUrlFor` in `lib/queue.mjs`); the preflight HEAD-checks
  both before an attempt is spent.

*The switch.* `social-poster.yml` passes the repo variable
`SOCIAL_VIDEO_ENABLED` to the post step. Anything but exactly `true`
(including unset) means no video is sent: a queued video item posts its poster
still as a photo, same caption, and its posted record carries
`fallback: "poster"`, `fallbackReason: "video-disabled"`.

*The fallback.* With the switch on, a video failure is retried like any other
failure (one attempt per run, three attempts). If the video still fails on the
third attempt, that same attempt posts the poster still as a photo instead, so
a video problem never costs the day's post; the record carries
`fallback: "poster"` and the platform's error as `fallbackReason`, and the run
report says so with a warning. If the poster itself fails, the item goes to
`social/failed/` with both errors.

| What fails for a video | What happens |
|---|---|
| Anything before the final publish call: container creation, Meta's processing (error or timeout), X's download/INIT/APPEND/FINALIZE/STATUS/processing | Retried; the poster on the third attempt |
| The final publish call (`media_publish`, tweet create) answers **4xx with a parsed JSON error** — a definite "no" | Retried; the poster on the third attempt |
| The final publish call fails in **transport**, answers **5xx**, answers with an **empty or unparseable body** on any status, or answers 2xx with **no post id** | `ambiguous`: straight to `social/failed/`, never retried, never followed by a poster |

The last row is stricter than the image path on purpose. A retried image
re-sends the same post, but a video's fallback is a *different* post, so a
poster on top of a Reel or tweet that did go live would be a double post. For
an image item only the transport failure is `ambiguous`, as before; the
video-only reading lives in `definiteAnswerOrAmbiguous`
(`scripts/social/lib/platforms-video.mjs`).

*What is signed.* A `tree-auto` stamp's media digest covers the video file and
then the poster, so the fallback picture is content the approver signed;
swapping either voids the stamp. The poster derives the poster path from the
signed `media` entry, never from the unsigned `posterImage` field. Independent
of the switch and the gates, the image send paths refuse any file that is not
`.png`/`.jpg`/`.jpeg`, so an `.mp4` can never be handed to Instagram as an
image. The same-picture guard and the posted-image ledger read a video item by
its poster, and the Discord approval brief shows the poster under a
"VIDEO, N s" line that links the `.mp4`.

**The Instagram record is written before the Facebook step (2026-12-13).** Until
the Page answers, the record says in `facebookError` that the run stopped there,
so a run killed at that moment cannot post to Instagram again. The ledger is
pushed for a cancelled post step too.

**Facebook Page cross-posting (2026-07-17):** every Instagram post also
posts to the linked Facebook Page's own feed as a genuinely separate post —
the Graph API has no "also share to Facebook" flag for automated posts, so
this is a second real API call (`postToFacebookPage` in
`scripts/social/lib/platforms.mjs`), not a toggle. It's best-effort: a
Facebook failure is logged loudly but never fails or retries the Instagram
post it rode in on, since that one already succeeded and is the thing the
founder actually approved. Requires `FB_PAGE_ID` (the Page's numeric ID —
not sensitive, safe as a plain secret) and the *same* `IG_ACCESS_TOKEN`
carrying the `pages_manage_posts` scope (the original
Instagram-only permission set — `instagram_basic`, `instagram_content_publish`,
`pages_read_engagement`, `business_management`, `pages_show_list` — is all
read-oriented for Pages and doesn't cover writing to the Page's feed).
Omitting `FB_PAGE_ID` entirely skips cross-posting with no error.

The Page accepts only a **Page** token, so the poster first exchanges
`IG_ACCESS_TOKEN` through `/{page}?fields=access_token` (`exchangePageToken` in
`lib/reply-sources.mjs`, shared with the reply notifier). Every cross-post failed
from 2026-10-01, when the secret was replaced, with `(#200) ... publish_actions ...
has been deprecated`, although the scope was granted (`ig-token-scopes.yml` checks
it weekly); the poster was sending that token unexchanged (#5820). A failure now
reads `could not get a Page token`, `the Page rejected the post` or `no clear answer
from the Page` (timeout or 5xx: the copy may be live, so check the Page first), is kept as
`facebookError` on the `social/posted/` record, and opens one self-closing alert
when the newest 2 Instagram posts both failed
(`scripts/watchdog/check-facebook-crosspost.mjs`, daily). Posts that missed
Facebook are never backfilled: the cross-post runs only for an item published to
Instagram in that same run.

**State-commit identity (2026-07-17):** the workflow's own "record what
posted" commit runs as Joey (repo secret `SOCIAL_POSTER_PAT`, a fine-grained
PAT scoped to just this repo — Contents + Pull requests read/write, ~1yr
expiry), not the default `GITHUB_TOKEN`. Not a style choice — GitHub's
built-in token can't trigger other workflows on what it pushes, so a PR it
opens can never get the required `build` check to run and sits permanently
stuck (hit this for real on the pipeline's first live content post, #783).
A real user's token doesn't carry that restriction. Needs rotating before
it expires or every future post silently reverts to that stuck state.

**Duplicate-post incident (2026-07-17, pre-PAT-fix):** before the fix above,
the Draft 4 anniversary post went live on Instagram three times (22:48,
22:52, 23:52 UTC) — each stuck state-commit PR left the queue item on
`main`, so the next scheduled run saw it as still-unposted and reposted it.
X's own duplicate-content check blocked its 2nd/3rd attempts (403);
Instagram has no such guard. Only the first post's PR (#766) is the
merged/authoritative record; the two duplicate-post PRs (#767, #776) were
closed unmerged. Cleanup attempted via `scripts/social/delete-media.mjs`
found Instagram posts can't be deleted through the API at all (see that
file's header) — the two duplicate Instagram posts need manual deletion in
the app. The PAT fix removed that particular trigger — but the same disease
DID recur on 2026-08-11/12 through a different strand (the auto-merge
allowlist never covered `social/posted/`, and PR #1900's disarm-on-decline
then stranded every success-recording state PR; see issue #2031 and
`docs/decisions.md` 2026-08-12). The durable lesson: ANY stranded state PR
means a stale ledger, whatever stranded it. **Never run `post-queue.mjs`
locally or from an agent — not even to "test"; it posts for real (guard-denied
for this reason), and Tree's autonomy (2026-10-09) does not change that.** PR #2039 made that fail closed
(refuses to post, loudly) while one is open; issue #2040 (2026-08-25) then
removed the dependency on that PR merging at all — see the paragraph above
and `docs/decisions.md` 2026-08-25. A state PR should still always be
merged, never closed (it's `main`'s audit trail), but a stuck one can no
longer manufacture a duplicate the way it did here.

**The silent outage (2026-07-21 → 2026-08-04, found 2026-08-11):** eleven X
queue items hit `403 {"detail":"You are not permitted to perform this
action."}` on all three attempts and were binned into `social/failed/`, and
**every one of those social-poster runs finished green** — the poster caught
the error, logged it to a console nobody reads, and exited 0. Run
[30981473515](https://github.com/JW-Incorporated/swift2/actions/runs/30981473515)
is the canonical receipt: conclusion `success`, log line
"2026-08-04-mine-rush-release-x.json failed 3 times, moved to
social/failed/". X posting recovered on its own from 2026-08-05 (six
consecutive nights of real tweet ids in `social/posted/*-x.json`) with no code
change, so the 403's cause was never established — nothing was watching.
Fixed at the reporting layer, not the cause: the poster now exits non-zero on
a permanent failure, annotates the run, and titles the queue-state PR
`— ⛔ A POST FAILED` (see `docs/decisions.md`, 2026-08-11). **If it recurs,
the check is the X developer portal for the `@longlivetscom` app: User
authentication settings → App permissions must be *Read and Write*, and the
Usage page shows whether the monthly post cap was hit. If permissions were
Read-only, fix them AND regenerate the access token — an existing token keeps
the scope it was minted with.** That is a founder action (credential
surface), never an agent's.

**Who hears of a failure (since 2026-12-13).** After each run the poster lists
what failed, and `scripts/watchdog/post-failure-alert.mjs` posts every new
failure once in the owner's channel, with the piece and the reason. If neither
Discord nor mail takes it, the next run says it again. The issue
"Watchdog: a social post permanently failed" remembers what was said. It closes
itself after a run without a failure, but not while a stuck piece is still in
the queue, and never because of a run that was frozen, skipped or crashed.
Closing the issue does not mean the piece went out: a failed piece stays unsent.

**It was never X-only.** The twelfth item in `social/failed/` is
`2026-07-27-all-too-well-scarf-metaphor-ig.json` — a real Instagram post
(the Red "scarf is a metaphor" deep cut), killed just as silently by Meta
error `9007`/`2207027`, "the media is not ready for publishing". The swallow
was in `post-queue.mjs`'s platform-agnostic catch block; X was simply failing
often enough to be noticed. Its root cause — publishing an IG media container
without waiting for `status_code: FINISHED` — is tracked as **#1897**. Note
for whoever picks that up: the Meta payload says `is_transient: false` while
its own `error_user_msg` says "please wait for a moment", so a
"don't retry non-transient errors" rule would make this failure permanent on
the first attempt. Don't add one without excluding `9007`/`2207027`.

**What "0 posts" in the brief used to mean (fixed 2026-08-11):** the Growth
line's post count was `postsToday`, taken by `growth-snapshot.yml` at 11:05
UTC against a queue scheduled for 23:00–23:20 UTC — so it read 0 on days that
posted perfectly well, and it summed all platforms, hiding a dark channel
behind an active one. It now reports `postsLast24h` per platform
(`X 1/IG 1/FB 0`). A brief showing `X 0` for **followers** is a genuine read
from the X API, not a bug: the account really does have ~0 followers.

## Peer review instead of the owner's ✅ (2026-12-17, owner decision)

Every IG/X/Facebook-Page item in `social/queue/` (reels, carousels, stories, Tree's drafts, news, the series)
posts without a ✅ once an Opus peer review passes. Facebook GROUP comments are not part of this: Quen, the owner's local agent session, posts them (decision 2026-12-21).

1. **Judge + review** (`social-draft-judge.yml` → `judge-drafts.mjs`, rules in `lib/peer-review.mjs`). Before
   judging, the workflow lays the poster's rolling records over main (`rolling-view.mjs`) and lists every other
   open draft PR's queue files (`judge-target.mjs others`). Each draft gets the four judge scores, then the
   peer review, stored as `critique.judge.review` and signed with the scores (`SOCIAL_JUDGE_KEY`):
   - **duplicate** — deterministic first: same source id (`?item=` link, a piece's `sources`), same media file,
     film or slide hash (library photos and `/eras/` art excluded: check-drafts' reuse rules cover those), or a
     caption with word-bigram Jaccard ≥ `CAPTION_NEAR_IDENTICAL` (0.8), against posted records of the last
     `DUPLICATE_LOOKBACK_DAYS` (60), main's queue, other open draft PRs and the PR's own other files. The other
     half of the same post (same campaign, other platform) never counts. A hit fails with no model call.
     A draft of another open PR that cannot post as it stands is left out (`cannotPostAsItStands` in
     `lib/live-drafts.mjs`, 2026-12-22): the judge finally refused it, or its own deadline is over. Getting such a
     draft out takes a new push, and every push is judged and duplicate-checked again, so the same post still
     cannot go out twice; the run log names what was left out. Before this a refused draft blocked every other
     draft on the same story for as long as its PR stayed open (#7850 sat refused for 71 hours; #7916 was held
     against a carousel draft that could no longer post). Posted records and main's queue are compared as before.
     Otherwise Opus sees the `NEAREST_FOR_MODEL` (5) closest posts and answers `sameAsPast`.
   - **engaging** — Opus `engaging` ≥ `ENGAGING_MIN` (4) and the judge's `specific` ≥ 4.
   - **voice** — Opus `swiftieVoice` ≥ `VOICE_MIN` (4), `speaksAsTaylor` false, and the judge's `onVoice` ≥ 4.
   Pass = all three plus every judge score ≥ 4; it is recomputed from the stored facts every time
   (`failedPeerChecks`). A model error or timeout fails the step, so nothing is dispatched. The rewrite pass,
   the two-runs-per-draft cap and "a changed body is judged again" are unchanged; a signed record from before
   the review is judged again.
2. **Approval.** A clean sweep dispatches `social-tree-approve.yml`. Nothing waits for the owner's ✅ (2026-12-21): a
   claim backed by quotes or a hand-made exception reel is held to the strict bar (item 8) and then goes the same way.
3. **Stamp** (`stamp-tree-auto.mjs`, main-only `social` environment). With `SOCIAL_JUDGE_KEY` set it requires a
   passing review on every file, re-runs the deterministic duplicate check against main as it is now, refuses
   under `SOCIAL_FREEZE`, keeps the 48h-ahead, allowed-files and check-drafts refusals, and mints
   `{ v: 4, kind: 'peer-review', by: 'judge:peer-review', verdict: verdictHash(critique.judge), … }`, HMAC-signed
   with `SOCIAL_APPROVAL_KEY` (`approvalSigPayload` appends `verdict` for this kind only; `tree-auto` stamps
   verify as before). The workflow merges it. A claim backed by quotes and a hand-made exception reel are stamped only by the
   peer review (a `tree-auto` stamp is refused for them), at the strict bar of item 8; the "owner approves the first N"
   count does not apply to a peer-review stamp. Right before
   the merge the workflow sends the heads-up (`peer-heads-up.mjs`: "passed peer review, posts at <time>; reply or ❌
   to stop it", bound to the stamp commit) and merges only when Discord took every message; anything else fails the
   run, and the stamp is removed.
   **A failed approval is tried again, bounded, and never judged again** (2026-12-22, PR #7964). The run waits up
   to 30 minutes for CI's `build` check to appear on the stamp commit: `build` is CI's last job, and a draft with a
   picture under `apps/web/public/social/` takes the `build-full` path (7.7 to 12.5 minutes over 47 green runs on
   2026-12-21/22; the old 10-minute wait failed about half of them). When a run fails after stamping it reverts the
   stamp; the judge workflow sees that revert as its own commit, judges nothing (the signed record under it is
   still the one for this body), and `approve-retry.mjs` sends approval again while fewer than
   `MAX_APPROVE_ATTEMPTS` (3) attempts in a row have failed. At the bound the draft is held and the approval
   channel gets one line ("Not posted: PR #N passed the review, but approving it failed 3 times in a row"); if
   that line cannot be sent the judge run goes red.
   **That judge run is the only thing that moves a draft after a failed approval, so the sweep watches it.** On
   PR #7964 the run on the revert (50962684620) sat 19 minutes in the ffmpeg install, hit the job's 20-minute
   limit and was cancelled; the sweep skipped the revert as a machinery commit, so nothing would ever have sent
   approval again. Now `judge-target.mjs` treats a stamp-revert head like an unjudged draft for run counting
   only: it starts the judge when no judge run for that head is running or has succeeded, at most two runs per
   head (log line `dispatched approve-retry attempts=1/3`, or `approve-held attempts=3/3` when the run is only
   there to tell the channel). Nothing is judged on that run. The ffmpeg install itself is bounded too: two
   attempts under `sudo timeout`, 9 minutes for the step, so a stalled mirror gives a red run in minutes
   (`revert-head-sweep.test.ts`).
4. **Poster** (`approvalStatus` in `lib/queue.mjs`): checks the signature, that `verdict` is the hash of the
   judge record on the item, and that its review passes. It also holds a peer-review item until
   `PEER_REVIEW_HOLD_MINUTES` (60) after the signed `approval.at`, whatever its `scheduledAt`: the veto window. The poll
   runs every 14+ minutes from the 5-minute clock (`clock-table.json`), with a 4-an-hour cron as backup, so a reply in
   roughly the first 45 minutes is a reject row before the poster may send. Caps and staleness are unchanged.
5. **Veto.** A reply or ❌ before the merge: the poll's existing reject path removes the file from the PR
   branch, which makes the approve run close the PR. After the merge: the poll writes the same `reject` row to
   the feedback ledger on `social-ledger` (a reply to the whole PR message writes a `*` row for every file), and the
   poster (`lib/peer-veto.mjs`) drops a peer-review item with a reject row for its PR and file, quietly, before it
   can post. An unreadable feedback ledger or a torn line is a warning.
6. **Held back.** A refused draft gets one line in the approval channel, "held back: <check>, <why>"
   (`withheld-notice.mjs --held`, from the judge run, before the rescue closes the PR).
   **A peer-review hold gets the same one rewrite as a low score** (2026-12-22, `lib/rewrite-reasons.mjs`). A
   caption held as not engaging or not in a fan's voice (`REWRITABLE_PEER_CHECKS`) used to get no rewrite, or one
   that was never told about the peer check (#7897 passed 4/4/4/4 after its rewrite and was held on engaging 3).
   Now the rewriter's `<judge>` block carries the reviewer's own reason in full (handed on through
   `--reasons-out`, never committed) and its rubric lines; the result goes through the same judge and the same
   peer review, and `critique.rewrite` still caps it at one. A planner's reel or carousel caption
   (`captions/after-judge.mjs`) gets the same. If it is still refused, the same-day rescue
   (`rescue-refused-draft.mjs`) and the planner's second try (`formats/place.mjs`) now count a hold on engaging
   or voice as a refusal, and Tree's `refusedToday` carries the held-back line. A duplicate gets none of this:
   new words do not make it another post.
   **A strict piece held only on `specific` 4 of 5 is rewritten too** (2026-12-22, `specificOnly` in
   `lib/rewrite-reasons.mjs`; #8017 died on it with "no failing judge record to rewrite from"). Only when the facts
   check passed (every fact supported) and the judge's `specific` is under 5. The writer is told to be more specific using
   only what the story sources and the film already state, and to add no claim. A hold on an unsupported or unchecked
   fact is never rewritten. The same hold also counts as a refusal for the same-day rescue and for the planner's
   second-try reel (`scoredTooLow`), since both send the result back through the same judge and strict review. The bar and the one-rewrite cap are unchanged, and the same judge and peer review score the result.
   **A held post is mended and judged again the same day** (2026-12-23, `docs/decisions.md`; it replaces "one
   rewrite" and "an unsupported fact is never rewritten" above). The bar does not move and held words are never
   judged a second time unchanged. What a hold gets is one table in code, `lib/rescue-plan.mjs` `remedyOf`:

   | Held on | Remedy |
   |---|---|
   | The words: a score under 4, engaging, voice, or at the strict bar `specific` under 5 | A rewrite with the judge's and the reviewer's reasons, judged again |
   | A fact the strict judge could not find in the sources | A rewrite that may use only the sources, told which statement to drop (`rewriteHolds`, `UNSUPPORTED_NOTE`), judged again |
   | A duplicate | No rewrite. Another piece from the maker where the lane has one, else the held-back line stands |
   | The pictures (`framesReadable`, `onScreenTextMatches`, `noSiteError`, or a statement the film shows and the caption does not say) | No rewrite. Another piece where a planner can make one, else the held-back line stands |
   | Still held after the two tries at a rewrite, or no rewrite could be made in the pick-up run (`--last`) | As the two rows above |

   - **Two tries at a rewrite for each draft** (`MAX_REWRITES`), in one judge run: judge, rewrite, judge, rewrite,
     judge (steps `rewrite`/`judge2`/`rewrite2`/`judge3`). Each pass judges only what the rewrite before it changed
     (`--already`: what this run scored or kept), and the last pass that ran decides: a clean one dispatches
     approval, anything else is a refusal. The count is in the draft, `critique.rewrite.round`
     (`captionBy.afterJudge.round` for a planner's piece), so no later run can spend a third. **A try that the code
     checks threw away counts too** (`spendRewrite`: outcome `rejected`, or `invalid` after an answer that was read): the draft keeps its words and
     its judge record, the count goes up and is committed with the judge records. A try the model never answered
     (`unavailable`, `capped`, or the model call's own `invalid`: bad arguments, output that is no JSON) is not counted.
   - **A reel made by hand is rewritten too**, the Blank Spaces series included (`captions/by-hand.mjs`; #8010,
     TikTok's first post, had no way out). The film and the caption's fixed ending (the page, the fan-made label,
     the tags) never change; the model writes only the lines before it. Before the judge sees it, code
     (`captions/by-hand-rules.mjs`) throws a rewrite away unless every word is one the piece already has (its old
     lead, its on-screen text), her own name, an everyday word (one the archive writes in small letters, or one of
     `captions/everyday-words.mjs`), or a title of hers, an award show or a venue that the sources state, so that
     no new person comes in, by first name or surname; every number, month and weekday is in its sources or on its
     screen ("twice" needs a 2 there); nothing of three words or more is quoted that the piece did not have (the
     sources do not count for that: they quote lyric lines too); "about" only means "roughly", points at the site's own things, or follows think/talk/know with
     the piece's own work behind it; none of
     the listed words about a break-up, blame, feelings, an ex or whom a song is about appears; "Blank Spaces" is
     only the timeline's name and "gap" is not said; and the links, the tags and everything `checkReelDraft` asks
     hold. The eleven approved series captions are a fixture (`by-hand-rules.test.ts`): 11 of 11 pass against
     themselves, 10 of 11 as new words. The full
     list, and what is left for the judge, is in the decision.
   - **A draft that is already held is picked up** by the judge sweep while a rewrite can still answer its hold
     (`needsRescue`: a signed, held verdict on the current words, not a duplicate, rewrites left, and a piece that
     can still go out: `stillInTime`, a photo post until 48 hours after its slot, a reel until its own deadline). This is the one
     more case in which the judge runs on top of its own commit. That run (`pin` output `rescue`) reads the
     judge's reasons back from the judge workflow's own comments on the PR (`rescue-state.mjs reasons`; the reasons
     are never committed; a comment counts when its last run line names a run that GitHub confirms as a run of this
     workflow that was on when the comment was written, which is why the comment ends with a run line; one without
     a run line counts only where it is older than the PR's first run line, or the PR has none: `judgeOwn`),
     keeps every current and signed record in pass 1 instead of judging it again (`--signed-only`, listed with
     `--kept-out`), rewrites, and judges what changed. The sign step proves the signature of every kept record
     that is still in its file before it signs anything (`--verify-kept --rescue`): one that is not this workflow's
     fails the run, and so does a missing key in such a run; nothing is pushed, sent to approval or rescued. A kept record is never signed again; `social-tree-approve.yml` verifies
     every signature as before.
     Still at most two judge runs for a head commit. `SOCIAL_RESCUE_ENABLED=false` switches this pick-up off (and
     the `rescue` job, as before); the two tries inside a run stay.
   - **The slot is not moved.** A mended draft keeps its `scheduledAt`: it posts in its own slot, or, when that
     has passed, with the poster's next run after the 60-minute veto, inside the caps and its own window.
   - **Another piece when new words cannot mend it** (the `rescue` job, `rescue-refused-draft.mjs`; one for each
     lane each UTC day, never after 21:00 UTC, never under `SOCIAL_FREEZE`, off with `SOCIAL_RESCUE_ENABLED=false`):
     - **Tree's daily pair** (`tree/draft/<date>`), as since 2026-12-02, and now also when it was held as a
       repeat: the PR is closed, Tree drafts again and is told which post it repeated (`refusedToday`).
     - **A planner's reel** (`tree/draft/reel-<id>`, `madeBy: planner`) held as a repeat, on its film, or still
       held after its two tries at a rewrite (`reelPlan`: `remedyOf` says `replace`), or when the pick-up run could
       make no rewrite at all and pushed nothing (`--last`, so it never waits held until its deadline): the PR is closed with
       `replaced: held reel closed for another piece (rescue <day>)` and `social-reel-planner.yml` is started once
       (`mode=make`). The closed piece gives its place back and never returns; the planner may make one more piece
       that day (`planner/due.mjs` `replacedToday` reads the marker; `MADE_A_DAY`), which becomes a draft and is judged like any other.
       A reel that a rewrite can still answer is left to the sweep. The marker is not `retired:` on purpose: no
       second try with the same film (`formats/place.mjs`), and Tree's `refusedToday` never reads it.
     - **Everything else** (an event pair, a carousel, a daily story, a reel made by hand): nothing can make
       another one the same day. The job changes nothing and says why; the draft stays held.
   - **Loud when it fails:** the held-back line in the approval channel after every run that leaves the draft
     refused, every pass in the PR comment, and the pass-rate alarm, which counts the last verdict. A pick-up run
     that changed nothing is the last run for that commit (the sweep starts no second after a finished one), and
     its line says so: "No rewrite of it could be made this time, so it stays held as it is" (`--last`).
     The line ends with what happens next (`lib/rescue-plan.mjs` `afterHold`): new words and another verdict,
     or "Still held after 2 tries at new words, so it is not rewritten again", or that a repeat, a refused film or this kind of post is not
     rewritten (the reasons of every pass of the run, the third included, go to the notice with `--reasons`). A photo post that only the scores refused gets the line too (it had none).
   - **Cost, for one queue file:** a judging is 2 calls (judge, peer review), a try at a rewrite at most 2 writer
     calls. A draft is judged once, tried at most twice and judged again only after a try whose words were kept: at
     most 3 judgings and 2 tries, 10 calls in its life (20 for a pair), where it was 6. Only a failed run repeats
     work, once for a commit.
   **Every verdict is counted** (2026-12-22). The judge's comment on the PR ends each pass with one line of data,
   `<!-- social-judge-verdict v1: {...} -->` (`lib/judge-verdict.mjs`): per draft, passed or held, the checks that
   held it and the judge's reason. Each pass's line is the last line of its summary and holds every draft of the run (pass 2 carries what it did not judge again, `--carry`), so a reader takes only the last one of a comment. A hold that no score and no peer check explains is written as `unexplained` with what the gate said, never dropped. The daily
   watchdog step "Judge pass-rate alarm" (`scripts/watchdog/check-judge-pass-rate.mjs`) reads these comments on the
   `tree/draft/*` PRs of the last 14 days and opens `Watchdog: the social judge passes fewer than 60% of drafts`
   when under 60% of the newest 12 judged drafts passed; the alert lists which checks held them and why, and
   reaches the owner the same hour (class `escalate`). The bar is from the record: 72%, 87% and 71% per week
   before 2026-12-17, and 33% to 58% over the newest 12 from 12-15 to 12-17, which nobody saw for four days.
7. **One refused pair never strands the others** (2026-12-21, #7897). A draft PR clears as a whole, so one pair the
   judge finally refused used to hold back every pair that had passed. When the final verdict refuses something and
   at least one pair (grouped by `campaign`; a file with no campaign is its own group) cleared every judge score and
   all three peer checks, `drop-refused-pairs.mjs` removes the refused pairs' files and their own pictures from the PR
   branch (a `social: independent judge scores (refused pairs dropped, ...)` commit), comments what went, and
   dispatches `social-tree-approve.yml` for the rest; kept files are untouched and approval re-verifies every signed
   record. The rescue is skipped for that PR (the branch stays open for the approval); a draft with no cleared pair is
   rescued as before. Trade-off: a split draft gives up its same-day rescue, so if approval later refuses the
   remainder (for example a `scheduledAt` over 48h ahead) it waits for the stale-draft sweep.
8. **Strict bar for a claim or a hand-made reel** (2026-12-21, owner decision). A piece with `claims`, or a reel made by
   hand under an exception (`strictReview` in `lib/reel-item.mjs`), has no person look at it, so the visual judge answers
   one more check in the same call, `everyFactSupported`: every date, name, number, duration and quote it shows is found
   in the sources it was given (the stories, and for a hand-made reel the chapters of Blank Spaces from
   `lib/owner-only-proof.mjs`), each unsupported one listed. It is stored as `critique.judge.review.facts`, signed with the
   scores. The piece passes only with every fact supported, none listed, `specific` at
   `STRICT_SPECIFIC_MIN` (5, against 4 for an ordinary post); every other score keeps the normal floor of 4. Only the facts
   check and `specific` 5 are stricter. The piece's own words go to the judge in a `<piece>` block, outside `<reference>`,
   which holds only the sources. A judge error, an empty source text, a missing source story
   or a missing facts record is a hold, never a pass, and the channel gets the usual "held back: facts, ..." line. The
   Discord message is the same heads-up with a veto; `SOCIAL_FREEZE`, the 48h rule, the caps, the signed stamps, the
   content rules and the retired hashes of `lib/owner-only-reels.mjs` are unchanged.
   A claim or hand-made piece judged before this check, with no `review.facts`, counts as not judged: the sweep
   (`judge-target.mjs`, `needsFactsJudge`) dispatches the judge for it even when the PR head is the bot's own judge commit
   (never a stamp), and once the record has `facts` it is not swept again.

The owner's own ✅ keeps working as a manual override. Agents never write an `approval` key and never
dispatch the poster.

## The appearance-discovery fast-lane gap (2026-08-31, kanban `t_895c2ba8` — closed by T6, 2026-09-12)

**Known gap (2026-08-31, kanban t_895c2ba8 root-cause):** the
`appearance-discovery` fast lane (`.github/workflows/appearance-discovery.yml`,
`scripts/appearance-discovery/`, decided 2026-08-25) drafts and queues its
own X+Instagram pairs directly, **entirely outside this desk and outside
Tree's calendar.** It is template-generated (not desk-authored, not
LLM-judged) and Tree itself did not know it existed until finding it live in
`social/queue/` (see `social/calendar.md`'s open incident, issue #3584). Its
2026-08-31 captions triggered a founder complaint and `SOCIAL_FREEZE` — fixed
at the template level in that PR, but the lane's structural gap (no
planning-layer review, no desk judgment) remains a founder decision: whether
it should route through Tree/Growth like every other post, or stay
intake-issue-only until it can.

Closed by T6 (`docs/specs/tree-overhaul/t6-side-doors.md`, 2026-09-12): the
merch and appearance side doors no longer write captions or queue drafts at
all — they write a fact sheet to `social/inbox/`, and Tree drafts (or
declines) any post from it in its own next daily run, under the same
clearing path as every other post (Tree's own `social-tree-approve.yml`
dispatch since 2026-10-09; a founder ✅ before that).

**No bare-title intents (2026-12-19, issue #7535).** A fact sheet whose only
content fact was the video title was an intent Tree could only decline — 2 of
the week of 2026-12-07's 12 fast-lane declines (GMA 12-02, TODAY 12-06) said
exactly that, because any caption written off an unwatched title would
embellish it. The lane now stages an intent only when the feed gave something
verified beyond the title: the channel's own `media:description`, scrubbed of
URLs, chapter timestamps, hashtags and subscribe boilerplate and restated
verbatim as `facts.videoDescription`, or first-party provenance when the
upload is on Taylor's own channel (`all-uploads`). Everything else gets its
intake issue and no intent — the slow lane still owns the video, and
`official_youtube` notifications are unaffected. Gate:
`hasContentBeyondTitle` in `scripts/appearance-discovery/lib/appearance-intent.mjs`;
suppressions are counted as `bare-title (no intent)` in the run summary.

## Reply notifier (2026-10-01)

The owner answers replies himself (`docs/social/guardrails.md` row 6), so
something has to tell him they exist. `social-reply-notifier.yml` runs every 30
minutes (`:13/:43`), reads our accounts through the Graph API, and posts
one short Discord message per new item to #longlive-tree as "Tree · Replies"
(`flags: 4`, `allowed_mentions: {parse: []}`). It is read-only toward the
platforms — it never replies, likes, hides or posts — and sits entirely off the
posting path (the poster shares only its Page token exchange).

| Source | Graph call | Scope |
|---|---|---|
| IG comments + replies | `/{ig}/media` (last 10 posts / 14 days) → `/{media}/comments?fields=…,replies{…}` | `instagram_manage_comments` |
| IG mentions / tags | `/{ig}/tags` (once an hour) | `instagram_basic` |
| IG DMs | `/{ig}/conversations?platform=instagram` (Page token from `/{page}?fields=access_token`, user token as fallback) | `instagram_manage_messages` |
| TikTok comments + replies (#7862) | Zernio, not Graph: `GET /v1/inbox/comments?platform=tiktok&accountId=…&minComments=1` → `GET /v1/inbox/comments/{videoId}?accountId=…` (newest 8 videos, 2 pages of 50 each) | Zernio Inbox (`ZERNIO_API_KEY`) |
| FB Page comments | `/{page}/posts` (last 10 posts) → `/{post}/comments?filter=stream` (Page token from `/{page}?fields=access_token`, shared with DMs, one call per run; user token as fallback) | `pages_read_engagement` |

**Rate budget.** `IG_ACCESS_TOKEN` is shared with the live poster and Graph
allows roughly 200 calls an hour per user, so the notifier stays at 60 or fewer
an hour: a run makes at most 30 Graph calls (typically ~27: own username 1, IG
media 1 + 10 comment reads, Page token 1, FB posts 1 + 10 comment reads, DMs 1-2), one page per
list, and mentions poll only once an hour (`lastRun` in the ledger; a DM source
disabled for a missing scope also retries hourly). Any Graph rate-limit answer
(error codes 4, 17, 32, 613, or HTTP 429) or an exhausted budget aborts every
remaining Graph call that run with a warning. Every request has a 20s timeout.

Our own account's comments are skipped (by username on IG, by `from.id` on FB).

**DMs are disabled until the token carries `instagram_manage_messages`.** The app
has the permission (Standard access); `IG_ACCESS_TOKEN` must be regenerated to
include it. Until then the DM source logs `ig_dms disabled: missing scope` once
a day and the other sources carry on — nothing is sent to Discord about it. DM
messages quote at most 200 characters and link to the Instagram inbox
(`https://www.instagram.com/direct/inbox/`), not to the thread.

**Message shape.** `💬 New IG comment on "<post snippet>" — @user: "<≤300 chars>"`
then the permalink; `📣` for mentions, `✉️ New IG DM from @user: "<≤200 chars>"`
for DMs. User text is flattened to one line, markdown and `<@…>` syntax is
escaped, and `@everyone`/`@here`/role pings are neutralised
(`lib/reply-notify.mjs` `sanitizeUserText`); bare URLs in comment text are
wrapped in `<>` so they do not autolink, and a user named `everyone`/`here`
is shown without the `@`. At most 15 messages go out per run;
the rest wait (they stay unseen) behind a `+N more` line and post on the next
run. IG comment links use the `…/p/<code>/c/<id>/` deep-link form and fall back
to nothing if the media permalink is missing.

**Dedupe — a durable ledger.** `reply-ledger.json` lives alone on the
`social-reply-ledger` branch (not `social-ledger`: that branch's writers
snapshot whole namespaces and would drop or collide with a stray file).
`scripts/social/reply-ledger.sh` fetches it before the run — creating the branch
with an empty ledger first, so a push failure aborts before anything is sent —
and pushes it after. Each source seeds independently: the first clean read of a
source notifies only items from the last 24h and records the rest silently, so
switching this on never floods the channel. Afterwards any unseen item notifies,
except one older than 7 days (recorded silently — which also makes pruning
entries older than 180 days safe). A source that failed or warned is not marked
seeded and is retried. A Discord failure leaves the item unseen and the run
exits 1 — except a Discord 4xx about that one message (not 401/403/404/429),
which marks it seen and moves on so one bad message never blocks the queue. The
ledger file is rewritten after every message, so a crash mid-run cannot resend
what already went out; if the final ledger push fails after messages went out,
the next run can repeat them (at-least-once beats a missed reply).

**TikTok (2026-12-18, #7862).** `lib/reply-tiktok.mjs` reads our TikTok comments
through Zernio's Comments API (docs.zernio.com/products/comments.md). It makes
no call before 2026-12-22 08:00 UTC (`TIKTOK_FIRST_DAY` in
`lib/tiktok-rollout.mjs`), the first moment a reel of ours can be on TikTok.
Every run does the connector's account check first (`findAccount`: exactly
one account named @long.live.taylor2 whose profile address agrees) and reads
only rows on that account; the Zernio workspace also holds another brand. It
makes GET calls only: never a reply, like, hide, pin or DM. Comments by our own
account (`from.isOwner` or our handle) are skipped. What is NOT read, on
purpose: only the newest 8 videos that have comments are read each run; on each
of them only the first 100 top-level comments (2 pages of 50; a video with more
logs one line saying so); and only the first 3 replies under each comment
(Zernio carries 3 inline on TikTok, and the rest are not paged). A comment with
no time is recorded silently on the source's first run, so seeding cannot send
old comments in a burst. Ledger ids are `tt-comment:<id>`, source
`tt_comments`, with the same first-run and 7-day rules as the other sources.
Zernio's lists are cached up to 10 minutes. Two answers disable the source (logged
once a day, retried hourly): 403 `INBOX_REQUIRED` (the plan lacks Zernio's
Inbox) and 400 `PLATFORM_LIMITATION` (the account was connected through
TikTok's developer app, not the Business app). Any other TikTok failure is
logged and the source is retried next run; it runs after the Graph sources in
its own guard, so it can never stop Instagram or Facebook. Its 90-second
budget covers 1 account call, 1 list call and up to 16 thread calls a run.
The key's per-minute limit is shared with the poster and was not checked
against the plan; a 429 is retried once, then that read counts as failed.

**Operating it.** Kill switch: repo variable `REPLY_NOTIFIER_ENABLED=false`.
`workflow_dispatch` with `dry_run` prints what would be sent and writes
nothing. Credentials are `IG_ACCESS_TOKEN`, `IG_BUSINESS_ACCOUNT_ID`,
`FB_PAGE_ID`, `ZERNIO_API_KEY` (read via `environment: social`) and the repo
secret `DISCORD_SOCIAL_CHANNEL_WEBHOOK_URL`; no new secrets.

**Out of scope, and why.**
- **X replies/mentions** — reading them is metered API spend (paid tier) and the
  owner declined it; guardrail 6 also forbids new spend without him.
- **Facebook Messenger DMs** — would need `pages_messaging`, a separate Meta app
  review; not requested. Only Instagram DMs are covered.
- **Replying.** Guardrail 6: replies and DMs stay human. Nothing here drafts or
  sends one.

## Media URLs and the photo library (2026-10-07)

Library photos (`/social/library/photos/**`) are Git LFS objects, excluded from the Vercel deploy. `mediaUrlFor` (`scripts/social/lib/queue.mjs`) sends them to `https://media.githubusercontent.com/media/JW-Incorporated/swift2/main/apps/web/public<path>`; every other `/social/**` image still comes from `MEDIA_BASE_URL` (longlivets.com). The X upload, Instagram and Facebook image URLs, the deploy-lag preflight and the approval-prompt embed all go through it. CI checkouts hold LFS pointers only (`.lfsconfig` `fetchexclude`), so `check-drafts` and `igUsablePhotos` read `width`/`height` from `social/photo-library.json`; `import-photo-library.mjs` records them (plus `bytes`) at import. Never set `lfs: true` in a workflow checkout. See `docs/decisions.md` 2026-10-07.

## Photo vision QC stage (2026-10-07, founder decision "QC sonnet")

Between download/normalize/dedupe and the file write, `import-photo-library.mjs --fetch` sends each new candidate to `qcPhoto` (`scripts/social/photo-qc.mjs`): one 768px JPEG plus caption, source host and kind go to `claude-sonnet-5-5` with a JSON-schema structured output (single prominent subject, consistent with caption, real photograph, no watermark or sponsor wall, sharp, subject fills the frame; `keep` only if all pass). The model never identifies anyone from a face; it judges composition and consistency with the caption. Rejected candidates are not written; their id and sha256 go into `social/photo-qc-rejected.json` (shipped in the same sourcing PR) so they are not re-paid. Fail-closed: a missing `ANTHROPIC_API_KEY`, API error, refusal or unparsable answer holds the photo out of the library (retried next run, not ledgered). `QC_MAX_CHECKS_PER_RUN` (default 200, about $24/month; see the cost model in `docs/decisions.md`) caps paid checks per run; the rest are deferred. QC runs 4 calls in parallel, covers the local-frames path (`photos:frames:local` then `--fetch` on its candidates), and is skipped only by `--no-qc` (tests and local maintenance). The pre-placed (non-`--fetch`) mode is not QC'd. The run prints one summary line: counts, tokens, estimated dollars, failing checks. Manual spot check: `node scripts/social/photo-qc.mjs <image> --caption "..."` (one paid call).
