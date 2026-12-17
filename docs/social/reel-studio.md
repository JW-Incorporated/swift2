# Reel studio

Short reels cut from the real site, set to music of our own.
Code: `scripts/social/studio/**`. It posts nothing and adds nothing to the
video library; the output is a file for a person to judge.

```
npm run sync:content
node scripts/social/studio/render-reel.mjs --reel scripts/social/studio/reels/the-snake.json --out-dir <dir> --cache-dir <dir> --proof 4
node scripts/social/studio/render-reel.mjs --reel scripts/social/studio/reels/the-snake.json --out-dir <dir>
```

The second command writes a contact sheet at four frames a second, in seconds.
Work on that, then render. `--cache-dir` keeps films and page requests between
proofs; a cached site goes stale, so a render for keeps leaves it out, films
everything afresh and removes its work folder. Story status is checked on every
run, cache or not. `--as <name>` names the files something other than the
timeline's id. Needs Playwright's chromium, ffmpeg and ffprobe.

The mp4, the master and the poster appear together once every check has passed.
What an earlier run left under the same name is removed at the start, so a
failed run leaves nothing that looks finished. A scene may take 5 minutes, an
ffmpeg call 6, a whole render 25 (`limits.mjs`).

## A timeline

One JSON file per reel in `studio/reels/`. All times are beats of its track.
The contract is `schema.mjs`: unknown fields are refused. `reelFindings(reel,
archive)` in `check-reel.mjs` runs every check that needs no browser; a planner
should call it on each draft. To choose a story, ask `storyFault(story,
{ wholePage })` in `standing.mjs` first: it gives the reason a reel may not show
it, or null.

- `track`: `glasshouse` (bright, 120 bpm), `night-bus` (skipping, 129 bpm) or
  `shed` (dark then open, 90 bpm). Each track's `marks` in `music/tracks.mjs`
  name the beats worth cutting on. Or a piece of the music bank (below) by name and
  length: `bank.<name>.<beats>`.
- `seed` (optional, 1 to 999999): a new piece in the track's mood. It changes the
  key, chords, melody, drums, bass and where the drop falls, never the tempo or
  length. The same seed gives the same samples. Read its beats with
  `trackMarks(track, seed)`. Without a seed the track plays as written. No two
  reels may share a track and seed.
- `scenes`: name to `{ scene, ...options }`; the options are in
  `scene-options.mjs`. A scene that shows a story or a clue names the `era` it is
  shown under. If the archive files it under another, or its title opens with
  another album, it is refused unless `CROSS_ERA` in `stories.mjs` lists that story
  with that one era. `crossEra` then carries the reason in a sentence, and the page
  is filmed with its date but without the era word beside it.
- `shots`: what is on screen, with no gaps or overlaps. `in` is seconds into the
  film; `sync: { mark, beat }` puts a moment of the film (a tap, a result) on a
  beat instead. `speed` is a number or a ramp `[[beat, speed], ...]`. `cam` is a
  list of camera keys; a `spot` aims at something the film measured (`card`,
  `photo`, `tile`). Zoom under 1 shows the page as a held phone over its own
  glow. `tiles` draws a wall of films, `crop`ped to a spot. `enter` is one of
  `cut`, `punch`, `whip`, `iris`, `slash`, `flash`, `drop`, `fade`.
- `calm: true`: words fade in and stand still, and only `cut` and `fade` are
  allowed, without `kick` or `flash`, and a camera only as one slow push-in (the
  weekly round-up).
- `text`: `lines`, `size`, `y`, `*loud*` words, `scrim: "up" | "down"` to keep
  page text from showing behind it. Any date, number or distance needs an entry
  in `claims`, which is worked out again from the archive:
  `{ says, story, field }` (`date`, `title`, `summary` or `body`),
  `{ says, from, to, unit }` for the time between two stories,
  `{ says, clue, at }` (`plant` or `payoff`) or `{ says, count: "eras" }`. Only a reel made by
  hand may use the ones of "Blank Spaces": `count` as `"relationships"`, `"solo"`
  (single stretches) or `"songs"`, and `{ says, chapter, fact }` for one chapter.

## The music bank

Finished pieces of our own that the owner approved by ear. Git holds the list only,
`studio/music/bank.json`: name, tempo, formats, size and sha256. The files belong on
the GitHub release that also keeps the reels (`social-reels`), as
`music-<name>-<hash>.mp3`; `REEL_MUSIC_DIR=<dir>` uses a local folder instead. Bytes
that differ from the list are refused.

```
node scripts/social/studio/music/add-to-bank.mjs --file <piece.mp3> --name <name> --bpm <n> --kinds week,clue,on-this-day,site-cut [--family <family>] [--bar <seconds>] --out-dir <dir>
```

