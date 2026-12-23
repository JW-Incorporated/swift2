# The reel planner

Plans and makes the short videos by itself, from the site's own data. Code: `scripts/social/planner/**`, on top of the reel studio (`reel-studio.md`). No LLM; only the caption is written by a model, later, when the reel becomes a draft (`captions.md`). It posts nothing, queues nothing and approves nothing.

```
node scripts/social/planner/dry-run.mjs [--days 14] [--why]      the plan, to read
node scripts/social/planner/make.mjs --out <dir>                 makes what is due today and tomorrow
```

Both need the content bundle (`npm run sync:content`).

## What it makes

| Format | Made from | Ways to tell it | When |
|---|---|---|---|
| On this day | One vault story with a script in `written/on-this-day.mjs` | As its script says | Its own date |
| This week in Taylor | Three or four stories of the last seven days that have a real photo and that a fan is happy about | `straight-in`, `answer-last`, `day-by-day` | Sunday, made that day, or Monday when Sunday brought none; in an event week, the event's day ("Event weeks") |
| Clue file | One confirmed pair with a script in `written/clues.mjs` | As its script says | Once a week |
| Site cut | The site itself | `era`, `versus`, `search`, `theme`, `web` | Fills what is left |

Seven places a week at most (four until 2026-12-21, `docs/decisions.md`), one a day, and an empty day is better than a weak piece. Both numbers are `reels.maxPerPlatformPerWeek` and `reels.maxPerPlatformPerDay` in `social/strategy-params.json`, and 4 and 1 when it names none. Reels made elsewhere, the Blank Spaces series, take their places and days first. `mix.mjs` divides them by the measured mix (`loadMix` in `scripts/social/lib/reel-mix.mjs`, `results.md`) once that exists, and by the growth plan's starting volumes when it is missing or odd. A dropped format gets nothing, any other at least one place, the round-up never more than one. Site cuts may take one place that another format left open. Clues and site cuts go on the quietest days of a week.

Each format has at least three orders for its beats (`telling.mjs`, `site-cut.mjs`), fifteen or more feelings and fifteen or more questions, and several wordings of every fixed line.

Order in the plan: news, dated pieces, the rest. "No piece" is a valid answer: a day without a good story stays empty.

**Then / Now is not made.** Issue #7701 asks that a person or the draft judge reads the linking sentence with both headlines. Code cannot do that, so its place goes to the other formats.

## Never the same twice

Nothing is kept for this. `memory.mjs` reads what exists anyway, through `scripts/social/lib/piece-memory.mjs`, which the planner of stories and carousels can use too:

- `social/queue`, `social/posted` and `social/failed`;
- the draft PRs on `tree/draft/reel-<id>`, closed ones too, with the queue item at their head;
- the artifacts `reel-made-<id>` of the planner's own runs on `main` in the last 14 days, for a piece that has no draft yet. That mark is set before the piece is handed over: when the hand-over fails the piece is lost, never made twice.

A queue item carries `madeWith`: mood, tune, structure, order, eras and wording. When only a name is left, the archive fills in the stories and the era. A draft that was closed is not made again, and its place in the week is free. When any of this cannot be read, the run fails and makes nothing.

**What another lane already shows is left alone** (`taken.mjs`, 2026-12-21). The peer review holds back a piece that shares one source with a post of the last 60 days, with the queue or with another open draft, whatever lane that piece is from (`findDuplicate` in `lib/peer-review.mjs`). The memory above knows reels only, so on 2026-12-20 a site cut shared one story with a waiting swipe post and the day's film could never be cleared (#7916). A step of the workflow (`taken.mjs`, after the install) now reads those sources from the review's own pool (`peerContext` in `judge-drafts.mjs`, `otherDrafts` in `judge-target.mjs`) with its reader and window, and adds them to the memory file. There is no second pool: what the review leaves out of its own, the planner stops avoiding in the same change. The plan then picks other stories for a site cut and skips an anniversary, a clue or a run through the Clue Web that is taken ("another piece shows it already"). The week's round-up is not held to it: the week's news is its subject. When the list cannot be read the run warns and goes on, because the review still stands behind it.

The rest periods are in `memory.mjs`: a story 45 days (14 before its own anniversary, 27 for a clue), an era in a site cut 9 days and in a clue 13, a site-cut subject 56, a tune 42, a caption line 60, a clue or an anniversary 300. Two neighbouring pieces never share an opening or a mood, and two neighbouring site cuts are never told the same way. An id or a caption is never used again at all, because the posting side recognises a piece by them. A long id loses its middle, never its year. The same data, memory and first day always give the same plan.

Music is our own: nine moods, seven keys, three chord loops, and a melody seed per piece (`music.mjs`). Pieces of the music bank (`reel-studio.md`) come first, each only in the formats its entry names: the one unused longest is next, never one that the piece before or after it plays, and what a hand-made series reel played counts too. When none may come back yet, a mood of our own plays.

