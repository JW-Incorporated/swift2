# Long Story Short: the daily game (`/daily`)

Owner instruction, 2026-12-23: "use more fable tokens please. allow fable to be creative. do cool
stuff". Lane: a daily fan game that gives a Swiftie a reason to come back every day and something
to share. Decision record: `docs/decisions.md` 2026-12-23.

## What it is

One puzzle a day at `longlivets.com/daily`. Five moments from the vault are shown as cards,
headline only, out of order. The player puts them in order, earliest first, and checks. Four tries.

After each try every card is marked:

- **In place** (green): it is exactly where it belongs. It locks.
- **One away** (amber): it belongs one place up or down.
- **Further** (grey): two or more places away.

When the day is over, solved or not, the five cards turn over in their true order. Each one takes
its own era's colours, shows its date and era, and links to its story page (`/story/<slug>`). The
player gets a result named after a song title (Mastermind, Fearless, Daylight, Out of the Woods;
Begin Again for a miss), a streak, their record, a countdown to the next puzzle, and a share button.

The share text is the Wordle shape: the puzzle number, the score and one row of squares per try.
It names no moment and no date, so it cannot spoil the day:

```
Long Story Short #12 2/4
🟩🟨🟨🟩⬛
🟩🟩🟩🟩🟩
Five Taylor Swift moments, one order (fan-made): https://www.longlivets.com/daily
```

The name is the title of a song (evermore, track 12), as Blank Spaces is. It is a single constant
(`DAILY_GAME_NAME`), so renaming it is a one-line change.

## Why it is worth having

- **A reason to come back.** A new five every day, a streak to keep, and a week that ramps like a
  crossword's: Monday and Tuesday are career landmarks years apart, midweek is anything in the
  vault, Saturday and Sunday are five moments from one stretch of her life.
- **A reason to share.** The square grid is the most recognised share format there is, and ours
  ends in a link.
- **It sends people into the vault.** Every finished game ends on five story links. The vault has
  660 stories that qualify today, so the game does not repeat itself, and it needs no new content:
  every card is a story the site already publishes.
- **It costs nothing to run.** No model call, no database, no account, no new service.

## Rules the build holds to

1. **No lyrics.** There is no guess-the-lyric mode. A card is a story headline, and a headline is
   only used when everything it puts in quotation marks is the title of a song or album in the
   track guide (`quotesOnlyTitles`). A headline that quotes anything else is left out, because code
   cannot tell a quoted remark from a quoted line.
2. **Confirmed facts only.** A card must be a story with its own page, a source, no "unconfirmed"
   label, and a date the vault states to the day or the month (`isDailyCandidate`). The game adds
   no fact of its own: the order is the vault's dates.
3. **Never a coin toss.** Any two cards of a day are at least 45 days apart (120 midweek, a year on
   easy days), so a month-only date can never make the order ambiguous.
4. **The same puzzle for everyone, from baked data.** A day's five are a pure function of the day
   and the vault (`pickDailyMoments`): each story is ranked by a hash of the day and its slug, and
   the day's rule walks the ranking. No randomness, no model, no stored state on a server.
5. **Stable under new content.** A story must have been on the site for 7 days before it can be a
   card, so nothing published during a day can change that day's puzzle. And because stories are
   ranked, not shuffled, a new story only changes a later day if it out-ranks one of that day's five.
6. **No repeats within a fortnight.** Days are grouped in fortnights. A fortnight is drawn in
   order, each day skipping what the earlier days drew, and odd and even fortnights draw from two
   fixed halves of the pool. A day depends on at most the 13 days before it.
7. **A headline that prints a year is never a card** (it would answer the question).
8. **On the device only.** The board for the day and the record (played, solved, streak, best) live
   in one localStorage key, `longlive.daily.v1`. Nothing is sent anywhere. The privacy policy's
   "What stays on your device" section lists it.
9. **Offline after load.** The server sends the puzzles for yesterday, today, tomorrow and the day
   after (UTC); the browser picks its own calendar day. From then on the page needs no network: a
   tab left open rolls to the next day's puzzle at the player's midnight by itself.
10. **Fan-made, and never in her voice.** The page, the invite card, the share text and the share
    picture all say fan-made. No copy speaks as her.

## What the player sees, state by state

