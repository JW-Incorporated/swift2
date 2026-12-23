# The format planner: stories and carousels that choose themselves

**State: built; on while `SOCIAL_FORMAT_PLANNER_ENABLED` is `true`.** Twice a day it looks for a story ([`stories.md`](stories.md)) for tomorrow, once a week it chooses a carousel ([`carousels.md`](carousels.md)), draws them, checks them, and opens one draft PR for each. It also opens the drafts for the reels that the reel planner ([`reel-planner.md`](reel-planner.md)) made. From there every piece takes the usual way: the judge scores it, the owner gets his message, his ✅ merges it, the poster sends it. No language model is involved; the same archive, history and day always give the same pieces.

## The week

One table, `WEEK` in `scripts/social/formats/week.mjs`, from Monday to Sunday, UTC: at most 7 reels, 1 carousel and 5 stories, and at most 2 of those stories are questions. Where `social/strategy-params.json` allows fewer, the lower number counts, and the poster holds to that file too. The 7 is the ceiling of the poster itself, so for reels the file is the number (now 7). Photos are not in it; Tree drafts those himself. The measured mix of [`results.md`](results.md) divides the reels among their own formats and says nothing about carousels or stories, so it is not used here.

**Fewer good ones beat more dull ones.** With today's archive a week has two to five stories, and many days have none. That is meant so.

## What it chooses

- **A story, "On this day",** when the archive has one for that date that is worth it: an interest of 20 or more by the reel planner's ranking, not shown in the last 60 days in any format, and not held back by the link engine, the studio or the one list of unwanted topics, `planner/topics.mjs` (quarrels, losses, illness and so on). The best one wins.
- **"This or that",** only on Wednesday and Sunday, when that day has no such story. The two eras did not meet for 30 days, and neither was in the last pair. The question names a song or a thing of both, like "The scarf or the seagulls?" (`lib/story-picks.mjs`; at least 20 questions per pair). No question comes twice, and within ten weeks no song, no thing and no frame ("You may keep one: …") comes more than twice. A test holds every song to the track lists and every thing to a story of the archive.
- **A carousel,** for Thursday, or for Friday when there was no draft for Thursday. A refused one is not replaced in the same week. Each of the 20 themes in `themes.mjs` is a question to the archive. The one unused the longest comes first, and none comes back within ten weeks. A carousel has at most eight slides including the cover and the end, so it tells five or six stories: one of each era first, oldest to newest. A theme with fewer than five good stories is left out and named in the log; today that happens to seven. There is no guitar theme, because the archive has no such stories.
- **Day Math,** when `SOCIAL_DAY_MATH_ENABLED` is `true`: a carousel of four or five slides that counts days from the archive's dates, one draft a week at most, on the day a story is a milestone number of days old or on a Tuesday for two linked stories. It is a carousel for the poster and needs room under `carousels.maxPerPlatformPerWeek`; the themed carousel above does not see it and keeps its place. All of it: [`day-math.md`](day-math.md).
- **No wrong era.** The archive files stories by date, so "Red (Taylor's Version) opens at No. 1" lies under evermore. A carousel leaves out a story whose headline names the album of another era. Only the theme about tour outfits keeps them, because those were worn on one tour.
- **The words.** Headlines, summaries and dates are copied from the archive. The caption made here is a stand-in that never goes out; a model writes the real one, held to the same facts (`captions.md`). The stand-in is made of fixed lines without a name, a number or a big claim, and something from one of the carousel's own stories: its headline when that has at most 45 characters, or else its thing, like "the crystal bodysuit" (`THINGS` in `captions.mjs`, copied from the headlines). So no `claims` are needed and Tree may take over later. A test runs every theme with many captions through the real draft check.

A summary over 170 characters is cut to its first sentence, and when the words do not fit a slide it is drawn again with the headlines alone.

## Memory

There is no list of its own on `main`. Like the reel planner it reads what exists anyway (`lib/piece-memory.mjs`): the items in `social/queue`, `posted` and `failed`, and all draft PRs with the label `social-draft`, open or closed. The branch says what a draft is about (`tree/draft/story-<day>[-<era>-vs-<era>]`, `tree/draft/carousel-<theme>-<day>`, `tree/draft/reel-<id>`). Its queue item, which GitHub keeps after the PR is closed, says which stories it told; those rest too. When GitHub does not answer, nothing is made.

| A draft that was | keeps its place in the week | its day | its theme rests | its stories rest |
|---|---|---|---|---|
| refused by the owner | no; a carousel yes | stays empty | 10 weeks | 60 days |
| scored too low by the judge | yes | stays empty | 2 weeks, then other words | 60 days, but not for the same theme |
| closed by the 48-hour clean-up | yes | stays empty | 10 weeks | 60 days |

