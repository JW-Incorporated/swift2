# On This Day: every date of the year gets a page, and yours is your birthday

Status: built with this spec on `fable/create-wild`. Decision record: `docs/decisions.md` 2026-12-23.
Owner instruction (2026-12-23): "allow fable to be creative. do cool stuff". This is the wildcard growth bet.

## 1. The bet in one paragraph

The vault is filed by era. This files it a second way, by calendar date. `/on-this-day/december-13` lists everything in the vault that happened on a December 13, in any year: sourced moments, tour nights and releases. There is one page for each of the 366 dates, plus a hub at `/on-this-day` that opens on today's date. A fan types in a birthday and gets their own page, "your Taylor day", with two extra facts worked out on their device: which era they were born in, and what era Taylor was in at the age they are now. Nothing new is sourced. Every line comes from data the vault already holds.

## 2. Why this, from the recorded numbers

All figures are from `social/metrics/**` and `docs/strategy/growth-strategy.md` (week ending 2026-12-20).

- **Social has no audience to seed a share from.** Instagram 4 followers, X 1, Facebook 11, flat for twelve weeks. 93 posts earned 8 likes. Still posts reach 0 or 1 accounts.
- **Search is the one channel that grew.** Visitors went 25 to 99 in a week, and Google and Facebook links brought it. Five of the ten most-visited pages were `/story/` pages. Search Console shows 1,820 impressions and 3 clicks in three months, with story pages ranking 5 to 8.
- **The strategy's own first bet is findable pages**, and its quarter target is 100 weekly visitors and 50 search pageviews a week.
- **Nothing brings a visitor back.** No return-visit number is recorded, and the site has no reason to look different tomorrow unless news breaks.

So the bet has to work with no followers, add addresses a search engine can rank, and give a reason to return. A date page does all three: it is a new address for a query people type every day of the year ("Taylor Swift on this day", "what happened December 13 Taylor Swift"), it changes daily, and each one links to the story pages that already rank but do not get clicked.

## 3. Alternatives considered

| Idea | Why it lost |
|---|---|
| 2026 Wrapped cards | One page, relevant for about ten days, and it needs an audience to share to. We have 16 followers in total. It also is not really "Wrapped": we hold no per-fan data, so it would be her year, which the Showgirl era page already tells. |
| "Which era are you" quiz | The answer-to-era mapping would be invented, not a vault fact. Quiz-first was deferred on 2026-07-15, and it sits next to the daily game another agent owns. This spec gets a personal era result from a fact instead: the era Taylor was in at your age. |
| Embeddable widget for fan sites | Needs other sites to adopt it, and we have no channel to reach them. It also means loosening the frame-ancestors header, a security change for an unproven return. Worth revisiting once date pages exist, since "today in Taylor history" is the natural thing to embed. |
| A "today in history" card inside the reader | The reader is pixel-compared against the app on every PR. A new card there is a redesign of a shared surface. The hub page plus links gets the same content in front of people without touching it. |

## 4. What a visitor sees

**`/on-this-day`** (the hub)
- Today's date, with the moments from that date and a link to its page. The server uses the UTC date. If the visitor's own date differs, a line offers their date too. When today holds nothing, it names the closest dates that do.
- "Find your Taylor day": pick a month and a day, and optionally a birth year. It opens that date's page and remembers the birthday in this browser only.
- The whole year: twelve months of day links, so every date page is one click from the hub and a crawler can reach all 366.

**`/on-this-day/<month>-<day>`** (a date page, for example `/on-this-day/december-13`)
- A heading, "December 13 in Taylor Swift history", and one line counting what the page holds.
- Moments grouped by year, oldest first. Each shows its era, its headline as a link to `/story/<slug>`, and its summary. A sub-confirmed moment carries the same "Unconfirmed" chip it has everywhere else.
- Tour nights on that date (city and venue, from the tour ledger) and releases on that date.
- The page wears the theme of the era with the most moments on that date.
- "Your Taylor day" panel. If this is the saved birthday: the born-in fact, the at-your-age fact, a link to the year they were born when the vault has a moment from that exact day, a share button and a "forget my birthday" button. Otherwise: "Is this your birthday?" and a link to the hub.
- The day before and the day after.
- A date with nothing in the vault says so and points to the nearest dates that have something. The birthday panel still works there.