| State | What is on the page |
|---|---|
| Server HTML / first paint | The title, one line of instructions, "How it works", and an empty board shape. No moment is printed until the browser knows the visitor's day. |
| Playing | "No. 12 · Wednesday · Across the eras", five cards (tag + headline), a "Check the order" button that stays at the foot of a phone screen, and four rows of empty squares. |
| A card is picked up | It is outlined; the hint reads "Now tap the moment to swap it with." Arrow keys move a focused card. |
| After a try | The row of squares fills; each unmoved card shows its mark; cards in place lock. The button is off until something moves ("You have tried this order"). |
| Solved | "Solved in 2 of 4", the result's name, the squares, Share, the record, "Next five in 5h 12m", then the five stories in true order with dates, era colours and links. |
| Out of tries | "Not this time", "Begin Again", and the same reveal. The streak counts days finished, so a miss does not end it. |
| Came back the same day | The same board or the same result, from the device. |
| Midnight with the tab open | The next day's board, if the page was sent it; otherwise "A new puzzle is out. Load today's five". |
| No JavaScript | The page text, and a note that the board needs JavaScript. |

## Where it is reachable

- `/daily`, in `sitemap.xml` (changes daily).
- A card on every story page, every era page and the Blank Spaces page (`DailyGameInvite`).
- A link in the home page's footer (the website-only row, era stream only).
- The share text and its link preview (`app/daily/opengraph-image.tsx`).

Not done here, on purpose: no tab in the reader's bottom bar and nothing in the shared reader UI
(`packages/ui`), which the parity gate compares with the app. The app does not have the game yet.

## Acceptance criteria

- [x] `/daily` renders on a 390 px phone and at 1280 px, every state above, with an empty console
      on a production build.
- [x] The puzzle for a day is the same on every call and independent of the pool's order
      (`daily-game.test.ts`).
- [x] On the real vault, every day from the launch to 440 days on has a puzzle of five confirmed,
      sourced stories, in true date order, at least 45 days apart, with no repeat inside a
      fortnight, and no headline that prints a year or quotes anything but a title
      (`daily-game-pool.test.ts`).
- [x] A story published on the day does not change the day's puzzle.
- [x] The share text holds only the fixed words, the squares and the link.
- [x] Every reveal card links to `/story/<slug>`, and that page exists.
- [x] The streak, the record and a half-played board survive a reload; a corrupt or tampered
      localStorage value is read as empty and can never put a foreign link on the page
      (`daily-game-state.test.ts`).
- [x] Every date-dependent test injects its clock. None reads the wall clock, so the suite passes
      with the system clock moved any distance ahead.
- [x] `/daily` stays under the 150 KB per-page client JS budget (`check:budget:bundle`).

## Files

| File | What |
|---|---|
| `apps/web/lib/longlive/daily-game.ts` (+ test) | The rules: day arithmetic, the week's ramp, the picker, marking a try, the share text. Dependency-free; the client imports it. |
| `apps/web/lib/longlive/daily-game-state.ts` (+ test) | What the device holds: board, tries, record, streak. Pure functions and a never-throwing parser. |
| `apps/web/lib/longlive/daily-game-pool.ts` (+ test) | Server only: which vault stories may be a card, a day's puzzle, and the four-day window the page is sent. |
| `apps/web/components/daily/DailyGame.tsx` (+ test) · `DailyCard.tsx` · `DailyResult.tsx` · `marks.tsx` | The board, one card of it, and the result (client). |
| `apps/web/components/daily/DailyGamePage.tsx` · `DailyGameInvite.tsx` | The server-rendered page around the board, and the card other pages link from. |
| `apps/web/app/daily/page.tsx` (+ test) · `opengraph-image.tsx` | The route and its share picture. |
| `components/findable/{StoryPage,EraPage,BlankSpacesPage,HomeFooter}.tsx` | One invite each. |
| `lib/longlive/findable.ts` · `app/sitemap.ts` | `/daily` in the one list of pages. |
| `packages/ui/src/reader/legal/lib/legal-privacy-a.ts` | The localStorage entry, disclosed. |

## Later, if it earns it

- The same board in the app (the rules and state files have no web dependency).
- A second game from the clue pairs or "which came first" on the same daily frame.
- A social format that posts the day's empty grid with the link (through the existing planner,
  judge and peer review, behind its own switch).
