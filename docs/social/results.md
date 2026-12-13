# Results: what each reel did, the mix, and the alarm

Three things that run on their own, with no AI and no write to any platform:

1. **Numbers.** `growth-snapshot.yml`, daily: one record per post in `social/metrics/posts/<YYYY-MM>/<postId>.json`, plus `social/metrics/reels/health.json` and `mix.json`.
2. **Summary.** `scripts/social/weekly-scorecard.mjs`: a reel block under the weekly scorecard, so it is in Tree's Monday report and in #longlive-tree. No reels yet, no block.
3. **Alarm.** `scripts/watchdog/check-social-engine.mjs`, daily in `watchdog.yml`.

`scripts/social/lib/reel-records.mjs` is the only file that reads the reel lane's records. Those are final; nothing here changes or deletes one. A piece that is still being retried has no record on `main`, so it counts as waiting.

## Which numbers

Checked in the official docs on 2026-12-13. X is left out: its numbers cost money.

| Number | Instagram reel | Facebook reel | TikTok |
|---|---|---|---|
| Reach | `reach` | `post_total_media_view_unique`, else `post_impressions_unique` (Meta is removing it) | yes |
| Views | `views` | `fb_reels_total_plays`, else `blue_reels_play_count` | yes |
| Average watch time | `ig_reels_avg_watch_time` | `post_video_avg_time_watched` | yes |
| Past 3 seconds | 100 minus `reels_skip_rate` (Meta: an estimate) | second 3 of `post_video_retention_graph` | second 3 of the retention curve |
| Likes, comments | yes | yes | yes |
| Shares | `shares` | `post_video_social_actions` | yes |
| Saves | `saved` | not offered | yes |
| Follows | not offered for reels | `post_video_followers` | yes |
| Profile visits | not offered for reels | not offered | yes |

- **Facebook gives only likes and comments today.** The rest needs the permission `read_insights`, which our key lacks (HUMAN-ACTIONS #187).
- Meta can be two days late. TikTok's reach, saves, follows, profile visits and watch data come 24 to 48 hours after posting and read 0 until then, so they count as "not there yet" until reach is above 0.
- Meta does not document the unit of `ig_reels_avg_watch_time`. We read it as milliseconds. A result that cannot fit the length of the video is stored as failed, not as a number.
- A reel is read daily for a week, then every third day, until it is 30 days old.

### Four different states

Each number has an entry in `status`:

| State | Meaning | Value |
|---|---|---|
| `ok` | The platform gave this number. It can be 0 | the number |
| `pending` | Asked, nothing there yet | last good one, or `null` |
| `not_offered` | The platform does not give it, or not to our key | last good one, or `null` |
| `failed` | The read went wrong | last good one, or `null` |

Only `ok` changes a stored number; `readAt` says when that was. Reach or views that fall from above 0 to 0 are taken for a bad answer.

### Visits to the site per piece: not measured

The site counts visits by kind of campaign, not by piece (`apps/web/lib/campaign-visit.ts`), and Vercel's own report by campaign needs a paid plan. Two things are missing: a tag per piece in the caption link, and a counter that stores it for a limited list of pieces. Links in Instagram and TikTok captions cannot be clicked either, so the count would stay small. The summary says it is not measured.

## The summary

- A piece is judged once its numbers are 72 hours old, in the week that happens. So a weekend piece is judged a week later, not never.
- "Won" and "Flopped" need at least three pieces with 50 views and a watch time, and a lead of 25% over or under the usual result on the same platform. Otherwise it says why there is no call.
- The first targets are those of the growth plan, section 8. Below five pieces: "not enough data yet".

## The mix

`social/metrics/reels/mix.json` divides the open reel slots over the formats. It is decided once a week, on Sunday, for the Monday plan. The planner reads it with `loadMix(root)` from `scripts/social/lib/reel-mix.mjs` and gets `shares`, `dropped` and `reasons`. A missing or damaged file gives the starting mix of the plan.

| Rule | Value |
|---|---|
| Judged on | the last 28 days, 56 for a once-a-week format |
| Minimum | 5 pieces, each with 50 views on a platform |
| Score | part of the video watched, against the usual on that platform; follows count too once there are enough |
| Most it moves | 20% of all slots a week |
| Lead needed | it must hold when any single piece is left out |
| Floor | 5% for every format that is not dropped, so it can still prove itself |
| Dropped | below half of the median for three weeks, with new pieces each week and at least three judged formats |

It cannot change daily caps, the list of formats, once-a-week limits or topics: `loadMix` passes nothing else on, and those live in `strategy-params.json`, `reel-formats.mjs` and `guardrails.md`.

A queue item needs `format` (`site-cut`, `on-this-day`, `clue-file`, `this-week`, `then-now`, `news-flash`), or a campaign that starts with one. Without it the piece is measured but teaches the mix nothing.

To bring a redesigned format back: in `mix.json` take it out of `dropped`, set its `lowWeeks` to 0 and give it a share.

## The alarm

One title per problem. It opens once and closes itself, by the same route as the photo alarms (`scripts/watchdog/upsert-alert.sh`).

| Alert | When |
|---|---|
| No reel published | 48 hours without a reel although one was approved and due all that time |
| Failing, per platform | three tries failed there since the last success. Seen when a piece is given up, so on the third try of one piece |
| Reached nobody, per platform | the last five reels, each at least 72 hours old, have a real 0. A missing number is not a 0 |
| Access key ends soon | 10 days before the Meta key or its data access ends, or after |
| Numbers not read | the snapshot has not landed for 72 hours although reels are out |

- **While reels are off, or `SOCIAL_FREEZE` is set, only the key can alarm;** photos need it too. Other open reel alerts close.
- After switching on, silence counts only from that moment.
- If one failing platform explains the silence, only that alert opens.
- TikTok's key has no end date that we can read.
- Without `--alerts` the script only prints.
