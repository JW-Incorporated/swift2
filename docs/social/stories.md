# Daily stories: one still, one day

**State: built.** Allowed by the owner since 2026-12-14 (`docs/decisions.md`); the repo variables in [`switching-on.md`](switching-on.md) say whether it runs. The owner approves the first five stories; after that Tree's workflow may. A story is one drawn still of 1080x1920 for Instagram that disappears after 24 hours. It looks like a carousel slide and is sent by the same lane, so read [`carousels.md`](carousels.md) and [`reels.md`](reels.md) first. This file says what differs.

## The two kinds

| Kind | Words | Planned for, sent until |
|---|---|---|
| `day`, "On this day" | Headline, date and summary of an archive story that happened on this very day of an earlier year, copied. Only stories a carousel may use | 08:00 to 12:00 UTC, sent until 16:00 UTC |
| `pick`, "This or that" | A question, plain (`PICK_LINES`) or with a song or a thing of both eras (`questionsFor` in `lib/story-picks.mjs`), and the names of the two eras. Readers answer with a reply | 08:00 to 20:00 UTC, sent until midnight UTC |

**Why these hours.** 08:00 UTC is midnight in California (1 am in summer). Before that it is still the day before in America, and an "on this day" that goes out late shows a stale date for most of the next day there (16:00 UTC is 11 am to noon in New York). `validateStoryItem` refuses other hours, and `STORY_HOURS` in `lib/story-item.mjs` is the one place that holds all three limits per kind. The poster runs around the clock, about every 30 minutes (checked 2026-12-13: 400 runs in 8 days, every hour of every day). After a busy run or a retry a story can still go out later than planned, but never after its end: the lane (before it starts), the outlet (again right before the publish) and the poster all read it from the signed `expiresAt`. A story that is over is retired unsent, and one whose answer was lost is `unconfirmed` and never sent again. The day it belongs to (one a day, the week, the look-back) stays the UTC day of `scheduledAt`.

`scripts/social/lib/story-facts.mjs` checks the words when the still is built, in the draft gates and right before sending. So a story does not go out when its archive story was withdrawn or corrected. No words stand in the top and bottom 250 px, which the apps cover; the builder refuses a still that breaks this.

About 236 days of the year have a usable story for `day`.

## Making one

`buildStory(brief)` in `scripts/social/story/build.mjs` is the one call for the planner. It returns the queue item and one JPEG. By hand: `node scripts/social/story/build.mjs <brief.json> --out <folder> [--public apps/web/public]`.

- `{ kind: "day", scheduledAt, story, title?, note? }` (`note: true` = the whole summary)
- `{ kind: "pick", scheduledAt, eras: ["folklore", "evermore"], title }`

## The queue item

`social/queue/story-<day>.json`, `mediaKind: "story"`. The day is the UTC day of `scheduledAt`, and it is the name: a day has one story and one record per platform. `expiresAt` is the end of its kind on that day: 16:00 UTC for `day`, the next midnight UTC for `pick`; any other value is refused. `body` is the list of words on the still, for the approval, the judge and the record; it is never sent, because a story has no caption. The picture is a Git LFS file in `apps/web/public/social/library/stories/`, about 0.3 MB.

## How the judge reads a story

