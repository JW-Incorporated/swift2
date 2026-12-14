# The Blank Spaces series

One reel for each chapter of the Blank Spaces thread, asked for by the owner on
2026-12-14. It starts with the teaser `blank-spaces`. All of its data is in
`scripts/social/lib/blank-spaces-series.mjs`; `studio/by-hand/series.mjs` turns one
entry into a timeline.

```
node scripts/social/studio/render-reel.mjs --by-hand blank-spaces-rel-harris --out-dir <dir>
```

## The shape

Two lines of hook on a photo of her, the bar and a finger on this chapter, its card
on the real site, the turn, and a crumb: what the next reel is about and a question
people can answer. 12 to 16 seconds. Photo, colour and music change every time.

## Rules

- Facts only, from the site's data and archive. The studio counts months, years, songs
  and albums itself. A chapter without a source on the site needs one in its entry.
- Never why something ended, who was at fault, or whom a song is about, unless she or
  he said so in public and the source is stored here.
- The big photos are always of her. His name and small portrait appear only where the
  site's own card shows them, and no other name may be on screen.
- No lyrics. Warm or funny, never mean.
- The hook photo is sharp at full screen (enlarged 1.4 times at most), from that time,
  without print on it. The render refuses a smaller one.
- `rel-kennedy` and `single-2016` are left out.
- Every word, photo, chapter and track is written out in the entry; anything else is
  refused. Only the owner may approve one. It is known by its name, its file, its hook, a
  story its words stand on, or two of the stories it shows. A new render has a new hash: add it to
  `films`.
- Music is a piece of the bank (`reel-studio.md`), never the one the reel before played.

## Hook photos the archive lacks

Checked on 2026-12-14: every photo of a story that may be shown, up to six months
around the chapter, at its largest size.

- **None of her:** rel-jonas, rel-hiddleston.
- **Only with print on it, or a stage from afar:** single-2008, rel-lautner, rel-mayer.
- **Only from afar, or from months before:** single-2012, rel-styles.

These need a photo added to the archive before their reel is made.

## Order and calendar

Three a week, Monday, Wednesday and Friday, so never two days running, and inside the
week's five reels. `seriesSchedule(from)` gives the days; it queues nothing, and the
planner does not call it yet. An id without an entry in `SERIES` cannot be rendered.

| # | Chapter | Ready |
|---|---|---|
| 0 | single-2013 (teaser) | yes |
| 1 | rel-gyllenhaal | yes |
| 2 | single-2010 | |
| 3 | rel-harris | yes |
| 4 | rel-styles | |
| 5 | single-2008 | |
| 6 | rel-alwyn | yes |
| 7 | single-2012 | |
| 8 | rel-mayer | |
| 9 | rel-hiddleston | |
| 10 | single-2011 | |
| 11 | rel-lautner | |
| 12 | single-early | |
| 13 | rel-jonas | |
| 14 | single-2023 | |
| 15 | rel-kelce | |
