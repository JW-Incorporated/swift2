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
| On this day | One vault story at least two years old, on its own date | `rewind`, `close-up`, `era-dive` | Any date with a story worth it |
| This week in Taylor | Three or four stories of the last seven days | `countdown`, `straight-in`, `diary` | Sunday, made that day |
| Clue file | One confirmed pair with an entry in `clue-props.mjs` | `thing-first`, `payoff-first`, `case-file` | About once a week |
| Site cut | The site itself | `era`, `versus`, `search`, `theme`, `web` | Fills what is left |

Nine places a week at most. `mix.mjs` divides them by the measured mix (`loadMix` in `scripts/social/lib/reel-mix.mjs`, `results.md`) once that exists, and by the growth plan's starting volumes when it is missing or odd. A dropped format gets nothing, any other at least one place, the round-up never more than one. Site cuts may take one place that another format left open.

Order in the plan: news, dated pieces, the rest. "No piece" is a valid answer: a day without a good story stays empty.

**Then / Now is not made.** Issue #7701 asks that a person or the draft judge reads the linking sentence with both headlines. Code cannot do that, so its place goes to the other formats.

## Never the same twice

`social/reels/ledger.json` lists what was made and from what. `ledger.mjs` holds the rest periods: a story or photo 30 days (14 before its own anniversary), a site-cut subject 56, a tune 42, a clue or an anniversary 300, a caption line 21. Two neighbouring pieces never share an opening or a mood. An id or a caption is never used again at all, because the posting side recognises a piece by them. The same data, ledger and first day always give the same plan.

Music is our own: eight moods, seven keys, three chord loops, and a melody seed per piece (`music.mjs`).

## Words

A line on screen is either a run of the story's own words or one of the fixed lines in `lines.mjs`. `words-gate.mjs` checks each against its source and works out every number, date, name and era again. A headline is told whole or not at all. A caption is a feeling without any fact in it, whole sentences of the story, a question, and who we are (`captions.mjs`). Anything else is refused, whoever wrote it.

A story known only from the live feed is used only in "This week", and only with "<outlet> reports" on screen. It is left out when its headline has a number, because the studio cannot look that number up.

## Checks

Before filming: the studio's schema, stories, claims and text checks, then the words gate, then the house voice rules on the caption. After rendering, the studio's own (file bounds, photos, the right page, nothing blank or frozen) and then `check.mjs`: length, loudness, movement in the first second, every named story seen on screen, no error words. A piece that fails is dropped and the next candidate tried, three at most.

## Handing over

Each piece comes out as `<id>.mp4`, `<id>.jpg` and `<id>.json`. The JSON is a reel queue item. `record.mjs` is the only file that knows that format. It carries `format`, so the results can tell the formats apart. It has no `critique` and no approval: Tree adds the first, his workflow the second.

## Switching on

`social-reel-planner.yml` runs daily and does nothing unless the repo variable `SOCIAL_REEL_PLANNER_ENABLED` is `true`. Before that, run it by hand with `plan_only` (the default); it prints the plan and makes nothing. The plan follows `reels.maxPerPlatformPerDay` in `social/strategy-params.json`: at 1, at most seven pieces a week.

## Adding to it

- **A clue:** one entry in `clue-props.mjs`. The picture may show only what the clue's own note says.
- **A way to tell a format:** a structure in its file, with its own opening in `OPENINGS`.
- **A fixed line:** `lines.mjs`. It may hold no fact; a fact is a slot, and a slot needs a rule in `words-gate.mjs`.
