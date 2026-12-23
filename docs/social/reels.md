# Reels: from a finished file to a published post

**State: built.** Allowed by the owner since 2026-12-14 (`docs/decisions.md`); the repo variables in [`switching-on.md`](switching-on.md) say whether it runs. Since 2026-12-17 a reel posts once the Opus peer review passes, with a heads-up and a veto instead of the owner's ✅ (`docs/decisions.md` 2026-12-17, `pipeline.md` "Peer review instead of the owner's ✅"); since 2026-12-21 a claim backed by quotes and a hand-made exception no longer wait for him either: the peer review holds them to a stricter bar (every fact backed by its sources). A reel is our own render of the site, 5 to 20 seconds, with music our own code made. Owner decision and rules: `docs/decisions.md` 2026-12-13, guardrails: `docs/social/guardrails.md`.

This is not the older silent library video (`mediaKind: "video"`, `pipeline.md` § Video). That kind is unchanged and still cannot be queued.

## The path

1. **Store it.** `node scripts/social/store-reel.mjs add --id <id> --video <file.mp4> --poster <file.jpg>` checks the file, uploads the video, copies the poster to `apps/web/public/social/library/reels/<id>.jpg` and prints the fields for the queue item. From then on the file is public.
2. **Queue it.** One file, `social/queue/<id>.json`, on a `tree/draft/*` branch with the poster. No video file goes into the PR; the approve gate refuses one.
3. **Judge.** `social-draft-judge.yml` downloads the video, checks its hash and bounds, and shows the judge 12 evenly spaced frames, the caption, the on-screen text and the whole text of every source story. The code checks that all of it is there (12 frames that are not blank, the caption, the on-screen text, a full text for every story). For a reel that only the owner may approve it also gets the chapters of Blank Spaces it names and the checked quote behind it, from main and never from the draft (`lib/owner-only-proof.mjs`). If any of it is missing, the judge is not asked, there is no score, and without a score there is no approval. What the judge says about completeness can only lower the score. The film is never changed. A held reel gets a new caption, at most twice, and is judged again after each (`docs/decisions.md` 2026-12-23): a planner's reel through `captions/after-judge.mjs` (`captions.md`), a reel made by hand through `captions/by-hand.mjs`, which writes only the lines before the caption's fixed ending (the page, the fan-made label, the tags) and throws a rewrite away before the judge sees it when it brings in a word that is neither the piece's own nor an everyday word (so no new name), a number or a date that is not in the sources or on screen, a quoted run, or anything on the lists of `captions/by-hand-rules.mjs`. A try that is thrown away counts as one of the two. A reel held as a repeat or for its pictures gets no rewrite (`lib/rescue-plan.mjs`). One caption goes to every outlet the reel names, so its TikTok and YouTube legs are mended with it.
4. **Approve.** See below: the peer review, then `social-tree-approve.yml` (heads-up first, merge after). The signature covers the video's hash, the poster, the caption, the platforms, the dates, the on-screen text and the sources.
5. **Post.** The poster's reel lane (`scripts/social/lib/reel-lane.mjs`) downloads the video, compares its hash with the signed one, and sends those bytes.

## The queue item

| Field | Meaning |
|---|---|
| `mediaKind` | `"reel"` |
| `reelId` | The piece. The queue file must have this name. Single hyphens only |
| `targets` | Any of `instagram`, `facebook`, `tiktok`. There is no `platform`, and the X + Instagram pair rule does not apply. X is not a target yet |
| `timing` | `news`, `dated` or `evergreen` |
| `scheduledAt` | First moment it may go out |
| `expiresAt` | Required for `dated` |
| `body` | Caption, at most 2,200 characters. Every reel needs its own: the poster recognises a reel on a platform by it, so the draft check refuses a caption that an earlier or queued reel has |
| `media` | Exactly the poster |
| `video` | `sha256`, `bytes`, `durationSec`, `width`, `height` |
| `onScreenText` | Every line shown, in order |
| `film` | Optional, written by the reel planner: shot by shot, from when to when (seconds), what is on screen, the stories and the picture it shows, and the words over it. Only the caption writer reads it (`captions.md`); the judge and the poster do not |
| `format` | One of the formats in [`results.md`](results.md). Optional, but without it the piece teaches the mix nothing |
| `sources` | Ids of the site stories it is made from. They stay in each posted record |
| `critique` | As for photos |