**The two personal facts** (worked out in the browser from the era windows and her birth date, both already in the vault)
- Born: "You were born in her Fearless era", or "Taylor was 7 when you were born", or "You were 12 when Taylor was born".
- At your age: "At your age, Taylor was in her Red era (March 2013)", or "her debut album was still 2 years away", or "Taylor has not been your age yet".

**Sharing.** The share button sends the date page's own link with one line of text. The link carries the month and day only, never the birth year. Each date page has its own preview card.

## 5. Rules

- Confirmed vault data only. Moments come from `supabase/seed/content/**`, tour nights from `supabase/seed/tours/tours.mjs`, releases from `supabase/seed/releases/releases.mjs`. A moment known only to the month is never placed on a date. How the ledger dates are checked is §11.
- No lyrics, no pictures of Taylor, labelled fan-made, never in her voice. A date page prints a moment's summary only when the summary quotes nothing (`QUOTED`): a quoted line may be a lyric, and these pages put no lyric on a new address. Such a moment keeps its headline and its link. A headline that quotes a line is never used in a search description or in the page's structured data (JSON-LD).
- The birthday never leaves the browser. It is stored in `localStorage`, and the page says so. The birth-year fields have no `name`, so a form that falls back to a plain submit has no year to send.
- No model call and no database read. Pages render from baked data, like the era pages.
- The reader at `/` is not changed. It gains one footer link.

## 6. Indexing

- A date page is indexable, and listed in the sitemap, when it holds at least two vault stories (`MIN_INDEXABLE_STORIES`). Tour nights and releases are printed but do not count toward the bar: a page of ledger rows with nothing to read is thin. Thinner pages render `noindex, follow`. (Review of 2026-12-23 raised this from "three entries with at least one story".)
- The hub is indexable. Titles are unique: "<Month> <day> in Taylor Swift history — Long Live".
- Story pages link to their date page, which gives each date page inbound links from the stories it lists.

## 7. Acceptance criteria

1. All 366 date pages return 200, including `february-29`. Any other name under `/on-this-day/` is a real 404.
2. A date page lists exactly the vault moments with that month and day and day-level precision, grouped by year, each linking to a story page that exists.
3. Tour nights and releases on the page match the seed files for that date.
4. The sitemap lists the hub and every indexable date page, and no thin one.
5. The hub shows today's date and all 366 day links.
6. With a birthday saved, the matching date page shows the personal panel. The born and at-your-age facts are correct for a fan born before Taylor, between 1989 and the debut, and in each era. Tests inject the clock.
7. "Forget my birthday" removes it.
8. Pages read correctly with JavaScript off (the panel becomes a link to the hub).
9. Works at 390 px and 1280 px with an empty console.
10. Typecheck, lint, the web tests and the bundle budget pass.

## 8. Files

| File | What |
|---|---|
| `apps/web/lib/longlive/on-this-day-paths.ts` | Date slugs and the 366-day calendar. No dependencies, safe for client code |
| `apps/web/lib/longlive/on-this-day.ts` | Page models, metadata, structured data, indexing floor |
| `apps/web/lib/longlive/your-day.ts` | The born-in and at-your-age facts. Pure, clock injected |
| `apps/web/lib/longlive/on-this-day-ledger.generated.ts` | Tour nights and releases by date, written at build time by `scripts/sync-longlive-on-this-day.mjs` |
| `scripts/lib/on-this-day-guard.mjs` | The build check of §11: ledger dates against the vault's own stories |
| `docs/mobile-parity.md` | The two routes, as web-only (`scripts/mobile/parity-inventory.test.ts` requires a row for every page) |
| `supabase/seed/releases/_day-check.mjs` | The day of each release, the source that states it, and the two days no source settles (§11) |
| `supabase/seed/releases/_on-this-day-exceptions.mjs` | Stories the build check leaves alone, each with its reason (§11). Empty today |
| `supabase/seed/content/_example.mjs`, `supabase/seed/releases/_example.mjs` | One rule each in the header: the build check, and where an exception goes |
| `supabase/seed/releases/releases.mjs`, `supabase/seed/tracks/midnights.mjs`, `scripts/lib/surface-media-legacy.mjs` | The 3am Edition corrected to October 21, 2022 in the release row and its seven tracks; the row gains media, so its text-only pin is removed |
| `apps/web/app/on-this-day/page.tsx`, `apps/web/app/on-this-day/[day]/page.tsx` | The two routes |
| `apps/web/components/findable/OnThisDayHub.tsx`, `OnThisDayPage.tsx`, `YourDayPanel.tsx`, `BirthdayPicker.tsx` | The pages and the two client islands |
| `apps/web/app/api/og/route.tsx` | `?day=` preview card |
| `apps/web/app/sitemap.ts`, `lib/longlive/findable.ts`, `components/findable/HomeFooter.tsx`, `StoryPage.tsx` | Entry points: the sitemap, one footer link on `/`, and the date plus the last line of every day-dated story page |
| `scripts/lib/generated-content.mjs`, `scripts/check-automerge-allowlist.mjs`, `.github/content-automerge-allowlist.txt`, both `package.json` files | The new generated module is registered where the others are |

