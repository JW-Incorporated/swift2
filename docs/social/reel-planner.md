# The reel planner

Plans and makes the short videos by itself, from the site's own data. Code: `scripts/social/planner/**`, on top of the reel studio (`reel-studio.md`). No LLM. It posts nothing, queues nothing and approves nothing.

```
node scripts/social/planner/dry-run.mjs [--days 14] [--why]      the plan, to read
node scripts/social/planner/make.mjs --out <dir>                 makes what is due today and tomorrow
```

Both need the content bundle (`npm run sync:content`).

## What it makes

| Format | Made from | Ways to tell it | When |
|---|---|---|---|
| On this day | One vault story with a script in `written/on-this-day.mjs` | As its script says | Its own date |
| This week in Taylor | Two to four stories of the last seven days that have a real photo and that a fan is happy about | `countdown`, `straight-in`, `front-page` | Sunday, made that day |
| Clue file | One confirmed pair with a script in `written/clues.mjs` | As its script says | Once a week |
| Site cut | The site itself | `era`, `versus`, `search`, `theme`, `web` | Fills what is left |

Seven places a week at most, one a day; five to seven is the aim, and an empty day is better than a weak piece. `mix.mjs` divides them by the measured mix (`loadMix` in `scripts/social/lib/reel-mix.mjs`, `results.md`) once that exists, and by the growth plan's starting volumes when it is missing or odd. A dropped format gets nothing, any other at least one place, the round-up never more than one. Site cuts may take one place that another format left open.

Order in the plan: news, dated pieces, the rest. "No piece" is a valid answer: a day without a good story stays empty.

**Then / Now is not made.** Issue #7701 asks that a person or the draft judge reads the linking sentence with both headlines. Code cannot do that, so its place goes to the other formats.

## Never the same twice

`social/reels/ledger.json` lists what was made and from what. `ledger.mjs` holds the rest periods: a story or photo 30 days (14 before its own anniversary), a site-cut subject 56, a tune 42, a clue or an anniversary 300, a caption line 21. Two neighbouring pieces never share an opening or a mood. An id or a caption is never used again at all, because the posting side recognises a piece by them. The same data, ledger and first day always give the same plan.

Music is our own: eight moods, seven keys, three chord loops, and a melody seed per piece (`music.mjs`).

## Words

A line on screen is one of three things, and `words-gate.mjs` refuses anything else:

- **A line someone wrote** (`written/*.mjs`), for clues and dates. Each stands on a quote from the record, and a number or name in it must be in the record too. `seal` is a hash of what was read: when the title, the date or a field it stands on changes, the script is out of use. `node scripts/social/planner/written.mjs` lists those, with the seal to set after reading the script against its source again.
- **A fixed line** (`lines.mjs`) without any fact. A fact is a slot, worked out again by the gate.
- **Two to four words from a headline**, also `headline.mjs`: "a surprise song", over the photo of a story whose page follows. Whole from its "a" or "her" to a border in the sentence, or nothing.
- **A short line from a headline** (`headline.mjs`), for the week's news, which nobody can write in advance. It only drops the end, at a stop or before a phrase that can go, and never where a number, a "not" or the source of the claim would go with it. When no line results, the video shows the story's photo and then its page with the whole headline.

A caption is a feeling without any fact in it, the story as a fan would say it, and a question (`captions.mjs`). The story is the `told` line of the script, held to the record like the lines on screen, or for a round-up the glimpses of its headlines. Half of the captions also say who we are, in one of seven ways. Three hashtags at most. Anything else is refused, whoever wrote it.

A story known only from the live feed is used only in "This week", and only with "<outlet> reports" on screen. It is left out when its headline has a number, because the studio cannot look that number up.

## Which stories

The studio's `storyFault` decides whether a story may be shown, as a card or as a whole page. On top of that `world.mjs` leaves out old quarrels, in every format: named people anywhere in the record, and words like "feud" or "backlash" in the title or lead.

"This week" also leaves out news in which she loses, is passed or is criticised (`SOUR` in `week.mjs`). With fewer than two stories left there is no round-up. A logo, poster or sleeve never fills the screen: that story goes straight to its page.

The TTPD and Showgirl era pages are not filmed as a front door, because they open on stories the studio refuses.

## Checks

Before filming: the studio's schema, stories, claims and text checks, then the words gate, then the house voice rules on the caption. After rendering, the studio's own (file bounds, photos, the right page, nothing blank or frozen) and then `check.mjs`: length, loudness, movement in the first second, every named story seen on screen, no error words. A piece that fails is dropped, with the reason in the log, and the next candidate tried, three at most. A story whose card or photo the site does not show that day counts for a third of a try, because it says nothing about the next one.

## Handing over

Each piece comes out as `<id>.mp4`, `<id>.jpg` and `<id>.json`. The JSON is a reel queue item. `record.mjs` is the only file that knows that format. It carries `format`, so the results can tell the formats apart. It has no `critique` and no approval: Tree adds the first, his workflow the second.

## Switching on

`social-reel-planner.yml` runs daily and does nothing unless the repo variable `SOCIAL_REEL_PLANNER_ENABLED` is `true`. Two modes by hand need no switch. `plan` (the default) prints the plan and makes nothing. `rehearse` makes one real piece and only uploads it as the run's artifact: no ledger entry, no pull request, no draft, no post. Choose a format and a day with it: `kind: week`, `date: 2026-12-06` gives that Sunday's round-up. It fails when nothing was made, and the log names every candidate it dropped. The plan follows `reels.maxPerPlatformPerDay` in `social/strategy-params.json`: at 1, at most seven pieces a week.

## Adding to it

- **A clue or a date:** a script in `written/`. Hook first, payoff last, three to five lines of two to five words, a question of its own, and `told` for the caption. Run `written.mjs` for the seal. A drawn thing may show only what the clue's own note says.
- The dates are written up to the end of March 2027, and the clues last about eleven weeks. After that both formats stop by themselves until someone writes more.
- **A way to tell a format:** a structure in its file, with its own opening in `OPENINGS`.
- **A fixed line:** `lines.mjs`. It may hold no fact; a fact is a slot, and a slot needs a rule in `words-gate.mjs`.