Limits are the library's (`VIDEO_BOUNDS`): 1080x1920 or 720x1280, 30 fps, at most 8 MB. Nothing had to be raised. New is that a reel must have one stereo 48 kHz AAC track.

## Slots and order

- At most `reels.maxPerPlatformPerDay` (`social/strategy-params.json`, now 1) per platform per UTC day. The code never goes over 2. And at most `reels.maxPerPlatformPerWeek` (now 7, never over 7) from Monday to Sunday, UTC; the poster counts it itself, whatever the planner made. A reel over the number waits for Monday, or ends at its own deadline. An unclear reel counts for both, because it may be live.
- Reels and photos do not use each other's slot. One run sends at most one piece, and none when it already posted a photo.
- **TikTok gets a run of its own**, after Instagram and Facebook, whose records are saved by then. It may take 9 minutes: 4 up to the post, 5 to wait for its address. An address that is not there by then is no error; a later run looks it up. Runs start every 30 minutes, so this does not make a news post miss one. A separate job was considered and not chosen: two jobs would both write the ledger, and one could push over the other's records.
- No platform is started later than 15 minutes into a run. The post step stops after 45 minutes, the job after 75, so there is always time to save the records.
- Order: news, dated, the rest; then the oldest first.
- News is dropped 48 hours after `scheduledAt`, a dated piece at `expiresAt`, any other piece after 14 days. A dropped piece raises an alert and is never posted late.

## Never twice, never lost

The key is piece + platform. Each has its own record, written before the next platform is tried.

### The record files

| File | When | Goes to `main` |
|---|---|---|
| `social/posted/<id>--<platform>.json` | Once, when it is live. The item without `targets`, plus `platform`, `postedAt`, `platformPostId`, `url`. `sources` stays in it | Yes |
| `social/failed/<id>--<platform>.json` | Once, when it is given up for good. The item plus `platform`, `failedAt`, `failureReason` | Yes |
| `social/reel-state/<id>--<platform>.json` | While it is `retrying` or `unclear`. Changes, and goes away at the end | **Never.** Only on the `social-ledger` branch |

A file in `posted/` or `failed/` is never changed or deleted after it is written, because the merge gate ("LEDGER INTEGRITY" in `auto-merge-content.yml`) refuses any pull request that does so, and the photo records in the same request would wait with it. So whoever reads `failed/` finds only final failures, one per piece and platform. A final record beats an open one.

| What happens | What the lane does |
|---|---|
| A platform refuses, or the upload fails | `retrying`. Only that platform is tried again, three times in all, then it is `failed` |
| The publish call gets no clear answer, or the run is killed during it | `unclear`. It was already written before the call. Nothing is sent again |
| Later, an `unclear` piece (10 minutes or more) | The platform is asked. Live: recorded as posted. Not live: one last try. No answer: held, red after 24 hours, given up after 48 hours with "check by hand" |
| The whole run is lost, with its records | Before every publish Instagram and Facebook are searched for the caption, among everything posted since this piece could first go out. Live: recorded, not posted. There, but with a status we do not know: `unclear`. A list that cannot be read to the end: nothing is sent |
| TikTok is unclear, `POST_HELD` included | A dry run with the same key looks it up. If that finds nothing a person looks. It is never sent again |
| TikTok refuses it for certain (`POST_FAILED`, not uncertain) | `retrying`, with a new key, because Zernio keeps the refused post under the old one |
| `SOCIAL_FREEZE` is set while a reel uploads | It is read live right before every publish call. Set, or not readable: nothing is posted, no try is spent, the piece stays |
| One platform is not set up or is down | That platform says so. The others go on |
| The store does not answer | The piece waits; no try is spent |
| The stored file is not the approved one | It is downloaded once more. Still different: refused for good. Nothing is sent |
| A queue file is malformed (no targets, an unknown one) | It fails alone, with an alert. The reels behind it go on |
| Facebook accepts it, then fails to process it | `retrying`. A reel counts as posted there only when the Page says published |

