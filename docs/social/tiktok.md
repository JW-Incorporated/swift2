# TikTok through Zernio

Posts one finished video to **@long.live.taylor2**. Built 2026-12-13. The reel poster calls it (`tiktokAdapter` in `lib/platforms-reel.mjs`, run by the reel lane in `social-poster.yml`). As of 2026-12-17 **nothing has been posted with it yet**. Channel policy and crisis stop: `docs/decisions.md`, 2026-12-13 "TikTok becomes a channel". When it starts: the 2026-12-17 entry "Reels go to TikTok automatically". Zernio's docs: <https://docs.zernio.com/platforms/tiktok/posts.md>.

## When reels go there

A dated switch in code, `lib/tiktok-rollout.mjs`. No new variable. A day begins at midnight Pacific, the owner's time zone: 08:00 UTC (`DAY_STARTS_UTC`).

| From (midnight Pacific = 08:00 UTC) | What goes to TikTok |
|---|---|
| before 2026-12-22 | nothing |
| 2026-12-22 | one reel: the first approved one the lane reaches. The rest of that week go to Instagram and Facebook only and leave no TikTok record |
| 2026-12-28 | every reel |

- **The planner** (`planner/record.mjs`) names `tiktok` in `targets` for every piece planned for 12-22 or later. So does the series opener (`series-drafts.mjs`) for a Blank Spaces reel in `social/scheduled/` when it opens the draft, whatever the staged file says. The staged files themselves are not changed. The approval signs `targets`, so the stamp that lets a piece out covers TikTok too, peer-review stamps included.
- **The reel lane** (`lib/reel-lane.mjs`) holds TikTok back by date and, in the first week, while another piece already has a TikTok record. It sends TikTok in a run of its own, after Instagram and Facebook are recorded, so a TikTok failure never holds them back. The reel slot counts for TikTok too: one a day and four a week.
- **A failed first try uses up the first week.** Once a piece has a TikTok record (retrying, unclear or failed), no other piece goes to TikTok before 12-28; only that piece's own retries do. This is on purpose: a fault shows on one post, not on several. Tested in `tiktok-rollout.test.ts`.
- **Pieces queued before this went live keep their old targets.** A regular planner piece that was already in `social/queue/` or in a draft PR without `tiktok` never goes to TikTok, because its signed targets cannot change. Only pieces planned after the merge get TikTok. Blank Spaces series reels are not affected: their targets are set when their draft opens.
- **Same video, same caption** as on Instagram, with its fan-made line, and the "Promotional content" label below. `SOCIAL_VIDEO_ENABLED`, `media.allowedKinds` and `SOCIAL_FREEZE` stop it like every reel.
- **Comments:** the owner answers them in the app. From 12-22 the reply notifier posts each new TikTok comment to the social Discord channel, read-only (#7862, `docs/social/pipeline.md` › Reply notifier).

## How to call it

```js
import { postTikTokVideo, readTikTokStats } from './lib/platforms-tiktok.mjs';
const { postId, publicUrl } = await postTikTokVideo(
  { videoPath, caption, idempotencyKey, dryRun },
  { fetch, apiKey: process.env.ZERNIO_API_KEY, sleep, log },
);
const numbers = await readTikTokStats({ postId }, { fetch, apiKey: process.env.ZERNIO_API_KEY });
```

- `dryRun` must be exactly `true` or `false`. A dry run uploads the file, runs Zernio's own dry run and returns both values as `null`.
- `idempotencyKey` is fixed per piece. Calling again with a used key returns the first post and never makes a second one.
- Optional: `disclosure`, `allowComment`, `allowDuet`, `allowStitch` (all three on by default; a setting the owner switched off in the app stays off).
- The caller must pass the repo variable into its environment (`SOCIAL_FREEZE: ${{ vars.SOCIAL_FREEZE }}`). With it set, a real post is refused; without that line the connector cannot see the freeze. It is checked at the start and again right before the real post. A running step's environment never changes, so to catch a freeze set during the upload, also pass `isFrozen` in the second argument: an async function that reads the variable live. If it fails or hangs, nothing is posted.
- **One run ends within 20 minutes**, enforced by the code (`TIKTOK_TIME`), so give the job at least 25. Checks, upload and dry run get 8; if they use that up, the video is not posted. The other 12 are kept for the post and its result. A dry run ends within 8 minutes.

## What happens, in order

1. The file is checked: complete mp4, one upright 9:16 picture at least 540 wide, 3 to 60 s, 10 KB to 200 MB. The caption has at most 2,200 characters.
2. The account is looked up: exactly one, platform TikTok, name exactly ours, and its profile address an https tiktok.com one with our name (a missing or unreadable address refuses). Then: was this key used before, is the account able to post, what does TikTok allow it today, are there 15 videos from the last 24 hours or still waiting at Zernio, however old.
3. Upload to the https address Zernio gives. The key is not sent there and redirects are refused.
4. Zernio's dry run must say yes for our account.
5. The real post, sent once and never repeated. If the answer is unclear, the post is looked up by its key for a minute.
6. Wait up to 10 minutes, within the 20 in all, for the public address, which must be on our account.

## When it throws

Every error has `code`, `uncertain` and, when known, Zernio's `postId`. **`uncertain: true` means the video may already be public: never send it again under a new key without looking at the profile.**

| Code | Uncertain | Meaning |
|---|---|---|
| `NO_API_KEY`, `INVALID_INPUT`, `INVALID_VIDEO`, `FROZEN` | no | Refused before any call |
| `ACCOUNT_NOT_FOUND`, `ACCOUNT_AMBIGUOUS`, `ACCOUNT_MISMATCH`, `ACCOUNT_CHECK_FAILED`, `ACCOUNT_UNHEALTHY` | no | Not certainly our account, or it cannot post now |
| `DAILY_LIMIT`, `LIMIT_CHECK_FAILED`, `LOOKUP_FAILED`, `DISCLOSURE_UNAVAILABLE` | no | The limit of 15 a day, or a check that could not be made |
| `UPLOAD_FAILED`, `UPLOAD_REFUSED`, `DRY_RUN_REFUSED`, `OUT_OF_TIME` | no | Stopped before the real post |
| `POST_REFUSED`, `RATE_LIMITED` | no | Zernio said no and created nothing |
| `POST_FAILED` | depends | TikTok refused it (no), or the reason leaves room for doubt (yes). Zernio keeps the failed post under this key, so a new attempt needs a new key |
| `ADDRESS_PENDING` | yes | TikTok has it, no address yet. Call again with the same key |
| `POST_HELD` | yes | Still at Zernio, in a known or unknown waiting state. It may publish it by itself at any time. Call again with the same key |
| `POST_UNCONFIRMED`, `DUPLICATE_CONTENT`, `DUPLICATE_POSTS`, `POST_CANCELLED`, `POST_REMOVED`, `WRONG_POST`, `WRONG_ADDRESS`, `DRY_RUN_POSTED` | yes | Look at the profile first |

`uncertain: false` speaks about the call that threw. If an earlier call with the same key was uncertain, it still is.

## The "Promotional content" label

TikTok requires commercial content to be disclosed and counts content "that promotes your brand"; its "Your brand" choice means "you are promoting yourself or your own business". Our videos show off our own site, so the default is `brand_organic`, which puts the public label "Promotional content" on the post. `none` is only for a video that does not promote the site. The label also means TikTok's commercial music rules apply; we use only our own music. Sources: [Community Guidelines](https://www.tiktok.com/community-guidelines/en/accounts-features/), [Content Sharing Guidelines](https://developers.tiktok.com/docs/en/content-sharing-guidelines).

## Deleting a post

**Zernio cannot delete a published TikTok video** (its unpublish call does not support TikTok), and neither can our code.

- Public video: the owner deletes it in the TikTok app (open the video, Share, Delete).
- Held or waiting post (`POST_HELD`): delete the post in Zernio's dashboard, which stops it unless sending has already started.

## Numbers

`readTikTokStats` gives views, likes, comments, shares, average watch time, reach, saves, follows, profile visits and the share still watching after 3 seconds, after the same account check. A number not reported yet is `null`. TikTok sends the last five 24 to 48 hours after posting and they read 0 until then, so they stay `null` until reach is above 0. Average watch time needs an account connected through TikTok's business app, which the docs say every new connection is. The daily snapshot stores them: [`results.md`](results.md).

## The key and the rehearsal

The key is the secret `ZERNIO_API_KEY` in the GitHub environment `social`, limited to the Long Live profile. Limited keys start with `zrk_`, so no code checks a prefix.

`social-tiktok-rehearsal.yml` (by hand, and by itself on 12-21 at 14:41 UTC, the day before the first real post; `main` only, no inputs) runs steps 1 to 4 with a test clip. It cannot post: the script has no switch for it, and its network layer refuses any create call that is not a dry run. Run it after the key or the connection changes. It ends within 8 minutes; the job has 15.

**If it fails with `ACCOUNT_MISMATCH`**, the message says whether Zernio supplied no profile address at all or one we cannot read, and what else could confirm the account. The docs describe `profileUrl` for every account but show no TikTok example. The other witnesses they offer are `platformUserId` (TikTok's fixed id for the account, which we would have to record first) and the addresses of the account's latest TikTok videos (empty until there is one).

**What it cannot prove**, because Zernio's dry run always says yes for accounts connected through TikTok's business app:

- that TikTok accepts our video, caption and label, and that the label shows as expected;
- how long the public address takes, and its exact form;
- that a lost answer can really be found again by its key;
- that the numbers arrive.

## Good to know

- Zernio calls API v1, used here, "legacy". It gets fixes until 2027-03-07 and the docs say it keeps working after that. v2 lives on another host (`api.zernio.com`) with other shapes; moving is its own change.
- Past 15 videos in 24 hours Zernio does not refuse. It holds the video and publishes it later, so the connector counts first.
- A dry run leaves an unused upload behind; Zernio drops it after 7 days.
