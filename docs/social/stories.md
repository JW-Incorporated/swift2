# Daily stories: one still, one day

**State: built, the switches are off, and Tree cannot approve a story.** A story is one drawn still of 1080x1920 for Instagram and Facebook that disappears after 24 hours. It looks like a carousel slide and is sent by the same lane, so read [`carousels.md`](carousels.md) and [`reels.md`](reels.md) first. This file says what differs.

## The three kinds

| Kind | Words | Goes to |
|---|---|---|
| `day`, "On this day" | Headline, date and summary of an archive story that happened on this very day of an earlier year, copied. Only stories a carousel may use | both |
| `nudge`, "New on our page" | The opening words of our newest Instagram post, reel or carousel, at most 48 hours old | Instagram only: our records do not say for sure that the post is on the Facebook Page |
| `pick`, "This or that" | One of the questions in `PICK_LINES` and the names of two eras. Readers answer with a reply | both |

`scripts/social/lib/story-facts.mjs` checks this when the still is built, in the draft gates and right before sending. So a story does not go out when the archive story was withdrawn or corrected, or when the post it points to is listed in `social/withdrawn-handled.json`. No words stand in the top and bottom 250 px, which the apps cover; the builder refuses a still that breaks this.

About 236 days of the year have a usable story for `day`.

## Making one

`buildStory(brief)` in `scripts/social/story/build.mjs` is the one call for the planner. It returns the queue item and one JPEG. By hand: `node scripts/social/story/build.mjs <brief.json> --out <folder> [--public apps/web/public]`.

- `{ kind: "day", scheduledAt, story, title?, note? }` (`note: true` = the whole summary)
- `{ kind: "nudge", scheduledAt, post?, title?, eraId? }` (without `post`, the newest one)
- `{ kind: "pick", scheduledAt, eras: ["folklore", "evermore"], title }`

## The queue item

`social/queue/story-<day>.json`, `mediaKind: "story"`. The day is the UTC day of `scheduledAt`, and it is the name: a day has one story and one record per platform. `expiresAt` is always the next midnight UTC. `body` is the list of words on the still, for the approval, the judge and the record; it is never sent, because a story has no caption. The picture is a Git LFS file in `apps/web/public/social/library/stories/`, about 0.3 MB.

## Slots and switches

- One a day, `stories.maxPerPlatformPerWeek` (now 5, never over 7) from Monday to Sunday, UTC.
- Last in a run, after photo, reel and carousel, one piece per run. On a busy day a story can miss its day; then it is never sent.
- `SOCIAL_STORIES_ENABLED` exactly `"true"`, and `story` in `media.allowedKinds`.
- A story that missed its day becomes a `failed` record, and the run reports it. Do not queue stories while the switch is off.

## When nobody knows whether it went out

There is no caption to look for. Both platforms list the stories of an account with their times, so:

1. Before the first try, any story made since the planned time counts as this one. A story somebody made by hand that day therefore replaces ours. The record says "Recognised by its time only".
2. After a lost answer, a later run looks for a story made since the try, and on Instagram asks the upload itself. Only a list that can be read, reaches back far enough and shows nothing allows one more try, on the same day only.
3. If that gives no answer until the day is over, the story **counts as sent**. The record says "Counted as sent without proof".

So a story can be lost. It is not sent twice, as long as the platforms list a story within ten minutes.

## What Meta allows

Read in Meta's documentation on 2026-12-13.

- **Instagram:** `media_type=STORIES` with `image_url`. No caption, no alt text. "Publishing stickers (link, poll, or location) is not supported." `GET /{ig-user}/stories` lists stories for 24 hours. That page does not name the fields; `timestamp` and `permalink` are fields of Instagram media in general.
- **Facebook Page:** a photo with `published=false`, then `POST /{page}/photo_stories`. `GET /{page}/stories` gives `post_id`, `status`, `creation_time`, `media_id` and `url`. No link or button is mentioned.

Sources: [Instagram publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing), [Instagram stories](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/stories), [Page stories](https://developers.facebook.com/docs/page-stories-api/).

## Open

- Who approves a story. Five a week need five approvals, each before the end of its day.
- Only a live post can prove: that our token may post stories and read both lists, how soon a new story is listed, and whether the Instagram account passes its stories on to Facebook by itself. If it does, step 1 finds that copy on Facebook and ours is not sent on top.
