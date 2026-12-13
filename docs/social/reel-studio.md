# Reel studio

Short reels cut from the real site, set to music the studio writes itself.
Code: `scripts/social/studio/**`. It posts nothing and adds nothing to the
video library; the output is a file for a person to judge.

```
node scripts/social/studio/render-reel.mjs --reel scripts/social/studio/reels/the-snake.json --out-dir <dir> --work-dir <dir> --proof 4
node scripts/social/studio/render-reel.mjs --reel scripts/social/studio/reels/the-snake.json --out-dir <dir> --work-dir <dir>
```

The first writes a contact sheet at four frames a second, in seconds. Work on
that, then render. Keep `--work-dir` between runs: films and every page
request are cached there, so the live site is asked once. A cached site also
goes stale, so use a fresh one for a new reel. Needs Playwright's chromium,
ffmpeg and ffprobe.

## A timeline

One JSON file per reel in `studio/reels/`. All times are beats of its track.

- `track`: `glasshouse` (bright, 120 bpm), `night-bus` (skipping, 129 bpm) or
  `shed` (dark then open, 90 bpm). Each track's `marks` in `music/tracks.mjs`
  name the beats worth cutting on.
- `scenes`: name to `{ scene, ...options }` from `scenes.mjs`.
- `shots`: what is on screen, with no gaps or overlaps. `in` is seconds into the
  film; `sync: { mark, beat }` puts a moment of the film (a tap, a result) on a
  beat instead. `speed` is a number or a ramp `[[beat, speed], ...]`. `cam` is a
  list of camera keys; a `spot` aims at something the film measured (`card`,
  `photo`, `tile`). Zoom under 1 shows the page as a held phone over its own
  glow. `tiles` draws a wall of films, `crop`ped to a spot. `enter` is one of
  `cut`, `punch`, `whip`, `iris`, `slash`, `flash`, `drop`.
- `text`: `lines`, `size`, `y`, `*loud*` words, `scrim: "up" | "down"` to keep
  page text from showing behind it.

## What stops a render

Anything the site labels as less than confirmed, a photo from a refused outlet
or a blocked topic in the seconds a reel uses; a story card shown under another
era, or whose title opens with another album; text outside the safe area, too
small, too long or too brief to read; a picture that failed to load; a track
that clips or misses its loudness; a file outside `VIDEO_BOUNDS`. The gate
reads words and addresses, so a person still looks at the finished reel.

## Not wired up

A reel has sound and is 1080x1920. The video library accepts silent files only,
and X's upload limit needs a 720x1280 copy, so posting one needs a change to
`lib/video-render.mjs` and `lib/video-library.mjs` first.
