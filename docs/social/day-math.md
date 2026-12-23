# Day Math: a carousel that counts the days

**State: built, off.** It runs while the repo variable `SOCIAL_DAY_MATH_ENABLED` is exactly `true`, and only together with the carousel lane and the format planner ([`switching-on.md`](switching-on.md)). Why it exists and what it must do: [`../specs/2026-12-23-day-math.md`](../specs/2026-12-23-day-math.md).

A Day Math piece is a carousel ([`carousels.md`](carousels.md)) with one more kind of slide. Everything that file says about sending, records, retries, the fact check and the era art holds here too. This file says only what differs.

## What it looks like

| Slide | Words | Look |
|---|---|---|
| Cover | "Day Math", then "7,000 days ago today" or "1,774 days apart" | The number on flip tiles. Two stories: the ground is split between both eras |
| One per story | The date, the archive's headline and its summary | The date as a calendar leaf |
| Count | "November 7, 2007 to January 6, 2027", "7,000 days", "That is 19 years, 1 month and 30 days. Counted day by day from the date in our archive." | A paper receipt. The bars under it are decoration and encode nothing |
| End | One of the carousel's fixed lines, and where the story is | As a carousel's |

One story makes four slides, two make five. Every slide says "Fan-made · longlivets.com". When thirteen divides the count, the receipt adds one line ("And 1,313 is 13 × 101."). Nothing else is ever said about a number: not that it was planned, not that it means something.

**The span never rounds up.** A month or a year counts as whole only when it ends on the same day of the month. February 29, 2020 to February 28, 2021 is "11 months and 30 days", not a year, and January 31 to February 28 is "28 days", not a month. One day reads "1 day".

## Which day, which stories

`scripts/social/formats/daymath.mjs` chooses, and the same archive on the same day always gives the same piece.

- **"N days ago today":** a story is offered on the day it is exactly 1,000, 1,313, 1,989 or a full thousand from 2,000 to 10,000 days old (`MILESTONES`). The better story wins; 1,989 and 1,313 count for more than a round number. When a better day comes later in the same week, the earlier one is left out, because there is one draft a week.
- **"N days apart":** two stories of which one names the other in the archive's own links (`relatedIds`), at least 100 days apart. Made on a Tuesday, and only when the rest of the week has no milestone day.
- **Rest:** only stories the link engine would use, with an exact day. None that any format told in the last 60 days. Both stories of a pair rest for a year before they are a pair again.
- **Time of day:** a "today" piece goes out at 13:00 UTC and ends at midnight UTC, so it can never go out on a UTC day when its number is wrong. A pair goes out at 17:00 UTC and has no end date.
- **"Today" means the UTC date.** At 13:00 UTC that is the same date in the Americas and Europe. In Asia and Oceania the local date can already be the next one (from 13:00 UTC on in New Zealand, a little later further west), so there the count reads one day short.
- **Never on the date of another carousel.** The poster sends one carousel a day and a "today" piece cannot wait for tomorrow, so a date on which a carousel already goes out has no place for Day Math, and an earlier milestone of the week does not give way to it. This holds for what exists when the piece is chosen: should the themed carousel be drafted for the same date in a later run, the poster's one a day decides which of the two goes.

## The weekly number

For the poster a Day Math piece is a carousel, so it counts against `carousels.maxPerPlatformPerWeek` in `social/strategy-params.json` (the poster never takes more than 2). The planner opens one only when there is room, and from Monday to Friday it keeps one place free for the week's themed carousel:

| `maxPerPlatformPerWeek` | What Day Math gets |
|---|---|
| 1 (today) | Only a place the themed carousel left empty: a Saturday or Sunday of a week without one, or a day after the week's carousel was refused |
| 2 | One a week, next to the themed carousel |

The themed carousel does not see Day Math pieces: its Thursday, its ten-week rest of a theme and its refusal rule are as before.

## What is checked, and when

`dayMathIssues` in `scripts/social/lib/day-math.mjs` runs inside the carousel's fact check, so at the build, in the draft gates and right before sending:

- the count is computed again from the stories' dates in the archive. Days, both ends, the line with the dates, the title, the note and the cover must be exactly what comes out;
- a "today" piece must be dated and end by midnight UTC of its day;
- the story slides are checked like any carousel's: headline, summary and date copied from the archive.

So a story whose date is corrected after the approval stops the piece ("a story changed after the approval"), like any changed story.

**The caption** is written by a model like a carousel's ([`captions.md`](captions.md)). Its brief gives each story the line "Day count (made by code from the stored dates, not by a person): …", so a caption may say the count and may name it as its passage. That is the number of days and the two dates, and no more: the span in years, months and days and the line about thirteen stay on the slide, where code wrote them. A caption that says "101 weeks" or "13 years ago" is refused like any other number no story holds. The planner's stand-in caption is fixed lines and never goes out.

**What code does not prove:** that the judge finds a piece good. It sees the count as the words of the slides, next to both dates. It is not yet told in its prompt that code made the number (see the spec, "Not in this change").

## Making one by hand

`node scripts/social/daymath/build.mjs --day <YYYY-MM-DD> --out <folder>` draws what the planner would choose for that day with an empty memory, and prints the slide words and the stand-in caption. It posts nothing and opens nothing. With a brief file instead of `--day` it builds exactly that piece: `pieceId`, `facts [{ story, note }]` (one or two stories), `body`, `scheduledAt`. It needs Playwright's Chromium. Look at every slide at phone size.

A rehearsal of the format planner (`mode=rehearse`) shows one Day Math piece too, without any switch.

## Switching it on and off

- **On:** `node scripts/ops/set-switch.mjs SOCIAL_DAY_MATH_ENABLED true --reason "..."`, and put the line it writes into `docs/ops/switch-ledger.md` on `main`. For one a week, also set `carousels.maxPerPlatformPerWeek` to 2 with a PR; that is the owner's call.
- **Off:** set it to `false`. No new piece is made. A draft that is open goes its way; close its PR if that is not wanted.
- The watchdog counts a Day Math draft as a carousel draft (the branch is `tree/draft/carousel-daymath-<day>`). So "no carousel draft for 9 days" stays quiet while Day Math drafts come, even if the themed carousel does not.
