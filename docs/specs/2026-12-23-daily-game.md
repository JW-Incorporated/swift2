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
  658 stories that qualify today, so the game does not repeat itself, and it needs no new content:
  every card is a story the site already publishes.
- **It costs nothing to run.** No model call, no database, no account, no new service.

## Rules the build holds to

1. **No lyrics.** There is no guess-the-lyric mode. A card is a story headline. A headline is only
   used when everything it puts in quotation marks is the title of a song or album in the track
   guide (`quotesOnlyTitles`): code cannot tell a quoted remark from a quoted line, so a headline
   that quotes anything else is left out. That is a rule about quotation marks. A headline's
   unquoted words are the vault's own, written and reviewed under the site's no-lyrics rule; the
   game does not check them again.
2. **Confirmed facts only.** A card must be a story with its own page, a source, no "unconfirmed"
   label, and a date the vault states to the day or to a named month (`isDailyCandidate`,
   `datePrecision`). "Fall 2025" and "Late 2014" are not dates anyone can put in order, so those
   stories are never cards. The game adds no fact of its own: the order is the vault's dates.
3. **Never a coin toss.** Any two cards of a day are at least 45 days apart (120 midweek, a year on
   easy days). And whatever the gap, the picker refuses a pair the dates cannot order: two stories
   on the same day, or a month-only story with another in that month (`orderIsKnown`).
4. **The same puzzle for everyone, from baked data.** A day's five are a pure function of the day
   and the vault (`pickDailyMoments`): each story is ranked by a hash of the day and its name, and
   the day's rule walks the ranking. No randomness, no model, no stored state on a server.
5. **A story joins a week after it went live, and never unannounced.** A story with a publish day
   (`publishedOn`) can be a card 7 days after it. A story without one counts only if it was in the
   vault at the launch (`DAILY_BASELINE`, a frozen list of the names the stories had then; a
   renamed story is found by the old names the story ledger keeps, and one renamed with no old
   name kept drops out until it is stamped); one added later without the stamp stays out until it
   has it. So nothing published during a day can change that day's puzzle. Because
   stories are ranked, not shuffled, a story that joins changes a later day only if it out-ranks
   one of that day's five.
6. **No repeats within a fortnight, for a pool that holds still.** Days are grouped in fortnights.
   A fortnight is drawn in order, each day skipping what the earlier days drew, and odd and even
   fortnights draw from two fixed halves of the pool. A day depends on at most the 13 days before
   it. The limit: each day is drawn from that day's pool, so a story that joins or leaves in the
   middle of a fortnight can change what an earlier day is taken to have drawn, and a card can
   then come back early. Rule 5 keeps joins rare and a week late; it does not make this
   impossible.
7. **A headline that prints a year is never a card** (it would answer the question).
8. **The label is the rule that was used.** Monday and Tuesday aim for landmarks, the weekend for
   five moments within 18 months of one of them. If a day's own rule cannot find five, the
   midweek rule is used, and the page then says "Across the eras", not the weekday's label.
9. **The answer is not in the page.** See the next section.
10. **On the device only.** The board for the day and the record (played, solved, streak, best)
    live in one localStorage key, `longlive.daily.v1`. Nothing is sent anywhere. The privacy
    policy's "What stays on your device" section lists it.
11. **Offline after load.** The game needs no network once the page is open.
12. **Days only go forward.** A device never opens a day earlier than the one it holds, and the
    record's last day never moves back, so a flight west over the date line cannot replay a day
    or break a streak.
13. **Fan-made, and never in her voice.** The page, the invite card, the share text and the share
    picture all say fan-made. No copy speaks as her.

## Where the answer is kept

The first build sent the five cards in answer order, with their dates, for four days: anyone who
opened "view source" could read today's answer and tomorrow's. Review round 1 caught it. Now:

