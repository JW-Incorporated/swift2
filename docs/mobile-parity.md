# Web to native parity inventory

What the web app (`apps/web`) exposes, and whether the Expo app (`apps/mobile`)
has a native equivalent. Since One UI PR3 (2026-10-04) the shared-UI DOM host (`apps/mobile/dom/AppReader.tsx`)
handles every surface; the
legacy native screens and `resolve`/`openNativeScreen` routing were deleted.
Deep-link kinds still come from `destinationFor` in `packages/shared/src/notification-deep-links.ts`. That
function ignores the URL path and keys only on query params, so a web route
is "native" only if it is the home screen or a deep-link kind below.

`scripts/mobile/parity-inventory.test.ts` keeps this file complete: every
`apps/web/app/**/page.tsx` route and every `ShellDestination` kind must have a
row here, and every Native status must start with one of `native screen`,
`web-only` or `N/A`. Adding a page or a deep-link kind without a row fails
that test. Query-string rows are maintained by hand (the test does not parse
`apps/web` for them), so add one when a new `?param=` surface ships.

Native status values:

- `native screen`: a native component handles it (file named in the cell).
- `web-only`: no native screen; the shell shows a WebView (legal pages only,
  `isLegalPageUrl`) or degrades to the native home (era stream tab).
- `N/A`: not meant for the app.