Each entry also names its `family` (calm round-up, cosy indie-folk, warm country-pop, dark dramatic pop) and the `cuts` the maker suggested (fade start and end for a 12 s and a 15 s reel). The formats follow the family: calm round-up is `week`; indie-folk and country-pop are `on-this-day` and `site-cut`; dark dramatic pop is `clue` and `site-cut`. Eighteen pieces are listed, 3 to 5 per family. `piano-and-cello` begins on its second bar (`bar` 3.56): its first bars are low piano alone, and a cut from there is refused as dull. A reel gets the listed piece for its format that has been away longest, never the one the reel before or after it plays.

A reel begins on `--bar`, the piece's first clear bar, when its length still fits, and
else on the first beat; a bar that is not on a beat is refused. The last bar is struck
and fades out. The cut lasts whole frames, as many as the picture has. It is played at
-14 LUFS: a quiet piece with sharp peaks gets there through a lookahead limiter that holds
its peaks 1 dB under full scale. The listed bytes are never changed. The command measures the piece, writes its entry and leaves a copy under the right name in
`<dir>`. It uploads nothing. **Upload first, then merge the entry**: the planner uses
what is listed. The release is public, so an uploaded piece can be downloaded by anyone.

## What stops a render

- **A story that is not settled.** Every story id, clue, trail and claim is looked
  up in the local archive and in the one the live site serves. A stated
  confidence must be `official` or `confirmed_interview`. Most of the archive
  states none; those pass only with an official or established source on the
  repo's list, on a link that can belong to that outlet (`standing.mjs`). A whole
  story page may carry no open rumor, and no word such as "reportedly".
- **A blocked topic** (`topics.mjs`): relationships, dating, breakups, engagement,
  marriage, children, health, family trouble, politics, deaths, threats and
  courts. It is read from a story's tags, headline, summary, body and sources. The
  words are the shared `SENSITIVE` list of `../links/topics.mjs` and the site's
  redline gates, plus what only reels refuse. A story tagged Music may be about
  love in general, never about hers.
- **Anything else on screen.** The stage takes off the page every card and link
  for a story, look or theory that would be refused. What was really showing is
  then audited five times a second: ids, titles, hedging words, cookie banners
  and refused outlets' photos.
- **The wrong page**: a bad status, an error page, a title that is not the era,
  thread or story asked for, or a photo that did not load. A photo gets 12 s and
  one more try; the message then names it and its story, so another can be taken.
  Fonts and frames also have a time limit and are named (`loads.mjs`). When only a
  load failed, the scene is filmed once more. A scene loads its own fonts only: the
  stand-ins of the site's fonts need Arial, which a GitHub runner does not have.
- **A soft hook photo**: a `story-card` scene with `sharp: 1.4` refuses a photo that has
  to be enlarged more than that to fill the frame under the words (about 770x990 px at
  least). A small copy of a Wikimedia file is first replaced by a larger copy of it.
  `picture: <library id>` shows another photo of the story from `social/photo-library.json`
  in place of its card's own; a reel made by hand needs that id in its exception's
  `pictures`. `whole: true` shows a tall photo uncut, where the card would crop it.
- **A bad file**: blank for over 0.3 s or still for over 1.2 s anywhere, a track
  that clips or misses its loudness, text that is too small, too brief or outside
  the safe area, or a file outside `VIDEO_BOUNDS`.

The live site does not publish the Clue Web's data, so clues, trails and looks are
checked against this checkout only: pull before rendering. The checks read words
and addresses, so a person still looks at the finished reel.

## A reel made by hand

Her private life stays closed to every reel. The Blank Spaces thread has an
exception, because the owner asked for it: the teaser `blank-spaces`, described
here, and its series (`blank-spaces-series.md`), under the same rules. The teaser is
written out in `scripts/social/lib/owner-only-reels.mjs`: its stories, the chapters
it names and opens, where the site's list may begin, the names the site may show,
the sources behind them, its music and every word it adds. Anything else is refused.

```
node scripts/social/studio/render-reel.mjs --reel scripts/social/studio/by-hand/blank-spaces.json --by-hand blank-spaces --out-dir <dir>
```

- Without `--by-hand` it is refused. The planner never passes it, and without it
  no reel may film a chapter of that thread or name one in a claim.
- The timeline is in `studio/by-hand/`, not in `reels/`. Its music is a piece of the bank.
- "Blank Spaces" is the name of the whole map, after her song: who, when, how long,
  and the songs filed there. Never call a single stretch a blank space.
- The `chapter` scene hides every chapter but the one it opens; the bar still shows
  the others as coloured stretches without a name. With `first` the finger rests
  under another stretch before it taps. `chapter-rows` shows the site's own list from
  one chapter to the last. Both refuse to film words that leave the safe area, and a
  name that is not written out stops the render.
- Only the owner may approve it, however many reels he has approved, and his yes to
  it does not count towards Tree's turn. The draft is known by its id, its file's
  hash, its words and its story. **A new render has a new hash: add it to `films`.**

## Not wired up

A reel has sound and is 1080x1920. The video library accepts silent files only,
and X's upload limit needs a 720x1280 copy, so posting one needs a change to
`lib/video-render.mjs` and `lib/video-library.mjs` first.
