# The Blank Spaces series

"Blank Spaces" is the site's map of her relationships, named after her song: who, when,
how long, how long she was single, and which songs belong to which time. The series shows
that map. **It is never about the gaps, and a single stretch is never called a blank
space.** The owner asked for the series and corrected its meaning on 2026-12-14.

It starts with the teaser `blank-spaces`, the whole map. Then comes one reel for each
chapter. The data is in `scripts/social/lib/blank-spaces-series.mjs`;
`studio/by-hand/series.mjs` turns one entry into a timeline.

```
node scripts/social/studio/render-reel.mjs --by-hand blank-spaces-rel-harris --out-dir <dir>
```

## The shape

| Part | What it says |
|---|---|
| Hook, on a photo of her | The most surprising true thing about this chapter: a length, a number, a song |
| The bar | Who, to scale. The bar has the same size in every film, so the lengths compare |
| The card on the site | Name, years, length and the songs filed there |
| The turn, on a photo of her | What became of that work |
| The end | The length of the next stretch on the bar, longlivets.com, made by fans |

12 to 16 seconds. Photo, colour and music change every time. A reel about a single
stretch has the same shape: how long, and what she made or released in it.

## Rules

- Facts only, from the site's data and archive. The studio counts months, years, songs
  and albums itself. A chapter without a source on the site needs one in its entry.
- Never why something ended, who was at fault, or whom a song is about, unless she or
  he said so in public and the source is stored here. Say where the site files a song.
- The big photos are always of her. His name may stand over the bar and on the site's
  card, his small portrait only on the card. No other name may be on screen.
- The end asks nothing: no question, no call to share or tag, no slogan.
- The caption links the series' page, `https://www.longlivets.com/blank-spaces` (the
  indexable page of the thread `love-story`; the older `?lens=love-story` link still
  passes), not the bare name (2026-12-18). `check-drafts.mjs`
  (`checkSeriesLink`) fails a series reel without it; the twelve captions staged or approved
  before then keep the bare name as signed (`SERIES_BARE_NAME`, shrink-only).
- No lyrics. Warm or funny, never mean.
- The hook photo is sharp at full screen (enlarged 1.4 times at most), from that time,
  without print on it. The render refuses a smaller one.
- `rel-mayer` gets no reel (2026-12-16): neither of them has said in their own words that
  they dated, and the press only reports it. The single stretch after it is shown without
  a length, because its start is his end.
- `rel-kennedy` and `single-2016` get no reel. Kennedy is not named either; his stretch
  is on the bar without a name and he is one of the ten.
- `single-2023` is not called single: the site's own note on those months names a
  reported romance. Say the length and the songs.
- Every word, photo, chapter and track is written out in the entry; anything else is
  refused. Only the owner may approve one. It is known by its name, its file, its hook,
  the line with his name, a story its words stand on, or two of the stories it shows. A
  new render has a new hash: add it to `films`.
- Music is a piece of the bank (`reel-studio.md`), never the one the reel before played.
- The open card shows only its songs (2026-12-16, review): its head, with his name and
  picture, the length, what the site calls it ("months solo") and any line of what came
  after, is hidden, because no claim of ours stands behind those words. The render refuses a
  card that shows any other word (`cardFault`, `scenes/chapter.mjs`).