**A reel gets one second try** (`mayTryAgain` in `formats/place.mjs`). A planner reel whose draft the judge scored too low (a signed record below the bar) and the clean-up then closed, with nobody having turned it down, is drawn again from its film while the reel planner's artifact still holds it (four days) and its time is not over: the reels job puts it in the list, the caption is written again, and a new draft opens on `tree/draft/reel-<id>-retry` (the first branch stays on GitHub after its PR closes, and a name is used once). It takes the place of its first draft in the week, goes through the judge and the owner's approval like any draft, and is the last: the history counts the PRs of a reel, and a lone closed first draft is the only one that qualifies. An owner's no, a draft held back as a duplicate, a reel that was never judged and a second try that dies as well never come round again. The reel planner's memory reads `-retry` as the same piece.

## One PR per piece

When a draft may be opened is computed, not guessed (`opensInTime` in `week.mjs`). Not earlier than 49 hours before its approval loses its use, or the daily clean-up (`retire-stale-drafts.mjs`) would close it before that; and not later than 5 hours before, so that the judge, the veto hour and the poster have their time (`lib/story-lead.mjs`; 26 hours until 2026-12-21, while a day was kept for the owner's tick). For a story that moment is its end, for a carousel its planned time. The runs at 09:17 and 11:47 UTC still look at tomorrow, so they are always in time and the judge has the rest of the day. The second run only fills what the first left open. A run that comes too late leaves the day out and says so to the watchdog. The PR comes from the account behind `SOCIAL_POSTER_PAT`, on a `tree/draft/` branch, and is never armed. **Do not merge it by hand: that kills the draft.**

Every piece says `madeBy: "planner"`. It has no self-critique, because a script has no opinion of its work; in exchange the judge's signed record is required everywhere (`lib/made-by.mjs`).

**Reels.** When a real run of `social-reel-planner`, named "(make)", ends well, the job `reels` reads its artifact (`reels-<run id>`: `<id>.mp4`, `<id>.jpg`, `<id>.json`). The reel planner starts that pass itself: its job `draft` dispatches this workflow with `mode=reels` and its own run id as soon as `make` has ended well and handed a reel over, and the run is named `social-format-planner (reels)`. That run is still open then, so `reels` checks the id it was given (a real run on `main` whose job `make` succeeded) and reads nothing from any other. The `workflow_run` trigger stays as the second way in, but GitHub sends it only for a run that the cron started, never for one the home clock started. Until 2026-12-23 it was the only way: five of five clock-made reels waited two to four hours for the late cron run to bring their draft, and one draft (#8017) opened 79 minutes after its own posting time. If the dispatch fails, the reel planner's run stays green with a warning, and the next pass still finds the reel, because every pass reads the runs of four days. After all checks the video goes into the store with `store-reel.mjs`. That file is public from then on, so it happens only when the steps in [`switching-on.md`](switching-on.md) are done.

## Switching on

1. Rehearse: start `social-format-planner.yml` by hand. `rehearse` is the default and needs no switch. It makes two stories of the coming week, a carousel and a Day Math piece and uploads them as the run's artifact `formats-rehearsal`; nothing is opened. Look at every picture at phone size. **This repo is public: anyone with a GitHub login can download that artifact.**
2. Then the order in [`switching-on.md`](switching-on.md). `SOCIAL_FORMAT_PLANNER_ENABLED` comes after the owner's yes, the kinds and the lanes of the poster, and before `SOCIAL_REEL_PLANNER_ENABLED`. Nothing is made for a lane that is off: the owner would approve a piece that then runs out of time in the queue.

The cron (09:17 and 11:47 UTC) and the home clock (two rows) both start it. Runs wait for each other, and a later one finds the drafts of the one before. What is due is decided before a browser is installed.

## When it goes quiet

`scripts/watchdog/check-format-planner.mjs` looks once a day and opens "Watchdog: the format planner needs a look" when

- the last run that makes pieces, or the last one that opens reels, failed, or one of them failed more than once in two days. A run is also red when a piece was tried and its place stayed empty, although the others were made and go on;
- a story or the week's carousel was lost because the run came after the limit (said for two days);
- nothing started it for two days, or it was started and no run did anything;
- there was no story draft for 5 days, or no carousel draft for 9, counted from the day that lane was switched on;
- fewer than two themes could be used today. Resting ones and ones with too few stories do not count.

It knows this from the name of a small artifact that every real run leaves, like `formats-state.story-on.carousel-off.themes-9`; with `.missed` when something was lost. A skipped run leaves none. While the switch is off it says nothing. When the check itself cannot run it opens "Watchdog: the format planner check itself fails".

## Adding a theme

One line in `themes.mjs`: categories, a pattern for the headline, a cover and three caption lines. Run `npx vitest run scripts/social/formats`; it fails when the words are not allowed.