## 9. How we will know

- Search Console: impressions and clicks on `/on-this-day/` URLs, four weeks after the sitemap is picked up.
- Vercel Analytics: pageviews on `/on-this-day/*`, and how many of those visitors go on to a `/story/` page.
- A win is date pages bringing 10 or more search pageviews a week by 2027-01-31, a fifth of the strategy's search target.

## 10. Not in this change

- Napster Live and Lover (Live from Paris) on a date page: see §11.

- The `on-this-day` reel format and the `on_this_day` push notification still link to the reader. Pointing them at the date page is a one-line follow-up for the owners of those lanes.
- An embeddable "today" widget.
- An email or push reminder on the fan's birthday.

## 11. Where the ledger dates come from, and how they are checked

A date page states a day as fact, so a wrong day in the seed becomes a wrong page. Review of 2026-12-23 found one: the seed dated Midnights (3am Edition) October 22, 2022, while it came out at 3 a.m. Eastern on October 21 and the vault's own story about it says so.

- **Releases.** Every release day was re-checked on 2026-12-23 against press, the label or the store that sold it, not Wikipedia alone. The result is `supabase/seed/releases/_day-check.mjs`: per release, the day, the source that states it and what that page says. A date page prints a release only from there and cites that source. A release with no entry is not printed, and the build stops when an entry and the seed's `releaseDate` disagree, so a date cannot change without being checked again. (It is a file beside the seed, not new fields on the rows, because the media rule pins the text-only release rows by hash: an edited row must gain media. The one row that had to change, the 3am Edition, gained the official video of its opening track.)
- **Days no source settles.** An entry marked `unconfirmed` (the reason, in words) keeps a release off the date pages. Two carry it: Napster Live (only the Wikipedia discography gives a day; the listing it cites does not) and Lover (Live from Paris) (Billboard reports the vinyl going on sale February 13, 2023; Wikipedia dates the release February 14).
- **Tour nights.** The per-city ledger was copied from each tour's Wikipedia "Tour dates" table, so a night cites that table. The tours' press sources are about staging and gross, not single nights, and are not cited for a night. On 2026-12-23 all 594 nights matched the current tables by date, city and venue, and a random sample of 22 was checked against press, the promoter or trade itineraries.
- **The build check** (`scripts/lib/on-this-day-guard.mjs`, run by the ledger script in `prebuild`). The build stops when the ledger and a vault story date one event two ways. It is exact about what that means: a story filed as a release whose title names the release, within three days of the ledger date but not on it; or a story filed as a tour story whose title names a city or venue the tour played within two days, when the tour has no night there on the story's day. A story inside the window that is truly another event is listed, with the reason, in `supabase/seed/releases/_on-this-day-exceptions.mjs`: a seed file, so clearing a story is a content change and not a code change. (It sits beside `_day-check.mjs` and not in `supabase/seed/content/`, because three loaders of that folder skip only `_example.mjs` by name: the content sync, the clown knowledge sync and the merch matcher input.)
- **What the check cannot see.** A story that does not name the release or city in its title, a story filed under another category, and a day that both the seed and its source get wrong. Those stay with the source check above; a new release or tour needs the same check when it is added.

