# The format planner: stories and carousels that choose themselves

**State: built, off.** Once a day it chooses the daily story ([`stories.md`](stories.md)) for tomorrow and the day after, once a week a carousel ([`carousels.md`](carousels.md)), draws them, checks them, and opens one draft PR for each. It also opens the drafts for the reels that the reel planner ([`reel-planner.md`](reel-planner.md)) made. From there every piece takes the usual way: the judge scores it, the owner gets his message, his ✅ merges it, the poster sends it. No language model is involved; the same archive, history and day always give the same pieces.

## The week

One table, `WEEK` in `scripts/social/formats/week.mjs`: at most 4 reels, 1 carousel and 5 stories from Monday to Sunday, UTC. Where `social/strategy-params.json` allows fewer, the lower number counts. Photos are not in it; Tree drafts those himself. The measured mix of [`results.md`](results.md) divides the reels among their own formats and says nothing about carousels or stories, so it is not used here.

## What it chooses

- **A story, "On this day",** when the archive has one for that date that is worth it: an interest of 20 or more by the reel planner's ranking, not shown in the last 60 days in any format, and free of everything the link engine, the studio and the quarrel filter hold back. The best one wins.
- **Otherwise "This or that",** two eras that did not meet for 30 days, neither of them in the last pair. A question never takes the place of an anniversary later in the same week.
- **A carousel,** for Thursday. `themes.mjs` holds 15 themes. Each is a question to the archive. The one unused the longest comes first, and none comes back within ten weeks. A carousel has at most eight slides including the cover and the end, so it tells five or six stories: one of each era first, oldest to newest. A theme with fewer than five good stories is left out and named in the log. There is no guitar theme, because the archive has no such stories.
- **The words.** Headlines, summaries and dates are copied from the archive. Covers and captions are fixed lines without a name, a number or a big claim, so no `claims` are needed and Tree may take over later. A test runs every theme with many captions through the real draft check.

A summary over 170 characters is cut to its first sentence, and when the words do not fit a slide it is drawn again with the headlines alone.

## Memory

There is no list of its own on `main`. It reads the items in `social/queue`, `posted` and `failed`, and the names of all draft PRs with the label `social-draft`, open or closed: `tree/draft/story-<day>[-<era>-vs-<era>]`, `tree/draft/carousel-<theme>-<day>`, `tree/draft/reel-<id>`. So a piece the owner refused does not come back, and a day never gets a second story. When GitHub does not answer, nothing is made.

## One PR per piece

A draft is opened one or two days ahead, because the daily clean-up closes an older one without an approval. A story has to be drafted 26 hours before its end (`lib/story-lead.mjs`); a run that comes too late for tomorrow leaves that day out. The PR comes from the account behind `SOCIAL_POSTER_PAT`, on a `tree/draft/` branch, and is never armed. **Do not merge it by hand: that kills the draft.**

Every piece says `madeBy: "planner"`. It has no self-critique, because a script has no opinion of its work; in exchange the judge's signed record is required everywhere (`lib/made-by.mjs`).

**Reels.** When a real run of `social-reel-planner` ends, the job `reels` reads its artifact (`reels-<run id>`: `<id>.mp4`, `<id>.jpg`, `<id>.json`). After all checks the video goes into the store with `store-reel.mjs`. That file is public from then on, so it happens only with the switch on, the owner's plan accepted and `reel` in `media.allowedKinds`.

## Switching on

1. Rehearse: start `social-format-planner.yml` by hand. `rehearse` is the default and needs no switch. It makes two stories and a carousel and uploads them as the run's artifact `formats-rehearsal`; nothing is opened. Look at every picture at phone size. **This repo is public: anyone with a GitHub login can download that artifact.**
2. The owner has accepted the plan ([`reels.md`](reels.md), "Switching on"), and `story` and `carousel` are in `media.allowedKinds`. Before that the planner makes nothing, whatever its switch says.
3. `SOCIAL_FORMAT_PLANNER_ENABLED` exactly `"true"`.

The cron (09:17 UTC) and the home clock both start it. Runs wait for each other, and the second one finds the drafts of the first. What is due is decided before a browser is installed.

## When it goes quiet

`scripts/watchdog/check-format-planner.mjs` looks once a day and opens "Watchdog: the format planner needs a look" when the last run failed, when there was no story draft for 4 days or no carousel draft for 15, or when fewer than six themes are rested. It says nothing while the switch is off.

## Adding a theme

One line in `themes.mjs`: categories, a pattern for the headline, a cover and a caption line. Run `npx vitest run scripts/social/formats`; it fails when the words are not allowed.
