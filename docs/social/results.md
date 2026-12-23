# Results: what each reel did, the mix, and the alarm

Four things that run on their own, with no AI and no write to any platform:

1. **Numbers.** `growth-snapshot.yml`, daily: one record per reel in `social/metrics/posts/<YYYY-MM>/<postId>.json`, plus `social/metrics/reels/health.json` and `mix.json`. Photos keep their own reader and records, unchanged.
2. **Summary.** `scripts/social/weekly-scorecard.mjs`: a reel block under the weekly scorecard, so it is in Tree's Monday report and in #longlive-tree. No reels yet, no block.
3. **The owner's week.** `scripts/social/lib/week-funnel.mjs`: one block at the top of the Monday brief in #longlive-tree, for the seven whole days before. Per format (reels, swipe posts, stories) whose lane is on: made, passed by the judge, approved, posted, with links, and why a piece was turned down or not sent. Made, passed and approved are about the drafts of that week, as they stand when the brief is written; posted is what went out in it. A format that made pieces and posted none is the first line. "Passed by the judge" means the four scores and the peer review, which has been the gate since 2026-12-17: a piece it holds as a repeat, as not engaging, as not in a fan's voice or on its facts has not passed, is not counted as still on the way, and is listed with that reason (until 2026-12-23 a repeat counted as passed and on the way, and a piece held as not engaging was listed with no reason). Every platform a reel can go to has its name here, YouTube too. It reads the draft PRs, the reel planner's artifacts, `social/{posted,failed}` and the feedback ledger and keeps nothing. If one of them cannot be read, it says so and shows no numbers. All lanes off, no block.
4. **Alarm.** `scripts/watchdog/check-social-engine.mjs`, daily in `watchdog.yml`.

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