- `rel-kelce` has not ended. Its length is counted to the day of the render ("3 years so
  far"), and no word on screen may call it over: `forever`, `always`, `ended`, `finished`,
  `for good` and the like are refused in a reel that opens a chapter with no end.
- `single-2010` has no length on screen: what came out in it, and that Gyllenhaal is next.
- **The caption of a single stretch** (2026-12-16, after single-2008 and single-2011 failed
  the judge twice as a narrator listing facts): write it around ONE concrete detail a fan
  feels, one song from the card and one moment from a stored story of those months, in the
  first person. No "the site files", "in those months" or "the bar shows", and no list of
  tour facts. The length may appear once, in passing, and must agree with the film.
- **When the reviewer holds a series reel** (2026-12-23, `docs/decisions.md`): the film stays
  as it is and the caption is written again by the judge workflow, at most twice, and judged
  again at the same strict bar each time (`scripts/social/captions/by-hand.mjs`). Only the
  lines before the fixed ending change; the page line, the fan-made label and the tags are
  put back by code. The rules above bind the rewrite, and code throws one away before the
  judge sees it (`scripts/social/captions/by-hand-rules.mjs`) unless: every word is one the
  caption or the on-screen text already has, her own name, an everyday word, or a title of
  hers, an award show or a venue that the sources state (so nobody new is named, by first
  name or by surname); every number, month,
  weekday and one-word count ("twice", "half", "decade") is in the chapter's sources or on
  screen; nothing of three words or more is in quotation marks; "about" only means "roughly" or follows think/talk/know with the
  piece's own work behind it ("i think about that number"); none of the listed words about a break-up,
  blame, feelings, an ex or whom a song is about appears; "Blank Spaces" is only the name of
  the whole map (never singular, never "a/this/her blank spaces", never "the blank spaces
  between"; "our blank spaces timeline" is right); and "gap" is not said. A try that is thrown away counts as one of the two. What
  code cannot see (a lyric without quotation marks, a name that is also an everyday word)
  is the strict judge's to refuse. The approved caption is still what the reel opens with.
- A story's other photo is shown by its library id (`picture`), never by changing the
  story's card. A tall photo may be shown whole (`whole: true`), so the card's crop does
  not cut off her face; a wide one is not, since the card would leave a gap under it.

## Hook photos the archive lacks

Checked on 2026-12-14: every photo of a story that may be shown, up to six months
around the chapter, at its largest size.

- **None of her:** rel-hiddleston. (rel-jonas: the 2008 VMAs press photo, added to
  "Fearless arrives" as its second picture, 2026-12-16.)
- **Only with print on it, or a stage from afar:** single-2008 (the 2008 AMAs press photo
  is being added), rel-lautner (the 2009 VMAs gown, print behind her, shown whole).
- **Only from afar, or from months before:** single-2012, rel-styles.

These need a photo added to the archive before their reel is made.

## Order and calendar

The order is the owner's (2026-12-16). It reads along the bar where it can, so that the end
of one reel ("Next on the bar") is often the next reel; the end is true in any order,
because it speaks of the bar and not of the calendar. rel-mayer has no reel.

Three a week, Monday, Wednesday and Friday, so never two days running, and inside the
week's five reels, from the teaser on Friday 18 December. `seriesSchedule('2026-12-18')`
gives exactly these days; it queues nothing. A chapter without a passed film keeps its
day empty: nothing moves up. An id without an entry in `SERIES` cannot be rendered.

| # | Chapter | Day | Ready |
|---|---|---|---|
| 0 | the whole map (teaser) | Fri 18 Dec | yes |
| 1 | rel-gyllenhaal | Mon 21 Dec | yes |
| 2 | single-2011 | Wed 23 Dec | yes |
| 3 | rel-harris | Fri 25 Dec | yes |
| 4 | rel-hiddleston | Mon 28 Dec | no: its film failed the judge; the day stays free |
| 5 | rel-alwyn | Wed 30 Dec | yes |
| 6 | single-2023 | Fri 1 Jan | yes |
| 7 | rel-kelce | Mon 4 Jan | yes (posted by 2027-09-23 at the latest) |
| 8 | rel-jonas | Wed 6 Jan | yes |
| 9 | single-2008 | Fri 8 Jan | no: its film failed the judge; the day stays free |
| 10 | rel-lautner | Mon 11 Jan | no: its film failed the judge; the day stays free |
| 11 | single-2010 | Wed 13 Jan | yes |
| 12 | single-2012 | Fri 15 Jan |  |
| 13 | rel-styles | Mon 18 Jan |  |
| 14 | single-2013 | Wed 20 Jan |  |
| 15 | single-early | Fri 22 Jan |  |

## Drafts that open on time

Nobody has to open a series draft by hand. Each finished reel waits on main in
`social/scheduled/<id>.json` (its queue item, without approval or judge record) and
`<id>.jpg` (its poster, in LFS), with its film already in the reel store. That folder is
inert: the poster, the judge and the approval never read it, and `store-reel.mjs prune`
keeps its films.

```
node scripts/social/series-drafts.mjs stage --item <item.json> --video <film.mp4> --poster <poster.jpg>
```

checks the item and its film (the sha256 must be in the reel's `films`, and not retired),
uploads the film, and writes the two files, which go to main through an ordinary PR.

`social-series-drafts.yml` (hourly, and on the home clock; only while `SOCIAL_VIDEO_ENABLED` is
`true`, never under `SOCIAL_FREEZE`) opens each one **30 hours before its `scheduledAt`**,
through `series-drafts.mjs put`, `check-drafts` and `rehearse-reel`, as one
`tree/draft/reel-<id>` PR created with the label `social-draft`. From there it is a
hand-opened draft: the judge, the peer review at the strict bar (decisions 2026-12-21), and the heads-up with its veto.

It never opens one that had a draft before, open, merged or closed, or that is queued,
posted or failed, so nothing goes red after the series. A run that pushed the branch and
died before the PR is picked up by the next one, which opens the PR only when the branch
is exactly this draft. It is red for a film the series does not list, an open draft
without its label, a branch that is not exactly the draft, or a slot that passed 12 hours
ago without a draft.

Why 30 hours: the poster waits for `scheduledAt` and then takes the next free reel slot
(one a day, `reels.maxPerPlatformPerWeek` a week, the earliest `scheduledAt` first); an
evergreen reel stays postable for 14 days after it. A draft without the owner's tick is
closed 48 hours after it opened (`retire-stale-drafts.mjs`), and the approval message must
stay among the channel's last 100. So the owner has a day before the slot, and 18 hours
after it, to tick.

The reel planner counts the waiting reels in `social/scheduled/` as taken days in its
memory (`readScheduledItems`), so with three series reels a week it plans at most four
reels of its own there (seven a week since 2026-12-21, one a day), on the other days. Delete `social/scheduled/` when the series is over,
so that `store-reel.mjs prune` can remove the films.
