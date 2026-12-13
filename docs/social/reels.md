# Reels: from a finished file to a published post

**State: built, switched off.** Nothing here posts until the steps under "Switching on" are done. A reel is our own render of the site, 5 to 20 seconds, with music our own code made. Owner decision and rules: `docs/decisions.md` 2026-12-13, guardrails: `docs/social/guardrails.md`.

This is not the older silent library video (`mediaKind: "video"`, `pipeline.md` § Video). That kind is unchanged and still cannot be queued.

## The path

1. **Store it.** `node scripts/social/reel-store.mjs add --id <id> --video <file.mp4> --poster <file.jpg>` checks the file, uploads the video, copies the poster to `apps/web/public/social/library/reels/<id>.jpg` and prints the fields for the queue item. From then on the file is public.
2. **Queue it.** One file, `social/queue/<id>.json`, on a `tree/draft/*` branch with the poster. No video file goes into the PR; the approve gate refuses one.
3. **Judge.** `social-draft-judge.yml` downloads the video, checks its hash and bounds, and shows the judge 12 evenly spaced frames, the caption, the on-screen text and the text of every source story. If any of these cannot be read there is no score, and without a score there is no approval. A reel is never rewritten: its words are in the video.
4. **Approve.** `social-tree-approve.yml`, as for photos. The signature covers the video's hash, the poster, the caption, the platforms, the dates, the on-screen text and the sources.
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
| `body` | Caption, at most 2,200 characters |
| `media` | Exactly the poster |
| `video` | `sha256`, `bytes`, `durationSec`, `width`, `height` |
| `onScreenText` | Every line shown, in order |
| `format` | One of the formats in [`results.md`](results.md). Optional, but without it the piece teaches the mix nothing |
| `sources` | Ids of the site stories it is made from. They stay in each posted record |
| `critique` | As for photos |

Limits are the library's (`VIDEO_BOUNDS`): 1080x1920 or 720x1280, 30 fps, at most 8 MB. Nothing had to be raised. New is that a reel must have one stereo 48 kHz AAC track.

## Slots and order

- At most `reels.maxPerPlatformPerDay` (`social/strategy-params.json`, now 1) per platform per UTC day. The code never goes over 2. An unclear reel counts, because it may be live.
- Reels and photos do not use each other's slot. One run sends at most one piece, and none when it already posted a photo.
- **TikTok gets a run of its own**, after Instagram and Facebook, because one TikTok post can take 20 minutes. So it never delays the other two, and their records are already saved. It can hold up the next photo run by those 20 minutes. The poster job has no time limit of its own; do not give it one under 45 minutes.
- Order: news, dated, the rest; then the oldest first.
- News is dropped 48 hours after `scheduledAt`, a dated piece at `expiresAt`, any other piece after 14 days. A dropped piece raises an alert and is never posted late.

## Never twice, never lost

The key is piece + platform. Each has its own record, written before the next platform is tried: `social/posted/<id>--<platform>.json`, or `social/failed/<id>--<platform>.json` with a `state`.

| What happens | What the lane does |
|---|---|
| A platform refuses, or the upload fails | `retrying`. Only that platform is tried again, three times in all, then `failed` |
| The publish call gets no clear answer, or the run is killed during it | `unclear`. It was already written before the call. Nothing is sent again |
| Later, an `unclear` piece (10 minutes or more) | The platform is asked. Live: recorded as posted. Not live: one last try. No answer: held, red after 24 hours, given up after 48 hours with "check by hand" |
| The whole run is lost, with its records | Before every publish Instagram and Facebook are searched for the caption. A match is recorded, not posted |
| TikTok is unclear, `POST_HELD` included | When Zernio named the post, it is read until its address is there. Otherwise a dry run with the same key looks it up. If that finds nothing a person looks. It is never sent again |
| TikTok refuses it for certain (`POST_FAILED`, not uncertain) | `retrying`, with a new key, because Zernio keeps the refused post under the old one |
| `SOCIAL_FREEZE` is set while a reel uploads | It is read live right before every publish call. Set, or not readable: nothing is posted, no try is spent, the piece stays |
| One platform is not set up or is down | That platform says so. The others go on |
| The store does not answer | The piece waits; no try is spent |
| The stored file is not the approved one | Refused for good. Nothing is sent |
| Facebook accepts it, then fails to process it | `retrying`. A reel counts as posted there only when the Page says published |

Alerts are the photo alerts: a failed, unclear, stale or long-held reel makes the poster run red, which raises the same issue and email.

## Where the video lives

As an asset of one GitHub release, `social-reels`. Not in git and not in Git LFS, because an LFS object can only be removed by GitHub support or by deleting the repo.

- **Limits:** 1,000 files per release, 2 GiB per file, no limit on total size or downloads.
- **Cost:** none. 10 videos of 8 MB a week is about 80 MB a week and 4.2 GB a year, but only about five weeks, some 400 MB, is ever kept.
- **Clean-up:** each `add` deletes videos older than 30 days. `reel-store.mjs prune` does only that. No piece waits longer than 14 days, so a needed file is never deleted.
- Posters (about 0.2 MB) stay in Git LFS like the photo library: Instagram fetches the cover by address, and that host is proven for it.

## Rehearsal

`node scripts/social/rehearse-reel.mjs social/queue/<id>.json` runs the whole path and publishes nothing: gates, download, hash, frames, sources, signature, and the real lane with the publish calls taken out. It works with the switches off. `--out <folder>` keeps the frames, `--judge` also asks the judge.

`social-reel-rehearsal.yml` (by hand, `main` only) does the same with the real keys. With `upload` it sends the video to every platform up to the last step: an Instagram container that is never published, a Facebook upload that is never finished, a TikTok dry run. It also proves that the freeze can be read live (`SOCIAL_POSTER_PAT`, because the job token may not read variables).

## Switching on

In this order. Each step alone posts nothing until the last one.

1. The owner has seen and heard the first reels and says yes. Then row 5 of `docs/social/guardrails.md` changes; it is his.
2. Put one reel on a `tree/draft/*` branch and run `social-reel-rehearsal.yml` with `upload` on. All lines must say `ok`.
3. Add `"reel"` to `media.allowedKinds` in `social/strategy-params.json`, with the reason in `why`. Drafts can now be judged and approved.
4. Set the repo variable `SOCIAL_VIDEO_ENABLED` to `true` with `scripts/ops/set-switch.mjs`. The next run posts.

TikTok also needs `ZERNIO_API_KEY` in the `social` environment and `lib/platforms-tiktok.mjs`. Leave `tiktok` out of `targets` until both are there: a piece that names it is reported every run.

To stop: set `SOCIAL_VIDEO_ENABLED` to anything else. `SOCIAL_FREEZE` stops photos too.

## Not built yet

- The alert for a story that is withdrawn after its reel went out. Every posted record already holds `sources` and `url`.
- A reel on X, which needs a 720x1280 copy.
- Making the queue item automatically from a finished studio render.