- **The page is sent only the days that are "today" somewhere on Earth at that moment**
  (`daysLiveAt`): today by UTC, yesterday until 12:00 UTC, tomorrow from 10:00 UTC. That is two
  days, or three between 10:00 and 12:00. A day is never sent before it has begun somewhere, and
  never a day before the launch (so only one puzzle is ever #1). Each is one block of scrambled
  text (`seal`, keyed by the day). The served HTML holds no headline, no date, no era and no
  story address.
- **The browser opens its own day** and holds the five headlines in their shuffled order, with no
  dates. It does not hold the order. It holds one number for each card (`placeCheck`: a hash of
  the card and its true place). A try is marked by hashing each card with the place the player
  put it in and comparing.
- **The dates, eras and links are sealed with the true order as the key.** They open when the
  player has found the order. After a fourth wrong try the game works the order out by testing
  every place for every card, and opens them the same way.
- **What this does and does not stop.** The answer cannot be read in the page source, in the
  network tab or in localStorage. It is not a secret from someone who runs the page's code against
  all 120 orders: any game that marks a try with no server can be worked out that way. Closing
  that would mean a server call on every try, which the brief rules out (offline after load, no
  new backend).

Tests: `daily-game-seal.test.ts` (the checks mark all 120 orders exactly as the open answer
would), `daily-game-sent.test.ts` (the props the page passes to the client, on the real vault),
and `e2e/daily-game.spec.ts`, which fetches the HTML a real server sends, plays the day to the
end in a browser, and looks for every headline, date and link of the reveal in that HTML.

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
| Midnight with the tab open | The board on screen is never changed. A notice appears above it: "A new puzzle is out. Play today's five" (or "Leave this one and play today's five" when the board is half played). The new board starts when the player asks, with no network if the page was sent that day, else the notice is a link that reloads. |
| The device's day went back (a flight west) | The later day's board stays. |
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
      sourced stories, in true date order, at least 45 days apart, no two of which the dates
      cannot order, with no repeat inside a fortnight, and no headline that prints a year or
      quotes anything but a title (`daily-game-pool.test.ts`).
- [x] A season-dated story ("Late 2014", "Fall 2025") is never a card.
- [x] A story published on the day, or added without a publish day, does not change the puzzle.
- [x] The HTML a real server sends holds no headline, date, era or story link of any day in it
      (`e2e/daily-game.spec.ts`), and neither does localStorage while the day is in play.
- [x] The share text holds only the fixed words, the squares and the link.
- [x] Every reveal card links to `/story/<slug>`, and that page exists.
- [x] The streak, the record and a half-played board survive a reload; a corrupt or tampered
      localStorage value is read as empty and can never put a foreign link on the page
      (`daily-game-state.test.ts`).
- [x] A board on screen is never swapped at midnight; the record's last day never moves back.
- [x] Every date-dependent test injects its clock. None reads the wall clock, so the suite passes
      with the system clock moved any distance ahead.
- [x] `/daily` stays under the 150 KB per-page client JS budget (`check:budget:bundle`).

## Files

| File | What |
|---|---|
| `apps/web/lib/longlive/daily-game.ts` (+ test) | The rules: day arithmetic, the week's ramp, the picker, marking a try. Dependency-free; the client imports it. |
| `apps/web/lib/longlive/daily-game-share.ts` | The result's name and the share text. |
| `apps/web/lib/longlive/daily-game-seal.ts` (+ test) | Place checks and `seal`/`unseal`: how the answer is kept out of the page. |
| `apps/web/lib/longlive/daily-game-state.ts` (+ test) · `daily-game-parse.ts` (+ test) · `daily-game.fixture.ts` | What the device holds: board, tries, record, streak; `toPuzzle` (hides the answer), `revealOf` (opens it). Pure functions and a never-throwing parser. |
| `apps/web/lib/longlive/daily-game-pool.ts` (+ `daily-game-pool.test.ts`, `daily-game-sent.test.ts`) · `daily-game-quotes.ts` · `daily-game-baseline.ts` | Server only: which vault stories may be a card, a day's puzzle, the sealed days the page is sent, the headline quote rule, and the frozen list of stories that were in the vault at the launch. |
| `apps/web/components/daily/DailyGame.tsx` (+ `DailyGame.test.tsx`, `DailyGame.days.test.tsx`, `daily-test-kit.tsx`) · `DailyCard.tsx` · `DailyResult.tsx` · `marks.tsx` | The board, one card of it, and the result (client). |
| `apps/web/components/daily/DailyGamePage.tsx` · `DailyGameInvite.tsx` | The server-rendered page around the board, and the card other pages link from. |
| `apps/web/app/daily/page.tsx` (+ test) · `opengraph-image.tsx` | The route and its share picture. |
| `e2e/daily-game.spec.ts` | The served HTML holds no answer (runs with the other smoke tests, and against a local build). |
| `components/findable/{StoryPage,EraPage,BlankSpacesPage,HomeFooter}.tsx` | One invite each. |
| `lib/longlive/findable.ts` · `app/sitemap.ts` | `/daily` in the one list of pages. |
| `packages/ui/src/reader/legal/lib/legal-privacy-a.ts` | The localStorage entry, disclosed. |

## Later, if it earns it

- The same board in the app (the rules and state files have no web dependency).
- A second game from the clue pairs or "which came first" on the same daily frame.
- A social format that posts the day's empty grid with the link (through the existing planner,
  judge and peer review, behind its own switch).
