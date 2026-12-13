# Findable pages: a real address for every era and every story

Status: slice 1 (era pages) built with this spec. Slice 2 (story pages) follows on its own branch.
Issues: #7225 (era pages), #6306 (story pages). Decision record: `docs/decisions.md` 2026-12-12.

## 1. The problem, as measured

- The whole site is one address. Every era, thread and moment renders inside the client-side reader at `/`, reached by `?era=`, `?item=` and similar query links. Next serves the same shell HTML for all of them, with `/` as the canonical.
- `sitemap.xml` listed 3 URLs (`/`, `/desk`, `/support`). Checked against production on 2026-12-12.
- So a search engine can index one page, and a social post can only link to the homepage. The site gets about 26 visitors a week.
- The vault holds 833 sourced moments across 12 eras (counted from the seed on 2026-12-12). None of them has an address.

## 2. What ships, in order

| Slice | What | Branch |
|---|---|---|
| 1 | `/era/<id>` for all 12 eras, sitemap entries, crawlable links from `/`, the checks in §10 | `feature/findable-era-pages` |
| 2 | `/story/<slug>` for every curated moment, the slug backfill, the story ledger, era pages listing every story | its own branch |
| 3 | Shareable links for live news items (§4.2). Specified here, not scheduled | later |

The reader at `/` does not change. The landing page stays as it is (`docs/decisions.md` 2026-08-25).

## 3. URL scheme

| Thing | URL | Example |
|---|---|---|
| Era | `/era/<eraId>` | `/era/speak-now` |
| Story (curated moment) | `/story/<slug>` | `/story/1989-secret-sessions` |

One singular noun per kind, lower-case, kebab-case, no trailing slash, always on `https://www.longlivets.com` (the apex host redirects there).

**Why `/era/`, not `/eras/`.** #7225 asked for `/era/<id>`; #6306 floated `/eras/<era>`. `apps/web/public/eras/` already holds the era artwork (`/eras/red.png`), so `/eras/red` would sit one character from a static file in the same folder. `/era/` has no such neighbour. `<eraId>` is the existing `EraId` (`debut` … `tloas`), the same value `?era=` takes.

**Why `/story/`, and why flat.** "Story" is the word the owner and the issues use; "moment" is internal. The era is not in the path because an item's era is decided by its real-world date (`docs/decisions.md` 2026-08-25) and a corrected date can move it; the URL must not move with it.

**Why the slug, not the id.** The item `id` that `?item=` uses today is derived from the headline: `vault-<eraId>-<slugify(title)>`, with `-2`, `-3` on a collision (`scripts/lib/moment-ids.mjs`). Edit the headline and the id changes; add a same-titled item earlier in the file and the suffixes shift. The seed's `slug` field is authored once and is not derived from the title. So the story URL key is the seed `slug`.