| Surface | Kind | Native status | Notes |
|---|---|---|---|
| `/` | route | native screen (`apps/mobile/dom/AppReader.tsx`) | Home. Any non-legal URL that resolves to `web` degrades to the era tab (`openWebUrl` in App.tsx). |
| `/privacy` | route | web-only | Shown by the DOM host's legal overlay (`apps/mobile/dom/slots/legal.ts`, `legal-links.ts`); the native LegalPageScreen WebView was deleted in One UI PR3. |
| `/terms` | route | web-only | Same as `/privacy`. |
| `/support` | route | web-only | Same as `/privacy`. |
| `/blank-spaces` | route | web-only | Crawlable page for the Blank Spaces timeline (who she dated, when, how long, which songs), for search and sharing. The app has the same timeline in its reader (`?lens=love-story`); nothing in the app links here. The path is not matched by `destinationFor`, so it is handled like `/era/[eraId]`. |
| `/sky` | route | web-only | The Sky: every story as a star in one galaxy (`docs/specs/2026-12-23-the-sky.md`), for sharing and search. Each star links to its `/story/[slug]` page. Nothing in the app links here: the ways in are the website's home footer and the web-only era, story and Blank Spaces pages. The path is not matched by `destinationFor`, so it is handled like `/era/[eraId]`. |
| `/daily` | route | web-only | The daily game Long Story Short (five vault moments to put in order). Web only for now; the app does not link to it. The path is not matched by `destinationFor`, so it is handled like `/era/[eraId]`. |
| `/songs` | route | web-only | Every song in the track guide, by album, for search. The app has the same guide in its reader; nothing in the app links here. |
| `/song/[slug]` | route | web-only | One crawlable page per song, built from the track guide (`docs/specs/2026-12-24-growth.md`). The app shows the same text in its reader track guide; nothing in the app links here. |
| `/desk` | route | web-only | Meet-the-desk page (persona authors, #462). Static, like `/support`; bylines in the reader link to it. |
| `/era/[eraId]` | route | web-only | Crawlable landing page per era, for search and sharing (#7225). The app has the same content in its era reader; nothing in the app links here. The path is not matched by `destinationFor`, so it degrades to the era tab. |
| `/on-this-day` | route | web-only | Crawlable hub for the On This Day date pages: today, the calendar of all 366 dates, and the birthday picker (`docs/specs/2026-12-23-on-this-day.md`). For search and sharing; there is no app screen for it. The path is not matched by `destinationFor`, so it is handled like `/era/[eraId]`. |
| `/on-this-day/[day]` | route | web-only | Crawlable page per calendar date: the vault's dated stories, tour nights and releases on that day in every year, plus the birthday panel, which keeps the date in the browser only. The stories it lists are in the app's reader; the date view itself has no app screen. Handled like `/on-this-day`. |
| `/story/[slug]` | route | web-only | Crawlable page per curated moment, for search and sharing (#6306). The app has the same moment in its reader (`?item=<slug>`). The app's share button writes this address (`buildShareUrl`), because it is the one a recipient can open; nothing in the app opens one. The path is not matched by `destinationFor`, so it is handled like `/era/[eraId]`. Before universal links ship, map it to `/?item=<slug>` in the resolver (spec `docs/specs/2026-12-12-findable-pages.md` §8). |
| `/settings/notifications` | route | web-only | Path is not matched by `destinationFor`, so it degrades to the era tab. The native settings screen is reached via `?screen=settings` (see `settings` below), not this path. |
| `/internal/notifications` | route | N/A | Server-rendered internal metrics dashboard gated by `?secret=`; not linked from the public app. |
| `?item=<id>` | query | native screen (`apps/mobile/dom/AppReader.tsx`) | `destinationFor` returns kind `moment` for any non-empty id. Web also resolves non-moment ids as video slugs; native handling of a video slug is unverified. |
| `?song=<trackKey>` | query | web-only | Falls through to `web` then era tab. Native song screen needs `?screen=song&key=<trackKey>` instead. |
| `?guide=<eraId>` | query | web-only | Falls through to `web` then era tab. Native track guide needs `?screen=track-guide&era=<eraId>` instead. |
| `?theories=<eraId>` | query | web-only | No native theory guide found in `apps/mobile`; unverified beyond that search. |
| `?lens=love-story` | query | web-only | `destinationFor` does not read `lens`. Native ThreadsScreen holds the lens in local state and is reached via `?mode=threads`. |
| `?lens=fashion` | query | web-only | Same as `?lens=love-story`. |
| `?lens=taylors-version` | query | web-only | Same as `?lens=love-story`. |
| `?lens=easter-eggs` | query | web-only | Same as `?lens=love-story`. |
| `?lens=hidden-clues` | query | web-only | Same as `?lens=love-story`. |
| `?lens=the-proposal` | query | web-only | Same as `?lens=love-story`. |
| `?mode=threads` | query | native screen (`apps/mobile/dom/AppReader.tsx`) | `destinationFor` returns kind `threads`. |
| `?mode=community` | query | native screen (`apps/mobile/dom/AppReader.tsx`) | `destinationFor` returns kind `community`. |
| `?mode=merch` | query | native screen (`apps/mobile/dom/AppReader.tsx`) | `destinationFor` returns kind `merch`. |
| `?mode=clownbot` | query | web-only | `destinationFor` does not read this value, so the link degrades to the era tab. The native Clownbot screen is reached via `?screen=clownbot`. |
| `?mode=mood` | query | web-only | Not read by `destinationFor`. A native mood mode exists inside `apps/mobile/dom/AppReader.tsx` but has no deep link. |
| `?era=<eraId>` | query | web-only | Not read by `destinationFor` outside `?screen=track-guide`; degrades to the era tab. |
| `?current=inbox` | query | native screen (`apps/mobile/dom/AppReader.tsx`) | `destinationFor` returns kind `inbox`. |
| `?current=<other>` | query | web-only | Notification values such as `theories`, `merch`, `countdowns` or an event id. No reader found in `apps/web`, so what the site does with them is unverified. |
| `kind: 'web'` | deep-link kind | web-only | Handed to the WebView only for the three legal pages; anything else degrades to the era tab. |
| `kind: 'settings'` | deep-link kind | native screen (`apps/mobile/dom/AppReader.tsx`) | Reached via `?screen=settings`. |
| `kind: 'inbox'` | deep-link kind | native screen (`apps/mobile/dom/AppReader.tsx`) | Reached via `?current=inbox`. |
| `kind: 'era-stream'` | deep-link kind | native screen (`apps/mobile/dom/AppReader.tsx`) | Reached via `?screen=era-stream`. |
| `kind: 'threads'` | deep-link kind | native screen (`apps/mobile/dom/AppReader.tsx`) | Reached via `?mode=threads`. |
| `kind: 'community'` | deep-link kind | native screen (`apps/mobile/dom/AppReader.tsx`) | Reached via `?mode=community`. |
| `kind: 'merch'` | deep-link kind | native screen (`apps/mobile/dom/AppReader.tsx`) | Reached via `?mode=merch`. |
| `kind: 'track-guide'` | deep-link kind | native screen (`apps/mobile/dom/AppReader.tsx`) | Reached via `?screen=track-guide&era=<eraId>`. |
| `kind: 'song'` | deep-link kind | native screen (`apps/mobile/dom/AppReader.tsx`) | Reached via `?screen=song&key=<trackKey>`. |
| `kind: 'clownbot'` | deep-link kind | native screen (`apps/mobile/dom/AppReader.tsx`) | Reached via `?screen=clownbot`. |
| `kind: 'moment'` | deep-link kind | native screen (`apps/mobile/dom/AppReader.tsx`) | Reached via `?item=<id>`. |