## The round-up is calm

The owner's rule (13 and 14 December 2026): it is there to be read. It opens on the house title, exactly "Taylor Weekly News Roundup", with the week's date small below it. Its timeline carries `calm: true`, and then:

- words stand dead still from the moment they are in until they go, with the telling ones in colour from the start;
- photos drift one way at one speed, and one card fades into the next. The schema refuses a kick, a flash or any other entrance;
- each card gets its share of the film by the length of its headline. Four stories when each headline can be read twice in 20 seconds, else three. When those three are long too, they get less than two readings, never less than one;
- the music is a piece of the bank listed for `week`, or the mood `slow-morning`: picked guitar, felt piano and a pad at 72 beats a minute, no drums.

The checks for a frozen picture and for movement in the first second hold frames a second apart against each other, because a drift is too slow to see from one frame to the next.

## Event weeks

A big dated event is planned in code, in advance (`scripts/social/lib/event-plan.mjs`, `docs/decisions.md` 2026-12-18). Today there is one: the 69th Grammy Awards, Sunday 7 February 2027, in Los Angeles. The date and her five nominations come from the stored vault story `showgirl-2027-grammy-nominations` (grammy.com among its sources), and from nothing else.

- **The round-up waits for the results.** That week's round-up is not made on the Sunday, which is open to the other formats. It is made on `roundUpOn`, Monday 8 February, the UTC day the results exist, and that day is kept for it. It is still the ordinary round-up: the house title, the week's stories, the same checks. Only the order changes: a stored story whose headline names the Grammys, dated 8 February or later (or on the ceremony day with words of an outcome such as "wins" or "performs", so a "how to watch" preview never counts), comes first and opens it when it can. Without one it is the ordinary round-up of the week.
- **The news slot goes to it.** The same Monday is handed to Tree as a scheduled event (intake #6921, the nominations; `withPlanned` in `scripts/social/lib/draft-inputs.mjs`), the same path as a `SCHEDULED EVENT` line in `social/calendar.md`. It is surfaced from 8 to 10 February, first among the events, so the news extra of one of those days goes to it. An event of the plan is covered only by a post of its own day or later, so an old post that named another Grammys does not hide it; a `SCHEDULED EVENT` calendar line keeps the old rule, so a teaser before its day still covers it. Tree is pointed at the vault story only, never at the intake issue's title.
- **Nothing is claimed before it is stored.** No prediction, no "is up for" beyond the stored nominations, no result until the vault or the live feed holds it. A live-feed story is shown with its outlet on the card, as always.

To add an event: one entry in `EVENT_PLAN`, with its stored source and the intake issue that sourced it.

## Words

A line on screen is one of three things, and `words-gate.mjs` refuses anything else:

- **A line someone wrote** (`written/*.mjs`), for clues and dates. Each stands on a quote from the record, and a number or name in it must be in the record too. `seal` is a hash of what was read: when the title, the date or a field it stands on changes, the script is out of use. `node scripts/social/planner/review-written.mjs` lists those, with the seal to set after reading the script against its source again.
- **A fixed line** (`lines.mjs`) without any fact. A fact is a slot, worked out again by the gate.
- **The short form of a headline** (`hook` in `headline.mjs`). A round-up no longer prints it, but only a story that has one may open it. It drops an opening "At the gala," and the end at a stop or before "that", and never where a "not", a doubt or the source of the claim would go with it. A title that swears or reads as something else out of context ("Elizabeth Taylor", `misread` in `topics.mjs`) never opens. Every story is also a card with its whole headline, and the telling words of it are in colour.

The caption made here is a stand-in that never goes out; `captions.md` says who writes the real one. It is a feeling without any fact in it, the story as a fan would say it, and a question (`captions.mjs`). The story is the `told` line of the script, held to the record like the lines on screen, or for a round-up the whole headline of every story it shows, with "(via <outlet>)" after a reported one. Every caption says that fans made this, in one of nine ways of two to five words, and half of them also name the site. The end card says "made by fans" under the address. Three hashtags at most. Anything else is refused, whoever wrote it.

A story known only from the live feed is used only in "This week", and only with "<outlet> reports" on its card. It is left out when its headline has a number, because the studio cannot look that number up.

## Which stories

The studio's `storyFault` decides whether a story may be shown, as a card or as a whole page. On top of that `topics.mjs` leaves out, in every format and for live items too: old quarrels (named people anywhere in the record, words like "feud" or "answers a critic" in the title or lead), death, tributes, health and crime, stories of heartbreak, and unhappy news such as losses, ticket anger or emissions. A song or album title is a name and is not held against a story. While filming, the same stories are taken off the page, so none shows up in a search list or on an era page.

With fewer than three stories left, or none of her own to open on, there is no round-up that week and its place is free for another format. News about somebody else who mentions her comes last, one at most. A headline that begins with a title in quotes is hers when that title is in the archive's track lists or an album, or when it names her. When the live feed does not answer, only the round-up waits; everything else is made. A logo, poster or sleeve never fills the screen: that story gets a card and never opens.

The TTPD and Showgirl era pages are not filmed as a front door, because they open on stories the studio refuses.

## Checks

Before filming: the studio's schema, stories, claims and text checks, then the words gate, then the house voice rules on the caption. After rendering, the studio's own (file bounds, photos, the right page, nothing blank or frozen) and then `check.mjs`: length, loudness, movement in the first second, every named story seen on screen, no error words. A piece that fails is dropped, with the reason in the log, and the next candidate tried, three at most. A story whose card or photo the site does not show that day counts for a third of a try, because it says nothing about the next one. When nothing was made and every candidate for a place failed on something that did not load, the run ends red: that is an outage and no weak story.

## Handing over

Each piece comes out as `<id>.mp4`, `<id>.jpg` and `<id>.json`. The JSON is a reel queue item. Its `onScreenText` holds every word of the film, those in our own pictures too, such as a credit. `record.mjs` is the only file that knows that format. It carries `format`, so the results can tell the formats apart. It has no `critique` and no approval: Tree adds the first, his workflow the second. A round-up may be posted for four days: its timing is `dated`, because an item with the timing `news` ends after 48 hours.

A real run leaves them as the artifact `reels-<run id>`. `social-format-planner.yml` picks it up when the run is over and opens the draft PR.

## Switching on

**One more piece when the reviewer holds one** (2026-12-23, `docs/decisions.md`, [`pipeline.md`](pipeline.md) "A held post is mended"). A day that has made its piece makes no second one, with one exception: when the judge workflow's same-day rescue closed that piece's draft the day gets one more (`due.mjs` `replacedToday` reads the rescue's own `replaced:` comment of today; `MADE_A_DAY` = 2 at most). A draft a person closed opens nothing. The judge workflow's `rescue` job closes a held reel that new words did not mend (a repeat, the film itself, still held after two tries at a rewrite, or no rewrite could be made in the run that picked it up again) and starts this workflow once with `mode=make`; the closed piece does not count in its week and never returns, so the plan gives the next one.

The order for everything is in [`switching-on.md`](switching-on.md). `social-reel-planner.yml` runs daily and does nothing unless the repo variable `SOCIAL_REEL_PLANNER_ENABLED` is `true`. Even then it films and remembers nothing while no reel could become a draft (`receiver.mjs`: the owner accepted the plan, `reel` is in `media.allowedKinds`, `SOCIAL_VIDEO_ENABLED` and `SOCIAL_FORMAT_PLANNER_ENABLED` are on). A reel made then would be lost, and a script for a date with it for a year. The cron and the home clock (`scripts/ops/clock-table.json`) both start it, because GitHub often drops a cron. Runs wait for each other, and a day that has its piece makes no second one. `due.mjs` decides that before anything is installed, and the browser is installed only when the plan has a piece.

Two modes by hand need no switch. `plan` (the default) prints the plan and makes nothing. `rehearse` makes one real piece and only uploads it as `reel-rehearsal`: no draft, no post, and it is not remembered. It also runs on a branch (`gh workflow run social-reel-planner.yml --ref <branch> -f mode=rehearse -f kind=week -f date=2026-12-06`), so a change can be seen on film before it is merged. Choose a format and a day with it: `kind: week`, `date: 2026-12-06` gives that Sunday's round-up. It fails when nothing was made, and the log names every candidate it dropped. A run is called `social-reel-planner (make)` only when it is real.

The watchdog looks once a day while the switch is on (`scripts/watchdog/check-reel-planner.mjs`). It opens "Watchdog: the reel planner needs a look" when nothing takes its reels, when the last real run failed, when no reel was made for four days since it was last switched on, or when fewer than 30 days of written clues or dates are left. When the check itself cannot run it opens "Watchdog: the reel planner check itself fails". What the last 14 days made is read back from at most 500 runs; with more than that the run and the check stop and say so.

## Adding to it

- **A clue or a date:** a script in `written/`. Hook first, payoff last, three to five lines of two to five words, a question of its own, and `told` for the caption. Run `review-written.mjs` for the seal. A drawn thing may show only what the clue's own note says.
- The dates are written up to 17 March 2027, and there are eleven clues, one a week. After that both formats stop by themselves until someone writes more; the watchdog says so a month ahead.
- A date's script has a `day`. The test and the watchdog read it.
- **A way to tell a format:** a structure in its file, with its own opening in `OPENINGS`.
- **A fixed line:** `lines.mjs`. It may hold no fact; a fact is a slot, and a slot needs a rule in `words-gate.mjs`.