- **Stable when a headline is edited:** the slug is a separate authored field. Slice 2 adds a check that fails when a published slug disappears (the story ledger, §4.3).
- **Collision-free:** slugs are globally unique today (425 slugs, 0 duplicates, 0 clashes with another item's id). Slice 2 makes `validate:content` require a kebab-case, globally unique slug on every moment.
- **Backfill:** 408 of 833 moments have no slug (181 of the 185 current-era moments do; the gap is older content). Slice 2 writes one into each seed row, once: the current id without its `vault-` prefix. After that the slug never follows the title again.
- **Old ids keep working.** `/story/<legacy id>` answers with a 308 to `/story/<slug>`. `?item=<id or slug>` is unchanged (§6.6).

## 4. Which content gets a page

### 4.1 Curated moments: every one

All 833 curated moments get a `/story/<slug>` page. They are permanent, sourced (0 of 833 lack a source) and edited.

Indexing has a floor so thin pages are not offered to search engines. A story page is listed in the sitemap and indexable when it has at least one source and at least 250 characters of summary plus body. Below the floor the page still exists and still works (links to it never break) but renders `noindex, follow` and stays out of the sitemap. 37 moments have under 200 characters of body today; slice 2 reports the exact count below the floor in its test output so the content desk can lift them.

### 4.2 Live news items: no indexable page

A live item (`current_item`, served at `/vault/live/<eraId>`) is temporary by design. It leaves the feed when it expires (90 days at most), is merged into another item, is promoted into the vault, or is retracted. Its uuid cannot be a permanent address, and a page that later 404s is exactly what this project must not create.

So:

- Live items get **no `/story/` page, no sitemap entry and no canonical URL of their own.** `?item=<uuid>` keeps opening the item in the reader while it is live, as today.
- **A live story becomes findable when it is promoted into the vault.** The vault moment gets its `/story/<slug>` page like any other. This keeps the Vault free of the news feed's volatility (`docs/architecture.md`, two-worlds section).
- **Slice 3, if wanted:** `/news/<uuid>`, `noindex`, never in the sitemap, for sharing a live item. Every state gets a deliberate answer, so nothing silently 404s:

| State of the row | Response |
|---|---|
| Live | 200, the item, `noindex` |
| Promoted (`promoted_to` set) | 308 to `/story/<slug of that moment>` |
| Merged (`merged_into` set) | 308 to `/news/<surviving uuid>`, resolved again from there |
| Expired, retracted, or a well-formed uuid no longer in the table | 410 with a real page: "This story has left the news feed", links to the current era page and to `/` |
| Not a uuid | 404 |

Slice 3 needs a by-id read that returns rows the public feed hides, and a check that the promoter really sets `promoted_to` (not verified for this spec). It is not part of slice 2.

### 4.3 Never a silent 404: the story ledger (slice 2)

A committed ledger file lists every story slug that has ever been published, with the date it first appeared, a hash of what the page shows, and the date that hash last changed.

- A scheduled Action runs the ledger script and opens a normal PR when slugs were added or content changed. No content PR has to touch it.
- `check:story-ledger` (CI) fails only when a slug in the ledger no longer resolves to a story, a redirect or a tombstone. Deleting or renaming a published story therefore forces one of two explicit entries: a redirect (`old-slug` → `new-slug`, served as a 308) or a tombstone (served as a 410 page that says the story was withdrawn).
- The same ledger supplies honest `lastmod` dates (§6.4).

## 5. What each page shows

Pages must be worth indexing on their own: real text, dates, sources, and links onward. They are not doorways to `/`.

### 5.1 Era page (built)

- Era name as the one `<h1>`, its years and position ("Era 4 of 12 · 2012–2014", or "Current era"), tagline and intro, over the era's own artwork and colour theme.
- A button into the full experience at `/?era=<id>`, with the counts that wait there (moments, tracks).
- "The <era> in N moments": up to 12 moments, timeline milestones and `defining` moments first, then `notable`, read oldest to newest. Each has its date (`<time datetime>`), headline and summary. A sub-confirmed moment carries "Unconfirmed" or "Debunked" (rumour tier, `docs/decisions.md` 2026-07-19). In slice 1 each headline links to `/?item=<slug or id>`; slice 2 repoints them to `/story/<slug>` and adds the full list of the era's stories.
- The track guide: every song with its sourced one-line note, and a link to `/?guide=<id>` for the full guide with sources.
- The era before and the era after, and a grid of all twelve eras (the reader's own tile, as links).
- The shared site footer, with the fan-site disclaimer and legal links.
- Not shown: `era.lyric`. The reader's hero shows it; the share cards never draw it. An indexed text page stays on the cautious side of the lyrics rule (`docs/decisions.md` 2026-07-09).

### 5.2 Story page (slice 2)

- Headline as `<h1>`, date, era (linked to `/era/<id>`), byline persona, tags.
- Summary and the full body. The "Reported — not confirmed" / "Rumor — unconfirmed" / "Debunked" banner for a sub-confirmed moment, naming the first source's outlet, and "What's rumored" kept separate from the confirmed text, exactly as `MomentDetail` does.
- Sources as a list of links to the publishers.
- Media: the moment's own photos with credit lines where known (uncredited is allowed, `docs/decisions.md` 2026-10-01), each with alt text; the official video as the existing click-to-play facade. A moment whose only image is the era-art stand-in shows no photo block.
- Related stories (resolved `relatedIds`, thread membership), the previous and next story in the era by date, and the era page.
- A button to open the same moment in the experience: `/?item=<slug>`.

## 6. Search and sharing plumbing

### 6.1 Canonicals

Every findable page has a self-referencing canonical (`/era/<id>`, `/story/<slug>`). Query links (`/?era=`, `/?item=`) keep `/` as their canonical, as today: they serve the reader shell, which is not a duplicate of the page.

### 6.2 Structured data

One JSON-LD block per page, from authored data only, through the single `JsonLd` component (the reviewed sink, listed in `apps/web/lib/no-html-sink.test.ts`), with the request nonce.

- Era page: `CollectionPage` (`about` a `MusicAlbum` by Taylor Swift, `isPartOf` the `WebSite`) and a `BreadcrumbList`.
- Story page: `Article` with `headline`, `datePublished` (the event date is *not* a publication date, so this is the ledger's first-seen date), `dateModified` from the ledger, `image` when the moment has a real photo, `author` as the Long Live `Organization`, `isPartOf` and a `BreadcrumbList` (Long Live › era › story). No `NewsArticle`, no ratings, no claims we cannot back.

The site-wide `WebSite` + `Organization` block in the root layout stays as it is.

### 6.3 Share images

- Era page: the existing 1200×630 card at `/api/og?era=<id>` (already allowed in `robots.txt`, cached a day at the CDN).
- Story page: the moment's own real photo when it has one, else `/api/og?item=<id>`. Same resolver as today's `?item=` unfurl (`share-target.ts`), so words and picture cannot disagree.

### 6.4 Sitemap, with honest `lastmod`

`sitemap.xml` lists `/`, every era page, every indexable story page (slice 2), `/desk`, `/support`, and the legal pages once counsel approves them. No query URLs, no `noindex` pages. About 850 URLs, one file (the limit is 50,000).

`lastmod` is stated only where it is true:

- `/` carries the content build stamp. The experience really does change with each content build.
- Era pages and the static pages carry none in slice 1. The only date available is the build stamp, which is the deploy time; the site deploys many times a day, and a `lastmod` that moves on every deploy teaches a crawler to ignore the field. (Before this change `/desk` and `/support` carried the deploy time; that is removed.)
- From slice 2, a story's `lastmod` is the ledger's last-changed date, and an era page's is the newest of its stories'. A story not yet in the ledger carries none.

### 6.5 Robots

No change to `robots.txt`: `/era/` and `/story/` are crawlable under the existing `Allow: /`; `/api/` (except `/api/og`) and `/vault/` stay disallowed. Findable pages never set `noindex`, apart from story pages under the §4.1 floor. The 404 page stays `noindex`.

### 6.6 Internal links a crawler can follow

- `/` → every era page: one row of plain links in the footer of the era stream ("Showgirl · TTPD · …"), server-rendered. The era grid in the reader is buttons, which a crawler cannot follow.
- Era page → every other era (grid), its neighbours, `/`, and (slice 2) every story in the era.
- Story page → its era, previous and next story, related stories, `/`.

The footer row is website-only. It appears on the era stream, which is what the server renders for `/`, and not on Threads, Mood, Merch and the rest, so the footer the parity gate compares with the app is unchanged.

### 6.7 `?item=` and `?era=` keep opening the same thing

Nothing redirects. `/?era=<id>` opens the reader on that era; `/?item=<id or slug>` opens that moment in the reader; live `?item=<uuid>` behaves as before. Links already shared, push notifications and social posts are untouched. The findable pages link *into* these, and from slice 2 the reader's moment sheet links *out* to the story page.

## 7. Rendering, caching, build time, cost

- **Rendered per request, like every page on the site.** The CSP uses a per-request nonce (`apps/web/proxy.ts`, `docs/decisions.md` 2026-09-02) and the root layout reads it with `headers()`, so no page here can be static HTML. Production confirms it: `/support` is served `private, no-store`.
- **No I/O in the render.** Era and story pages read baked seed data that is already in the server bundle. No database, no network, no model call, per request or per user.
- **Build time: unchanged.** No page is prerendered (`/era/[eraId]` builds as a dynamic route); 12 or 850 pages cost the same build.
- **Unknown ids are 404s at the router.** `dynamicParams = false` with `generateStaticParams` over the known ids, so a bad id never reaches the page and never streams a 200.
- **Measured on a local production build (2026-12-12):** an era page is about 145 KB of HTML, rendered in 15–20 ms, with about 210 KB of JavaScript on the wire. The homepage is 734 KB of HTML and about 2.3 MB of JavaScript.
- **Cost.** Each page view is one function invocation of a few tens of milliseconds. If a crawler fetched all ~850 pages every day, that adds about 25,000 invocations a month to today's roughly 45,000 (1,400–1,670 a day). The plan's allowance is not written down in `docs/deploy.md`; check it in the Vercel usage page before slice 2 ships. Share images are CDN-cached for a day.
- **Considered and not done: static generation.** It needs a CSP without a nonce for these routes, which reverses a settled security decision for a speed gain nobody has measured a need for. If function cost or response time becomes a problem, the option is a route group with its own layout and a script policy that needs no nonce.

## 8. The mobile app

The app is a shell around the shared reader; it does not load `www.longlivets.com` pages.

- Today no `apple-app-site-association` or `assetlinks.json` is served, so no web link opens the app. The new routes change nothing.
- The app's link resolver hands any site path it does not know to the system browser (`apps/mobile/lib/destination-resolver.ts`, `host-tap-target.ts`). `/era/red` tapped inside the app opens the web page. Nothing crashes.
- Slice 1 adds no `/era/` link to the shared UI; the homepage row lives in the website's own footer wrapper.
- **Before universal links ship** (`docs/one-ui/x4-universal-links.md`): the Android intent filter claims every path. Once `assetlinks.json` is live, a `/era/` or `/story/` link would open the app, which would hand it back to the browser. Fix it there, one of two ways: map `/era/<id>` → `/?era=<id>` and `/story/<slug>` → `/?item=<slug>` in the resolver (preferred: the reader already resolves both), or leave those paths out of the filter. The drafted iOS file already excludes them.

## 9. Social posts

Posts can only link to the homepage or a `?item=` link today. After slice 2:

- The story URL is `https://www.longlivets.com/story/<slug>`. The slug is on the seed row, so a plain-node script can build the link without importing app code.
- `scripts/social/new-on-site.mjs` predicts the title-derived id today; it switches to the row's `slug`.
- The drafter prompts and `validate:social` gain one rule: a post about a vault moment links to its story page. That change belongs to the social desk and is not made by these slices (no agent here touches `scripts/social/**` send paths or the queue).
- A post about a live item keeps `?item=<uuid>` until slice 3, or links to the story page once the item is promoted.

## 10. Quality bar and checks

Pages look like Long Live: the era's theme tokens, the era and body fonts, the reader's own tile and chip language. No new colours or fonts.

Automated, in the unit suite:

- Unique `<title>` and unique meta description across every findable page; each era title names the era and its years; length bounds (`findable.test.ts`).
- Sitemap completeness: every findable path listed exactly once, one per era, no duplicates, no query URLs, canonical host only (`findable.test.ts`, `sitemap.test.ts`).
- Page markup from a static render, which is what a no-JavaScript browser gets: one `<h1>`, intro and tagline in the HTML, the link to `/?era=<id>`, links to all twelve eras, heading order, skip link, disclaimer, `<time datetime>` on moments (`app/era/[eraId]/page.test.tsx`).
- Unknown id: the page throws the not-found signal; `dynamicParams` is false.
- A sub-confirmed moment always carries its qualifier.

By hand in a real browser, for each slice, at 390 px and 1280 px, on a production build:

- every page returns 200 with no console errors and no horizontal overflow; axe (WCAG 2.2 AA plus best practices) is clean on all of them;
- unknown URLs return a real 404 status and the site's not-found page;
- with JavaScript off the page reads the same and every image loads;
- keyboard: the skip link is first and moves focus to the content, every link shows a focus ring;
- the button into the experience lands on the right era (slice 2: opens the right moment).

## 11. Acceptance

Slice 1 (#7225):

- [x] `/era/<id>` returns server-rendered HTML for all 12 eras with a unique title and description naming the era and its years.
- [x] An unknown id returns the site 404 with a 404 status.
- [x] Each era page has its own canonical and links to `/?era=<id>`.
- [x] `sitemap.xml` lists all 12 alongside `/`, `/desk`, `/support`; tests assert the count and no query URLs.
- [x] Tests render `generateMetadata` for two eras and assert the titles differ; `npm run typecheck --workspace=@swift2/web` passes.
- [x] `/` links to every era page in its server HTML.

Slice 2 (#6306):

- [ ] Every moment has a unique, kebab-case slug in the seed; `validate:content` enforces it.
- [ ] `/story/<slug>` renders every curated moment per §5.2; `/story/<legacy id>` 308s to it; unknown slugs 404.
- [ ] Titles and descriptions are unique across all era and story pages; sitemap count equals eras + indexable stories + the fixed pages.
- [ ] Era pages list every story in the era; story pages link to neighbours, related stories and the era.
- [ ] The story ledger and `check:story-ledger` exist; removing a published slug without a redirect or tombstone fails CI.
- [ ] An existing `?item=` link still opens the same moment, checked in a browser at phone and desktop widths.

## 12. Files (slice 1)

- `apps/web/app/era/[eraId]/page.tsx` and `page.test.tsx`: the route, its metadata, viewport colour and JSON-LD.
- `apps/web/lib/longlive/findable.ts` and `findable.test.ts`: which pages exist, their titles, descriptions, models and structured data.
- `apps/web/lib/longlive/findable-paths.ts`: the URL shapes, dependency-free for client code.
- `apps/web/components/findable/`: `EraPage`, `EraIndex`, `JsonLd`, `HomeFooter` (and its test).
- `apps/web/app/sitemap.ts` and `sitemap.test.ts`.
- `packages/ui/src/reader/legal/SiteFooter.tsx`: an optional `children` row; the app passes none.
- `apps/web/components/longlive/LongLive.tsx`: the reader's footer slot is `HomeFooter`.

## 13. Not in these slices

- Pages for threads, songs, theories or track guides. Same pattern later; each needs its own content review.
- An RSS feed, and generic share metadata on `?lens=threads` (assessment Finding 12).
- Moving the homepage off "load everything". Era and story pages make it possible; it is its own project.
- Any change to the landing page design, the reader's navigation, or the CSP.