- **Facebook gives only likes and comments today.** The rest needs the permission `read_insights`, which our key lacks ([below](#letting-us-read-facebook-reels)).
- Meta can be two days late. TikTok's reach, saves, follows, profile visits and watch data come 24 to 48 hours after posting and read 0 until then, so they count as "not there yet" until reach is above 0.
- Meta does not document the unit of `ig_reels_avg_watch_time`. We read it as milliseconds. A result that cannot fit the length of the video is stored as failed, not as a number. The same goes for a share past 3 seconds that looks like the other unit (a fraction instead of a percentage, or the reverse).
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

### Letting us read Facebook reels

Not needed until reels run on Facebook. It means replacing the key that also posts our photos, so a wrong one stops all posting.

1. In the Graph API Explorer pick the Long Live app. **It starts with nothing ticked**, so tick every permission of this list, not only the new ones:
   - the ones the key had on 2026-12-07: `pages_show_list`, `business_management`, `pages_messaging`, `instagram_basic`, `instagram_manage_comments`, `instagram_manage_insights`, `instagram_content_publish`, `whatsapp_business_management`, `instagram_manage_messages`, `pages_read_engagement`, `pages_manage_metadata`, `pages_read_user_content`, `pages_manage_posts`, `whatsapp_business_messaging`, `instagram_manage_contents`
   - new: `read_insights` and `pages_manage_engagement`. Meta's page on [video insights](https://developers.facebook.com/docs/graph-api/reference/video/video_insights/) asks for both, and for a key made by somebody who has the `ANALYZE` task on the Page.
2. Make it long-lived, as for the key before it.
3. **Test the new key before it replaces anything**, in the Explorer, with reads only: `me/permissions` must show every permission above as `granted`; `<page id>?fields=access_token` must return a Page key; `<instagram account id>/content_publishing_limit` must answer without an error.
4. Keep the old key at hand, then replace the secret `IG_ACCESS_TOKEN` and run `ig-token-scopes.yml`. If it is red, put the old key back.

### Visits to the site per piece: not measured

The site counts visits by kind of campaign and by channel, not by piece (`apps/web/lib/campaign-visit.ts`, scope `utm-visit:<family>:<source>`; older rows are `utm-visit:<family>` and read as channel `unknown`). The posters tag every site link with the outlet it is sent to (`scripts/social/lib/caption-links.mjs`). Vercel's own report by campaign needs a paid plan. Two things are missing: a tag per piece in the caption link, and a counter that stores it for a limited list of pieces. Links in Instagram and TikTok captions cannot be clicked either, so the count would stay small. The summary says it is not measured.

## The summary

- A piece is judged once its numbers are 72 hours old, in the week that happens. So a weekend piece is judged a week later, not never.
- "Won" and "Flopped" need as many pieces as the mix does: five that settled that week, with 50 views and a watch time. The winner also needs a lead of 25% over the usual result on the same platform. Otherwise it says "too early to say" and how many there were.
- The first targets are those of the growth plan, section 8. Below five pieces: "not enough data yet". A piece counts once, however many platforms it is on. Pieces that are left out are counted in the text, and a missed goal is never rounded up to a met one.

## What the writers are given

Since 2026-12-21 the numbers go back to the two writers, every day, with no person and no model in between (`scripts/social/lib/piece-results.mjs`, tests beside it):

- **What:** the pieces of the seven whole UTC days before today, ranked by views (reach where a platform gives no views): at most three that did best and three that did worst. Each has its kind, platform, day, first line, views, reach, for a video the average watch time of its length and the share that stayed past 3 seconds, and likes, comments, saves and shares when there were any.
- **From:** the per-piece files `growth-snapshot.yml` commits daily (`social/metrics/posts/`), `social/posted/`, and for site visits the newest `social/metrics/weekly/<week>.json` of Thursday's `collect.mjs`. Site visits are the count of the piece's campaign family for that week, said to be shared by all its pieces; per piece they are not measured (above). Without a weekly file it says so.
- **Honest lists:** a number that was not measured is left out, never shown as 0. A piece on several platforms is one row. A piece is never on both lists. A piece at the lowest score is never called best, and when many tie at the bottom the newest are listed and the tie is said. Fewer than two measured pieces, or all the same score: no list, and a sentence why.
- **Tree** gets it as `results` in `.scratch/tree-inputs.json` (daily draft, event draft and weekly plan share that file); his daily and weekly prompts tell him to take subject, detail and opening from the best and not to open like the worst.
- **The caption writer** gets it as a `<results>` block in its message (`captions/write.mjs`), marked as data, with the order that no number and no word of it may reach a caption.
- Thursday's Discord list of best and worst uses the same ranking function.

## The mix

`social/metrics/reels/mix.json` divides the open reel slots over the formats. It is decided once a week, on Sunday, for the Monday plan. The planner reads it with `loadMix(root)` from `scripts/social/lib/reel-mix.mjs` and gets `shares`, `dropped` and `reasons`. It starts with the Start column of the growth plan, section 3: 3 site cuts, 2 On this day, 1 of each other.

**"Not enough data" is the normal answer in the first months.** With about nine pieces a week and few viewers, most differences are luck.

| Rule | Value |
|---|---|
| Judged on | pieces of the last 12 weeks, and only those posted since the last move. Each piece leads to one move at most |
| Minimum | 5 pieces of a format with 50 views each, and 10 of the others |
| Score of a piece | part of the video watched, against the usual on that platform; follows count for 30% once there are 30 |
| Proof | a rank test of the format against all others must reach 2.8 (`PROOF`). It looks at the order only, so one viral piece is no proof |
| Most it moves | 20% of all slots a week |
| Floor | 10% for every format that is not dropped, about a piece a week, so it can be judged again |
| No proof | every week 5% of the way back to the starting mix |
| Dropped | below half of the median and proven worse, three weeks in a row, with new pieces each week and at least three judged formats |
| Second trial | 8 weeks after it was dropped, at the floor, judged on new pieces only |

### How often it is wrong

Measured by simulation with the planner's nine pieces a week; `reel-mix-simulation.test.ts` repeats the main part of it. "Spread" is how much equal pieces differ in watch time. We do not know ours yet. Every invented piece has at least 80 views; as long as many of ours stay under 50, it takes longer.

| | Spread 20% | Spread 40% | Spread 70% |
|---|---|---|---|
| **Five equal formats** (500 seeds, 26 weeks): decisions that moved the mix | 0.6% | 0.6% | 0.6% |
| The same: distance from the starting mix after 26 weeks, median and worst 5% | 0, 10% of the slots | 0, 10% | 0, 10% |
| **Site cut 50% better** (3 pieces a week): weeks until it gets more slots, median and slowest 20% | 4, 5 | 6, 8 | 9, 15 |
| **Clue file 50% better** (1 piece a week) | 7, 10 | 11, 20 | 19, 34 |

It cannot tell a better format from a better subject, season or week. It only knows which reels people kept watching.

It cannot change daily caps, the list of formats, once-a-week limits or topics: `loadMix` passes nothing else on, and those live in `strategy-params.json`, `reel-formats.mjs` and `guardrails.md`.

A queue item needs `format` (`site-cut`, `on-this-day`, `clue-file`, `this-week`, `then-now`, `news-flash`), or a campaign that starts with one. Without it the piece is measured but teaches the mix nothing.

**A damaged `mix.json` is never written over.** The planner gets the last good one (`mix.last-good.json`), nothing new is decided, the snapshot turns red and an alert asks for a person. To bring a redesigned format back early, set its date in `droppedAt` to more than 8 weeks ago.

## The alarm

One title per problem. It opens once and closes itself, by the same route as the photo alarms (`scripts/watchdog/upsert-alert.sh`).

| Alert | When |
|---|---|
| No reel published | 48 hours without a reel although one was approved and due all that time |
| Failing, per platform | three tries failed there since the last success. Seen when a piece is given up, so on the third try of one piece |
| Reached nobody, per platform | the last five reels, each at least 72 hours old, have a real 0. A number that is missing, still to come or old is not a 0. On TikTok this looks at views, because its reach reads 0 until it is ready |
| Access key ends soon | 10 days before the Meta key or its data access ends, or after |
| Nobody knows when the key ends | the key's end date was not read for 72 hours, or `health.json` is missing. Not before 2026-12-17, so that the snapshot had its first chance |
| Numbers not read | the snapshot has not landed for 72 hours; the last run got no number at all from a platform; a platform was not read for 4 days (a lost key); or a number we had, or need, is gone |
| Mix file damaged | `mix.json` cannot be read |
| The check itself fails | opened by the workflow step, also when the script does not even start |

- **While reels are off, or `SOCIAL_FREEZE` is set, only the two key alerts can open, and the check itself;** photos need it too. Other open reel alerts close.
- After switching on, silence counts only from that moment.
- If one failing platform explains the silence, only that alert opens.
- TikTok's key has no end date that we can read.
- When a part of the daily snapshot fails, the rest is still committed and the run ends red. Two red runs in a row raise the general "failed its last 2 scheduled runs" alert.
- Without `--alerts` the script only prints.

### Does every format still come out

The alerts above look at one stage each, and the planners' own alerts go to Marjorie, who restarts a planner without telling anyone. So between 2026-12-14 and 12-21 eleven reels, swipe posts and stories were drafted, one was published, no story ever went out, and the owner heard nothing. `scripts/watchdog/check-format-output.mjs` (daily, `watchdog.yml` step "Format output alarm") counts what came out, per format, and reaches the owner's channel by the route of the silence alarms (Marjorie row `social-silence`, class `escalate`).

| Format | Drafts are | 0 drafted for | 0 published for |
|---|---|---|---|
| Photo posts | `tree/draft/<date>` | 3 days | 3 days |
| News posts | `tree/draft/<date>-event-<n>` | 7 days in which Tree was handed a story at least a day ago and did not decline it (his `tree: declined for social` comment on the intake issue, read as the dispatcher reads it) | 7 days in which a news draft was opened at least two days ago |
| Reels | `tree/draft/reel-*` | 4 days (the reel planner's number) | 7 days |
| Swipe posts | `tree/draft/carousel-*` | 9 days (the format planner's number) | 14 days |
| Stories | `tree/draft/story-*` | 5 days (the format planner's number) | 7 days |

- One title per format, `Watchdog: <format> stopped coming out`, plus one for the check itself. Each opens once, stays quiet while it holds (`ALERT_IF_OPEN=skip`, like the silence alarms), and closes itself. The body names the leg and the funnel of the last 15 days (drafted, merged, closed unmerged, open, published).
- Published means a record in `social/posted/` for Instagram, X or Facebook, on main or on the poster's ledger branch. A piece on several platforms counts once.
- **Where the funnel stands every day.** The step's log has one line per format, alarm or not (`format-output: reel clear | The last 15 days: ...`), and since 2026-12-23 the lines of `scripts/watchdog/format-funnel.mjs` follow it, in the log and in an alert's body: the pieces published on each platform the format goes to, TikTok and YouTube included; how many of the 15 days' drafts the judge and the peer review judged, passed and held (the judge's last word on each, read from its PR comments with `verdictsOfPr` of `check-judge-pass-rate.mjs`, one call per draft PR the check has listed anyway); the checks they were held on; and the open drafts whose last word is a hold, which will not post as they stand. These lines open no alert and change no verdict. A 0 for TikTok or YouTube is shown and not alarmed: a reel that skips one of them leaves no record, and which reels owed one is not written down anywhere yet. Before this, rebuilding the funnel of 2026-12-09 to 12-23 meant reading 42 draft PRs by hand; it found 11 reel drafts, 8 held and 2 posted, none on TikTok or YouTube. If the verdicts cannot be read, the line says so and the alarm works as before.
- A format owes nothing while `SOCIAL_FREEZE` is set, while one of its switches is off (reels: `SOCIAL_REEL_PLANNER_ENABLED` and `SOCIAL_VIDEO_ENABLED`; swipe posts and stories: `SOCIAL_FORMAT_PLANNER_ENABLED` and their own), or before it has been on for a whole window (the switch ledger says since when). A freeze that changed inside a window leaves the alert as it is.
- It does not replace the stage alerts: those say why, this says that.
