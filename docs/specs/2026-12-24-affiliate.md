# Story shop slots: "Get the record" and "Shop the look" on story pages

**State: built, off.** Switch `STORY_SHOP_ENABLED`, an environment variable of the web app that is on only when exactly `true`. Legal review required before go-live.

## Why

Search sends readers to `/story/<slug>`. Those pages carried no shop link of any kind: the findable-pages spec left shop links in the reader, because the reader's component needs the reader around it. This adds the same links to the story page as plain HTML.

## What a reader sees (when on)

A small card after the story's text and sources, before the button into the time machine.

- **Get the record.** On a confirmed story tagged Music whose headline names one album of hers: that album as Taylor Swift's official store sells it today. One row per format, vinyl first, then CD, then cassette, each under the store's own name for it, with the album's name put first when the store's name leaves it out ("folklore — the “in the trees” Edition Deluxe Vinyl"); the standard pressing of each (the cheapest in stock, an explicit edit before a clean one). A price is printed only while its machine check is under 7 days old, the same week the catalogue's structured data uses.
- **Shop the look.** On a story that carries products: the pieces still on sale, each with its brand, name and shop, and its price under the same 7-day rule. A piece that is not the exact one she wore says so in a line of its own, with the note the vault holds.

Each card says who earns, before the first link, in the card's own text size (`text-sm`, the size of its intro line):

- no paid link in the card: "Long Live is a fan site and earns nothing from these links."
- a paid link: the site's disclosure line (`SHOP_DISCLOSURE`), and `AMAZON_DISCLOSURE` when the link is Amazon's.

The links are plain HTML. Nothing loads from a shop: no product photo, no script, no frame. The card works with JavaScript off.

## Which stories

`albumEraOf(story)` in `apps/web/lib/longlive/story-shop-album.ts` decides the album. A wrong record beside a story is worse than no card, so the rule is narrow on purpose and reads the headline and summary only, never the body and never the era alone. A story gets a record only when all of these hold:

1. Headline and summary together name exactly one album. A second album anywhere in them, even in passing, means no record.
2. The headline names that album as a record. "The Red era", "a Midnights-era song", "the 1989 World Tour", "her first since 1989" and "passes Showgirl" do not count.
3. Neither names a film, a soundtrack or another act's project, nor one edition of the album (the shelf may hold a different pressing). A body that mentions an encore counts as naming the expanded edition.
4. If either mentions "(Taylor's Version)", the headline must name that re-recorded album; the story then gets it whichever era it is filed in. A re-recorded song alone gets nothing.
5. Otherwise the album must be the story's own era's, and the story dated on or before the era's last day.

No card of either kind on a rumour or a report below the confirmed tier; a story with no confidence label is a confirmed fact, as the content model defines it. No record on a story that is not tagged Music. The debut and reputation have no shelf: one album is her own name and the other is also a plain word, so a headline cannot tell them apart, and the store lists no record of either today.

On the vault of 2026-12-24: 23 stories get "Get the record" (each read by hand against the record it shows), 67 get "Shop the look", 90 of 842 in all. The store sells four early albums only as the re-recording, so a story about the 2008 album shows "Fearless (Taylor's Version)" by name.

## Links

Every link goes through the one seam, `shop.ts`. With no id set, every link is the stored address.

- The official store link is always the stored address (decision 2026-08-30, D1-a).
- A record row can carry "Also at amazon.com" when the catalogue holds a verified second listing (`altListing`). The catalogue holds none today.
- A look row resolves through the seam exactly as it does in the reader.
- A row whose link is an Amazon affiliate link prints no stored price. Any other row prints its price only while the check behind it is under 7 days old.
- A wrapped link carries the story as its tracking id (`<era>.<moment id>`), which `scripts/merch-engine/revenue-report.mjs` already sorts by.

## Acceptance criteria

1. With `STORY_SHOP_ENABLED` unset, every story page is what it was. The merch catalogue is not loaded.
2. With it on and no ids, the cards appear on the stories above, every link is the stored address, and each card says Long Live earns nothing.
3. With an id set, the disclosure lines come before the first link, and no stored price sits beside an Amazon affiliate link.
4. Nothing is offered on a rumour. A record is never offered on a story whose headline does not name the album, on one that names a second album, or from another era's shelf. No catalogue record belongs to two eras.
5. The card has no image, script or frame, passes axe at 390 and 1280, and causes no sideways scroll (checked in a browser on 2026-12-24 by the author; re-check before go-live).

## Files

New: `apps/web/lib/longlive/story-shop.ts` (+ test), `apps/web/lib/longlive/story-shop-album.ts` (the album rule; test `story-shop-albums.test.ts`), `apps/web/lib/longlive/story-shop.fixture.ts` (a frozen shelf, so no test depends on the store's stock today), `apps/web/components/findable/StoryShop.tsx`, `apps/web/app/story/[slug]/shop.test.tsx`.

Changed: `apps/web/app/story/[slug]/page.tsx` (reads the switch, loads the catalogue only when on), `apps/web/components/findable/StoryPage.tsx` (one optional prop, one line).

## Turning it on

A product call for the owner, in this order:

1. Legal review of the cards as built. This comes before the variable is set, whether or not any id is set.
2. Then set `STORY_SHOP_ENABLED=true` on the web project in Vercel and redeploy.

Turning it off is the variable removed and a redeploy.

## Not in this change

- Any id, account or sign-up. Any wrapped link.
- Second listings for the records (`author-catalogs.mjs --verified-amazon-twins`).
- The reader's own shop components: where they print the disclosure line, and the stored price beside an Amazon link. To be brought in line with these cards before an id is set.
- Counting clicks on the cards. The site counts pageviews only.
- A record shelf on era pages and on On This Day.