The judge's rubric and the peer reviewer's were written for captions: lowercase, first-person fan gush, no stock question lead. A story has no caption, and most of its words are fixed by the format. Read as a caption, every story fails for being a story: the only one scored so far (PR #7896, 2026-12-19) got formula 3 for "a stock this-or-that quiz lead with a reply call to action. That's normal for a story, but it's still one clear formula frame", and the peer reviewer, which was never told it was a story, gave voice 2 for its capitals and its "Reply with your pick".

Since 2026-12-22 both are told what they are reading (`lib/story-rubric.mjs`): which words belong to the format (the label, the reply line, a headline copied from the archive), that a "This or that" question is the format and not a reflex, and that the score is for what was chosen for this one still: the question and the two things it sets against each other, or the moment it brings back. **The bar is the same**: 4 on every score, 4 on engaging and voice, every check on the still; a question no fan would care to answer still scores 3 or lower, and both texts say so. Captions are read exactly as before (`story-rubric.test.ts` holds the caption prompt and the peer reviewer's prompt to that). The peer reviewer's message also said `PLATFORM: undefined` for every reel, carousel and story, which have `targets`; it now names them.

Not proven offline: the judge is a model, and the calibration set (`judge-calibration/social/`) holds captions only. The first story drafted after this lands shows whether a good one passes; the daily pass-rate alarm (`scripts/watchdog/check-judge-pass-rate.mjs`) counts stories with everything else.

## Approval

The plan for reels ([`reels.md`](reels.md), "Who approves a reel") holds here too, behind the same switch. The owner accepted it on 2026-12-14. What differs:

- **The message** holds the one still, the words on it and its end, and asks for the ✅ at least two hours before that, because stamp, tests and a poster run need time. After the end there is no message any more and a ✅ does nothing.
- **In time for the veto and the poster.** Nobody approves a story by hand any more (`docs/decisions.md` 2026-12-21), so no day is kept for a tick. After the judge has scored a story, three hours have to be left before its end: the 60-minute veto window, the build in the approval run, and two rounds of the poster. The draft check therefore refuses a story drafted later than 5 hours before its end (two more hours for the judge), or scored later than 3 hours before: for `day` that is 11:00 and 13:00 UTC of its own day, for `pick` 19:00 and 21:00 UTC. Until 2026-12-21 the limits were 26 and 24 hours, and a story the judge scored on its own day was thrown away. A story scored in time stays in time, so the merge is not refused for it. The hours are in `lib/story-lead.mjs`, and the three come from the veto window itself.
- **The first five** he approves himself, counted apart from reels and carousels.

## Slots and switches

- One a day, `stories.maxPerPlatformPerWeek` (now 5, never over 7) from Monday to Sunday, UTC. A story counts for the day it is for, also when it was settled after midnight.
- Last in a run, after photo, reel and carousel, one piece per run. On a busy day a story can miss its day; then it is never sent.
- `SOCIAL_STORIES_ENABLED` exactly `"true"`, and `story` in `media.allowedKinds`. Order: [`switching-on.md`](switching-on.md).
- An approved story that missed its day becomes a `failed` record, and the run reports it. Do not queue stories while the switch is off.
- A story nobody approved is taken out of the queue when its day is over, without a record or an alarm. The run log has one line.

## When nobody knows whether it went out

There is no caption to look for. The platforms list the stories of an account with their times, so:

1. **Before the first try**, a story made since the planned time counts as this one, never one of the day before. A story somebody makes by hand after that time therefore replaces ours. The record and the run report say "Recognised by its time only".
2. **After a try that failed for sure**, a story found that way may be somebody else's. Nothing more is sent, and it is recorded as "could not be confirmed", with the reason our try failed.
3. **After a lost answer**, a later run asks the upload itself (Instagram) and then the list. "Not there" has to be found twice, at least 30 minutes apart and in two runs, with a list that still reaches back. Only then is it sent once more, on the same day only.
4. **When the day is over** and nobody can say, it is recorded in `social/failed/` with `unconfirmed: true`. The run report lists it under "could not be confirmed", the run turns red, and the poster's failure alert carries the report. Look at the account by hand.

So a story can be lost. It is not sent twice, as long as the platforms list a story within that time.

## Facebook: off until the first live story

Instagram can pass stories on to the linked Facebook Page by itself (Accounts Center). Meta's documentation does not say whether it does so for stories published through the API. With our own Facebook story on top, the Page would show two. So `STORY_TARGETS` in `scripts/social/lib/story-item.mjs` is `['instagram']`, and an item with another target is refused.

To find out: when the first story is live on Instagram, look at the stories of the Facebook Page about an hour later.

- **A copy is there:** leave it as it is. Facebook is served.
- **No copy:** add `'facebook'` to `STORY_TARGETS`. The adapter in `lib/platforms-story.mjs` is built and tested. From then on `buildStory` makes items for both.

## Other readers of `social/posted`

A story leaves a record there like every piece, but it is not a post on the page and its numbers and link are gone after a day. So growth counts, numbers per post, the scorecard, the posting-gap alarm, pipeline health, the status page, the voice sample, the X-sibling check and event coverage all skip it (`scripts/social/story-records.test.ts`). The withdrawn-story watchdog looks at it for its 24 hours. A new reader that counts posts has to skip `isStoryItem` too.

## What Meta allows

Read in Meta's documentation on 2026-12-13.

- **Instagram:** `media_type=STORIES` with `image_url`. No caption, no alt text. "Publishing stickers (link, poll, or location) is not supported." `GET /{ig-user}/stories` lists stories for 24 hours. That page does not name the fields; `timestamp` and `permalink` are fields of Instagram media in general.
- **Facebook Page:** a photo with `published=false`, then `POST /{page}/photo_stories`. `GET /{page}/stories` gives `post_id`, `status`, `creation_time`, `media_id` and `url`. No link or button is mentioned.

Sources: [Instagram publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing), [Instagram stories](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/stories), [Page stories](https://developers.facebook.com/docs/page-stories-api/).

## Open

- Whether the owner accepts the plan above. Five a week need five approvals, each before the end of its story.
- Only a live story can prove: that our token may post stories and read the list, how soon a new story is listed, and whether Instagram copies it to Facebook.