Alerts are the photo alerts: a failed, unclear, stale or long-held reel makes the poster run red, which raises the same issue and email.

## Where the video lives

As an asset of one GitHub release, `social-reels`. Not in git and not in Git LFS, because an LFS object can only be removed by GitHub support or by deleting the repo.

- **Limits:** 1,000 files per release, 2 GiB per file, no limit on total size or downloads.
- **Cost:** none. 10 videos of 8 MB a week is about 80 MB a week and 4.2 GB a year, but only about five weeks, some 400 MB, is ever kept.
- **Clean-up:** each `add` deletes videos older than 30 days. `store-reel.mjs prune` does only that. A video is kept, whatever its age, while its piece is queued (here, on `main` or on any open pull request) or still open in `social/reel-state/`. When one of those cannot be read, nothing is deleted.
- Posters (about 0.2 MB) stay in Git LFS like the photo library: Instagram fetches the cover by address, and that host is proven for it.

## Rehearsal

`node scripts/social/rehearse-reel.mjs social/queue/<id>.json` runs the whole path and publishes nothing: gates, download, hash, frames, sources, signature, and the real lane with the publish calls taken out. It works with the switches off. `--out <folder>` keeps the frames, `--judge` also asks the judge.

`social-reel-rehearsal.yml` (by hand, `main` only) does the same with the real keys. With `upload` it sends the video to every platform up to the last step: Instagram containers that are never published (one for each way below, with a line that says which way works), a Facebook upload that is never finished, a TikTok dry run. It also proves that the freeze can be read live.

What a rehearsal with `upload` leaves behind: the containers and the unfinished upload at Meta, which are never published, and one copy of the video at Zernio, at an address that nobody is told but that is not protected. Zernio drops it after 7 days (`docs/social/tiktok.md`). The video in the release, the draft branch and the run's log are public anyway, because the repo is.

## Two things worth knowing

**How Instagram gets the video.** Two ways are built; the second is tried when the first fails.

1. Direct upload. Meta says this is "available only for apps that have implemented Facebook Login for Business" ([resumable uploads](https://developers.facebook.com/docs/instagram-platform/content-publishing/resumable-uploads)). We post through `graph.facebook.com` with a Facebook login, but whether our app counts is **not known**.
2. A public address that Instagram downloads from (`video_url`, "it must be on a public server", [content publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing)). We give the address that the release link leads to. Here Instagram reads the file itself, so our hash check covers our own download, not theirs.

The rehearsal settles it.

**How the freeze is read live.** Only a broad token may read a repo variable (the job token gets a 403). It is given to one small process, `scripts/social/freeze-reader.mjs`, started in a step of its own. The poster asks it through a folder and does not get the token in its environment, and neither do ffmpeg and ffprobe. The checkout still keeps the same token on the runner's disk, because the pushes at the end of the job need it. No answer counts as frozen. If the variable was deleted (GitHub answers 404), the reader asks for the list of all variables; only a complete list without the name counts as not frozen. So the freeze must be set as the repository variable (`scripts/ops/set-switch.mjs` does that): one on the environment or the organisation is not seen here.

**When the freeze cannot be read**, every reel, carousel and story waits. While `SOCIAL_VIDEO_ENABLED`, `SOCIAL_CAROUSEL_ENABLED` or `SOCIAL_STORIES_ENABLED` is on, each poster run therefore tries it three times, also with nothing due, and `scripts/watchdog/freeze-read-alert.mjs` opens one alert that closes itself. It asks the same reader, so no further step gets the token.

## Who approves a reel (accepted by the owner, 2026-12-14)

Tree clears his own photo drafts. For reels the owner accepted the plan below on 2026-12-14. If it is ever taken back, **no reel can be approved by anyone, on any path**: it gets no message, Tree's workflow refuses it, and a signature on one is refused when it is written, when it is merged and when it is posted.

**The plan** (`REEL_PLAN_ACCEPTED` in `scripts/social/lib/reel-policy.mjs`). It holds for carousels too, with their pictures in place of the video ([`carousels.md`](carousels.md)):

1. When the judge has passed it, each reel gets its own message in the existing approval channel, with the video itself, its length and platforms, from when and until when it can go out, the whole caption, and links to the stories it is made from. The file is checked against the hash in the draft before it is sent. If Discord does not keep all of it, the message is deleted and the run is red. A reel that still has no message 90 minutes after its last commit, because the scores failed, the judge never ran or the judge does not take its branch, is named once in the channel and on the PR, with the reason and the next step (`scripts/social/withheld-notice.mjs`, run beside each poll). An approved piece of any of the three kinds that went nowhere is named once as well: its PR is still open 90 minutes after the stamp or at its end, a platform gave it up, or its time passed in the queue.
2. Only a ✅ on that message counts. Not one on a message for the whole PR, for several items, or without the right video. The poll looks at the file on the message each time (its name, which holds part of the hash, and its size), so a broken message that could not be deleted cannot approve anything. The signature names the message and the hash of the video. A ✅ after the reel expired does nothing. When a ✅ does not count, the channel says why. If it says the file was changed, the reel needs a new message: `gh workflow run social-approval-notify.yml -f pr=<number>`, or wait for the daily digest (due 18:07 UTC, often hours late). Re-running an old run does not help, because it names the old commit.
3. Only the founder who takes the decisions counts (`REEL_APPROVERS`, one Discord id). His ❌ or reply rejects a reel on any message. On a reel's own message the other founder's ✅, ❌, ✏️ or reply does nothing. For photos both still count.
4. Until 2026-12-17 he approved the first five reels himself (`OWNER_APPROVES_FIRST`: five reels, three carousels, five stories). That count no longer applies to a `peer-review` stamp: with `SOCIAL_JUDGE_KEY` set, `stamp-tree-auto.mjs` approves a reel, carousel or story once the judge and the peer review pass (`treeReelRefusal` with `peerReviewed`). The count still applies only on the old `tree-auto` path without the judge key, which refuses reels anyway.
5. The judge is required, with no exception when its key is missing, and all draft checks stay. Points 1 to 3 now describe the message of the owner's optional ✅ override; no piece waits for it (2026-12-21), and every piece gets the heads-up instead, sent by `social-tree-approve.yml` right before the merge (`scripts/social/peer-heads-up.mjs`), and a reply or ❌ on it stops the piece.

What is left to switch on: [`switching-on.md`](switching-on.md).

**What this cannot do**

- The switch, the number five and the ids are constants in the code. Any merged PR can change them, as for photos today. `watchdog.yml` compares them with `docs/decisions.md` every day and raises an alert when they differ. That makes a change loud; it does not prevent it, and a PR that also edits the decision is not caught.
- A reel that was posted and then taken down by hand still counts towards the five. Nothing tells us: the record in `social/posted/` is never changed, and nobody looks the post up again.

## Switching on

The order, what each switch needs, how to check it and how to go back: [`switching-on.md`](switching-on.md).

## Not built yet

- The alert for a story that is withdrawn after its reel went out. Every posted record already holds `sources` and `url`.
- A reel on X, which needs a 720x1280 copy.
- Making the queue item automatically from a finished studio render.
