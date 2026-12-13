# Findable pages: a real address for every era and every story

Status: slice 1 (era pages) built with this spec. Slice 2 (story pages) follows on its own branch and is built from §3–§4 as revised after review on 2026-12-12.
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
| 2a | The slug backfill and everything keyed on a slug (§3.2–§3.5), the story ledger and its CI check (§4.3). No new pages | its own branch |
| 2b | `/story/<slug>` for every curated moment, era pages listing every story, link writers switched to the slug | its own branch, after 2a |
| 3 | Shareable links for live news items (§4.2). Specified here, not scheduled | later |

2a is separate from 2b because it touches safety lists and daily automation and must be reviewable on its own. The reader at `/` does not change. The landing page stays as it is (`docs/decisions.md` 2026-08-25).

## 3. URL scheme

### 3.1 Shapes

| Thing | URL | Example |
|---|---|---|
| Era | `/era/<eraId>` | `/era/speak-now` |
| Story (curated moment) | `/story/<slug>` | `/story/1989-secret-sessions` |

One singular noun per kind, lower-case, kebab-case, no trailing slash, always on `https://www.longlivets.com` (the apex host redirects there).

**Why `/era/`, not `/eras/`.** #7225 asked for `/era/<id>`; #6306 floated `/eras/<era>`. `apps/web/public/eras/` already holds the era artwork (`/eras/red.png`), so `/eras/red` would sit one character from a static file. `<eraId>` is the existing `EraId`, the value `?era=` takes.

**Why `/story/`, and why flat.** "Story" is the word the owner and the issues use; "moment" is internal. The era is not in the path because an item's era follows its real-world date (`docs/decisions.md` 2026-08-25) and a corrected date can move it; the URL must not move with it.

**Why the slug, not the id.** The `id` that `?item=` uses is derived from the headline: `vault-<eraId>-<slugify(title)>`, with `-2`, `-3` on a collision (`scripts/lib/moment-ids.mjs`). Edit the headline and the id changes; insert a same-titled row above and the suffixes shift. The seed's `slug` is an authored field, so the story URL key is the slug. Today 425 of 833 moments have one (181 of the 185 current-era moments; the gap is older content), all kebab-case, 0 duplicates. Nothing validates them: `validate:content` checks slugs only on the newer record types.

### 3.2 The slug rule

Slug format: `^[a-z0-9]+(?:-[a-z0-9]+)*$` (the `SLUG_RE` already in `validate-content.mjs`), at most 72 characters, unique across all moments, and never equal to a retired name (§4.3).

`storySlug(eraId, title, date)` is one new pure function in `scripts/lib/`, used by the backfill, by the stamper (§3.4) and as the fallback for a row that has no slug yet. **It does not call or change `slugify`; ids keep their rule.**

1. Words: lower-case the headline, fold accents to ASCII (`Hervé` → `herve`), drop quote marks, turn `&` into `and`, split on anything that is not a letter or digit. Drop a leading `a`, `an` or `the`.
2. Prefix: the era id (`showgirl` for `tloas`, the prefix 124 of its 181 authored slugs use), unless the headline already opens with the era's name.
3. If prefix plus words fit in 72 characters, that is the slug.
4. Otherwise cut at the last dash, colon, semicolon, comma or bracket in the headline that fits and leaves two words or more. If there is none, keep whole words up to the limit, then drop a joining word in the last three words and everything after it, so the slug does not end on half a phrase.
5. Taken already (by a slug, an id, or a retired name)? Append the event year, then month, then day, then `-2`, `-3`.

**The backfill list is reviewed before it is frozen.** The script has a dry-run mode that prints every row: new slug, pre-backfill id, headline, and a mark on each headline it had to shorten. A dry run of this rule on 2026-12-12 gave 408 slugs: 0 trailing hyphens (the first draft of this spec would have produced 31), 0 words cut in half, 0 duplicates, 0 clashes, 88 shortened, of which 36 were cut mid-headline rather than at punctuation. Those 36 are read and rewritten by hand where they read badly; a slug in the list may be replaced by any valid one. The reviewed list is then written into the seed rows as string literals (`check:content-inert` allows nothing else) and is never regenerated.

### 3.3 Old addresses stay good: aliases

- **Every pre-backfill id becomes a permanent alias.** The backfill writes all 833 current ids into the ledger (§4.3) as `id → slug`. From then on `/?item=<old id>` opens the moment and `/story/<old id>` answers 308 to `/story/<slug>`, whatever happens to the headline. Today a headline edit breaks every saved `?item=vault-…` link, including the ones slice 1's era pages publish for the 408 unslugged moments; that window closes when 2a merges.
- `?item=` resolves in this order: live news uuid, current id, slug, alias. It never redirects (§6.6).
- **After 2b nothing we publish carries an id.** The link writers switch to the slug: the share button and share copy (`packages/experience/src/share-copy.ts`), the address the reader writes while a moment is open (`packages/ui/src/reader/lib/deep-link-url.ts`), the unfurl target (`apps/web/lib/longlive/share-target.ts`), the era pages, and `scripts/social/new-on-site.mjs`.
- Known and not fixed here: ids are still the key in internal stores (`relatedIds`, the reader's saved and read lists in `ll-progress-v1`, `knowledge_doc`, the social ledgers, merch matcher state). A headline edit still changes them. Curing that means deriving the id from the slug, a migration of its own.

### 3.4 New moments, and why this cannot stop daily publishing

No prompt or template mentions a moment slug today; the 181 current-era slugs exist because agents copy the neighbouring rows. So the rule is built to hold when a writer forgets:

- **A missing slug is a warning, never an error.** Sync gives such a row its *effective slug*, `storySlug(...)`, and every consumer reads the effective slug. A row an agent adds without one still gets a page.
- **The stamper makes it permanent.** `scripts/stamp-moments.mjs`, a deterministic script, writes the effective slug into any row that lacks an explicit one. On a row that is new compared with `main` it also replaces an invalid or already-taken slug, and writes `publishedOn: '<today, UTC>'` when that is missing. It runs in the daily vault run's publish job, before the existing "vault: regenerate" commit, over every era file, so a row from any other lane is stamped within a day. It re-imports the file afterwards and writes nothing unless the rows are otherwise identical.
- **The CI check in §4.3 protects the gap.** A row's effective slug is frozen from the moment it is on `main`, stamped or not: a PR that would change it (a headline edit on an unstamped row) fails with the one-line fix, "add `slug: '<the slug on main>'` to this row".
- The prompts and `_example.mjs` are updated to ask for a slug, but nothing depends on them.
- What still fails a PR: a duplicate or malformed explicit slug on a row that is not new, and removing or renaming a published slug without a ledger entry. Both are deliberate acts.

**Working with `publishedOn`** (`fix/honest-freshness-stamp`, not merged at the time of writing). That branch makes `publishedOn` required on moments whose event date is on or after 2026-12-16, and relies on a prompt line to get it written. The stamper covers the vault run for both fields, so the daily run cannot fail either rule. The two rules do not overlap: `publishedOn` says when a story went live, the slug says where it lives. Story pages use `publishedOn` as `datePublished` and as sitemap `lastmod` (§6.4); a moment without one states neither. Both branches edit `validate-content.mjs` and `sync-longlive-content.mjs` on different lines; whichever lands second rebases. Outside the vault run a new row without `publishedOn` still fails that branch's check; that is its rule, flagged to its author, and the stamper is the place to cure it.

### 3.5 Everything keyed on a slug or id, and what 2a does to each

Found by a sweep of `scripts/`, `apps/`, `packages/`, `supabase/`, `.github/` and the agent prompts on 2026-12-12. The backfill gives 408 rows a slug they did not have, so anything keyed on `slug ?? <something from the title>` changes key for those rows. 2a migrates all of these in the same PR as the backfill. It commits one frozen map, `scripts/lib/moment-legacy-keys.mjs` (`slug → the key that row had before the backfill`), for stores it cannot rewrite.

| Consumer | Key today | After 2a |
|---|---|---|
| `scripts/lib/sourcing-gate.mjs:393` `momentKey`; `SINGLE_OUTLET_LEGACY` (19 entries, 13 change) | `file#(slug ?? slugify(title))` | Slug only. The 13 keys are rewritten by the backfill script from its own table, not by hand |
| `scripts/lib/rumor-redlines.mjs:576` `PROSE_REDLINE_LEGACY` (9 entries, 5 change) | same `momentKey` | Same rewrite. **Add the "matches no moment" error this list lacks** (`validate-content.mjs:675` has it for the two sourcing lists only), so a stale redline exemption can never sit unnoticed |
| `scripts/lib/moment-media-gate.mjs:252` (`MEDIA_LEGACY` is empty today) | `file#(slug ?? slugify(title))`; fingerprint is a hash of the whole row | Slug only. Note in the file that adding a field changes every row hash |
| `scripts/tidewatch/adapters/files.mjs:50` → `watch_item.item_key` (unique, in the database) | `moment:<era>:(slug ?? slugify(title))` | `legacy key ?? slug`. Without the map, 408 moments would be inserted as new watch items and sent to the classifier. `adapters.test.ts:55` picks rows without a slug and must be rewritten |
| `scripts/content-engine/lib/corpus.mjs:94` → finding fingerprints in filed issues, `docs/audits/engine/agent-review-ledger.json` (71 keys in the old form), photo-marker comments | `slug ?? "era\|year\|month\|title"` | `legacy key ?? slug`. Without the map, open findings are re-filed as duplicates and 71 reviewed rows are reviewed again |
| `apps/web/lib/longlive/content.test.ts:227` artwork allowlist (1 entry is an id) | `slug ?? id` | Entry rewritten to the new slug |
| `apps/worker/src/extract/context-loader.ts:68` | only moments that have a slug | See below |
| `scripts/social/lib/site-item-reference.mjs:16,57` | understands `?item=vault-…` only | Resolves `?item=<id, slug or alias>` and `/story/<slug or alias>` (§9) |
| `getContentItemByIdOrSlug` (`apps/web/lib/longlive/content.ts:75`, `packages/experience/src/reader-snapshot/queries.ts:68`), the mobile shim | id, then slug | Adds the alias step |
| `scripts/validate-content.mjs` | no moment slug checks | Format, global uniqueness, retired names; missing slug is a warning |
| `docs/agents/content-shift.md:245` (`promoted_to` is set to "the new seed slug"; the migration comment says "moment id") | mixed | Says slug. Slice 3 resolves both |
| Prompts and templates: `docs/agents/runner-prompts/vault-lanes/1-content-shift.md`, `supabase/seed/content/_example.mjs`, `docs/content-ops/depth-push.md` | no slug instruction | Ask for one |

Proof the safety lists still mean the same thing, as tests in 2a: every key in `SINGLE_OUTLET_LEGACY`, `UNSOURCED_LEGACY` and `PROSE_REDLINE_LEGACY` matches exactly one moment; and the set of rows each list exempts (by file and headline) is identical before and after the backfill, asserted against a snapshot taken from `main` in the same PR. The same before/after comparison is run for tidewatch item keys and content-engine corpus keys: zero keys change.

Unaffected, because they key on the id (which the backfill does not touch): `moment-ids.mjs`, the 974 `relatedIds` references, the merch matcher, `knowledge-rows.mjs`, `new-on-site.mjs` diffing, the on-this-day starter pool, search docs, `ll-progress-v1`.

**The worker's context loader.** It offers only slugged, fully dated current-era moments to the cross-lane duplicate check, as a stand-in for "has a stable name". The backfill adds 4 rows (177 → 181); the check then keeps at most 3 candidates within 14 days of the news item, so the model's input does not grow. This widening is wanted: those 4 are real vault moments, and leaving them out lets the news desk re-report them. The filter becomes "has a full date", using the effective slug as the id.

## 4. Which content gets a page

### 4.1 Curated moments: every one, with a floor for indexing

All 833 curated moments get a `/story/<slug>` address. They are permanent, sourced (0 of 833 lack a source) and edited.

A story page is listed in the sitemap and indexable when it has at least one source and at least 250 characters of summary plus body, and is not covered by another story (§4.4). Below the floor the page still exists and still works but renders `noindex, follow` and stays out of the sitemap. 37 moments have under 200 characters of body today; 2b reports the count below the floor in its test output.

### 4.2 Live news items: no indexable page

A live item (`current_item`, served at `/vault/live/<eraId>`) is temporary by design. It leaves the feed when it expires (90 days at most), is merged, is promoted into the vault, or is retracted. Its uuid cannot be a permanent address.

- Live items get **no `/story/` page, no sitemap entry and no canonical URL of their own.** `?item=<uuid>` keeps opening the item in the reader while it is live.
- **A live story becomes findable when it is promoted into the vault** (by the Content Shift lane, which writes the seed row). The vault moment gets its page like any other.
- **Slice 3, if wanted:** `/news/<uuid>`, `noindex`, never in the sitemap. Every state gets a deliberate answer:

| State of the row | Response |
|---|---|
| Live | 200, the item, `noindex` |
| Promoted (`promoted_to` set) | 308 to `/story/<slug>`; the value may be a slug or an id, resolved through the aliases |
| Merged (`merged_into` set) | 308 to `/news/<surviving uuid>`, resolved again from there |
| Expired, retracted, or a well-formed uuid no longer in the table | 410 with a real page: "This story has left the news feed", links to the current era page and to `/` |
| Not a uuid | 404 |

### 4.3 Never a silent 404: the story ledger and the check against `main`

The first draft filled a ledger from a scheduled PR. That left a hole: a story published and then renamed or removed before the ledger PR merged would 404 with no record. The ledger is now written in the same PR as the change it records, and CI compares every PR with `main` directly.

**The ledger** is one committed file, `supabase/seed/story-ledger.mjs` (literals only):

- `aliases`: `old name → live slug`. An old name is a pre-backfill id, or a slug that was renamed or merged away. Served as a 308 from `/story/<old name>`; resolved by `?item=`.
- `gone`: `slug → { on, reason }` for a story withdrawn for good. Served as a 410 page that says so and links to its era page.

**Rules checked on the ledger alone** (in `validate:content`, so in the required `build` check on content-only and code PRs alike):

- A retired name (any key of `aliases` or `gone`) is never a live slug. **A retired slug can never be reused.**
- Every alias points at a live slug. No chains: retiring a slug means repointing the aliases that led to it.

**Rules checked against `main`** (`check:story-urls`, same job). CI checks out the PR merged into its base, so the job fetches the base commit and loads its seed and ledger beside the PR's:

- Every effective slug on `main` is, in the PR, still a live slug, or an alias, or `gone`.
- Every retired name on `main` is still retired in the PR. Entries are never deleted.
- On a push to `main` the same comparison runs against the previous commit, which catches two PRs that were each valid alone.
- If no base commit can be read the check fails; it has no skip path in CI.

So a story can be renamed (add an alias), merged into another (add an alias) or withdrawn (add `gone`), each in the PR that does it, and never by accident.

### 4.4 Near-identical moments: one page per story

The vault often holds two or three write-ups of one event: an album's release as a timeline milestone and again as a feature, an awards night and the dress worn to it. A list generated on 2026-12-12 has 118 pairs at most three days apart that share a day or much of their wording: 12 that read as the same story, 84 same-day pairs with overlapping text, 22 same-day pairs that are both notable or better. Left alone, the first group would become competing pages for one search.

- A moment can name the story that covers it: `coveredBy: '<slug>'` on its seed row. The target must exist and must not itself be covered.
- A covered moment has no page of its own. `/story/<its slug>` answers 308 to the covering story; it is not in the sitemap; lists show the covering story only. The covering story's page prints the covered moments in full under "More from this story", with their sources, so nothing is lost and the one page is the richer for it.
- Nothing is deleted. In the reader the covered moment is still its own card and `?item=<its slug>` still opens it.
- If `coveredBy` is later removed, the redirect becomes a page again. No state is a 404.
- **Before 2b launches**, an editorial pass goes through the generated list and marks the pairs that are one story. It is a content task, filed as an issue with the list attached, and it gates the launch of story pages; the 12 likely-same pairs and every same-day pair of milestone or defining moments must each be marked or deliberately left. Afterwards the same script runs as a report in the content engine; it never fails a build, so it cannot stop daily publishing.
- Era pages already apply the simplest form of this: one moment per calendar day (§5.1). 2b makes them honour `coveredBy` as well.

## 5. What each page shows

Pages must be worth indexing on their own: real text, dates, sources, and links onward. They are not doorways to `/`.

### 5.1 Era page (built)

- Era name as the one `<h1>`, its years and position, tagline and intro, over the era's own artwork and colour theme.
- A button into the full experience at `/?era=<id>`, with the counts that wait there (moments, tracks).
- "The <era> in N moments" (`apps/web/lib/longlive/era-page-moments.ts`), oldest first:
  - Only timeline milestones, `defining` and `notable` moments qualify.
  - One moment per calendar day: the milestone, else the `defining` one, else the better-sourced.
  - Every milestone or `defining` day is shown. Below twelve, spare places go to the `notable` days that fill the widest gaps in the era's timeline, so the list covers the whole era and not its first months. Above sixteen the most crowded days go first; the first and last always stay.
  - On the current era the four newest qualifying days are always shown, so this week's story appears without anyone editing the page.
  - Each has its date (`<time datetime>`), headline and summary. A sub-confirmed moment carries "Unconfirmed" or "Debunked" (`docs/decisions.md` 2026-07-19). Headlines link to `/?item=<slug or id>`; 2b repoints them to `/story/<slug>` and adds the full list of the era's stories.
- The track guide: every song with its sourced one-line note, numbered as on the album. Where the album's numbering has a track with no guide row (Fearless 16 and Red 20, alternate takes on the Taylor's Version albums), the page says so, so the count and the last number never disagree unexplained.
- The era before and after, and a grid of all twelve eras.
- The shared site footer, with the fan-site disclaimer and legal links.
- Not shown: `era.lyric`. An indexed text page stays on the cautious side of the lyrics rule (`docs/decisions.md` 2026-07-09).

### 5.2 Story page (slice 2b)

- Headline as `<h1>`, date, era (linked to `/era/<id>`), byline persona, tags.
- Summary and the full body. The "Reported — not confirmed" / "Rumor — unconfirmed" / "Debunked" banner for a sub-confirmed moment, naming the first source's outlet, and "What's rumored" kept separate from the confirmed text, exactly as `MomentDetail` does.
- Sources as a list of links to the publishers.
- Media: the moment's own photos with credit lines where known, each with alt text; the official video as the existing click-to-play facade. A moment whose only image is the era-art stand-in shows no photo block.
- "More from this story": the moments it covers (§4.4).
- Related stories (resolved `relatedIds`, thread membership), the previous and next story in the era by date, and the era page.
- A button to open the same moment in the experience: `/?item=<slug>`.

## 6. Search and sharing plumbing

### 6.1 Canonicals

Every findable page has a self-referencing canonical. Query links (`/?era=`, `/?item=`) keep `/` as their canonical: they serve the reader shell, which is not a duplicate of the page.

### 6.2 Structured data

One JSON-LD block per page, from authored data only, through the single `JsonLd` component (the reviewed sink in `apps/web/lib/no-html-sink.test.ts`), with the request nonce.

Era page: `CollectionPage` (`about` a `MusicAlbum` by Taylor Swift, `isPartOf` the `WebSite`) and a `BreadcrumbList`. Story page: `Article` with `headline`, `datePublished` and `dateModified` only when the moment has a `publishedOn` (the event date is not a publication date), `image` when the moment has a real photo, `author` as the Long Live `Organization`, `isPartOf` and a `BreadcrumbList`. No `NewsArticle`, no ratings.

### 6.3 Share images

The era page uses the existing 1200×630 card at `/api/og?era=<id>` (allowed in `robots.txt`, cached a day at the CDN). A story page uses the moment's own real photo when it has one, else `/api/og?item=<id>`: the same resolver as the `?item=` unfurl, so words and picture cannot disagree.

### 6.4 Sitemap, with honest `lastmod`

`sitemap.xml` lists `/`, every era page, every indexable story page (2b), `/desk`, `/support`, and the legal pages once counsel approves them. No query URLs, no `noindex` pages, no covered or aliased names. About 850 URLs, one file.

`lastmod` is stated only where it is true:

- `/` carries the content build stamp. The experience does change with each content build.
- Era pages and the static pages carry none in slice 1. The only date available is the deploy time, and a `lastmod` that moves on every deploy teaches a crawler to ignore the field. (`/desk` and `/support` carried it before; that is removed.)
- From 2b a story carries its `publishedOn` when it has one, and an era page the newest `publishedOn` among its stories. A story without one carries none. There is no last-edited date in the seed, and none is invented.

`robots.txt` does not change. Findable pages never set `noindex`, apart from story pages under the §4.1 floor; the 404 page stays `noindex`.

### 6.5 Internal links a crawler can follow

- `/` → every era page: one row of plain links in the footer of the era stream, server-rendered. The era grid in the reader is buttons, which a crawler cannot follow. The row is website-only and shows on the era stream only, so the footer the parity gate compares with the app is unchanged. It is inset from the right edge, where the reader's timeline rail sits.
- Era page → every other era, its neighbours, `/`, and (2b) every story in the era.
- Story page → its era, previous and next story, related stories, `/`.

### 6.6 `?item=` and `?era=` keep opening the same thing

Nothing redirects. `/?era=<id>` opens the reader on that era; `/?item=<id, slug or alias>` opens that moment; live `?item=<uuid>` behaves as before. Links already shared, push notifications and posted social links are untouched, and after 2a an old id keeps working through a headline edit (§3.3).

## 7. Rendering, caching, build time, cost

- **Rendered per request, like every page on the site.** The CSP uses a per-request nonce (`apps/web/proxy.ts`, `docs/decisions.md` 2026-09-02) and the root layout reads it with `headers()`, so no page here can be static HTML. Production confirms it: `/support` is served `private, no-store`.
- **No I/O in the render.** Era and story pages read baked seed data already in the server bundle. No database, no network, no model call.
- **Build time: unchanged.** No page is prerendered; 12 or 850 pages cost the same build. Unknown ids are 404s at the router (`dynamicParams = false` with `generateStaticParams` over the known ids).
- **Measured on a local production build (2026-12-12):** an era page is about 145 KB of HTML, rendered in 15–20 ms, with about 210 KB of JavaScript. The homepage is 734 KB of HTML and about 2.3 MB of JavaScript.
- **Requests per view.** One function invocation for the page. The page's own links do not prefetch (`prefetch={false}` on all of them): every route is dynamic, so each prefetch would be another invocation for a visitor who may never click. A reader who scrolls to the foot triggers the shared footer's prefetch of the two legal pages (4 small requests, measured), as on every other page of the site. A crawler triggers none.
- **Cost.** If a crawler fetched all ~850 pages every day, that adds about 25,000 invocations a month to today's roughly 45,000. A human view costs 1, or 5 if they reach the footer. The plan's allowance is not written down in `docs/deploy.md`; check the Vercel usage page before 2b ships. Share images are CDN-cached for a day.
- **Considered and not done: static generation.** It needs a CSP without a nonce for these routes, which reverses a settled security decision for a speed gain nobody has measured a need for.

## 8. The mobile app

The app is a shell around the shared reader; it does not load `www.longlivets.com` pages.

- Today no `apple-app-site-association` or `assetlinks.json` is served, so no web link opens the app. The app's link resolver hands any site path it does not know to the system browser (`apps/mobile/lib/destination-resolver.ts`). `/era/red` tapped inside the app opens the web page.
- Slice 1 adds no `/era/` link to the shared UI. In 2b the share button shares the `/story/` address from the app too: it is the address a recipient can open.
- **Before universal links ship** (`docs/one-ui/x4-universal-links.md`): the Android intent filter claims every path. Map `/era/<id>` → `/?era=<id>` and `/story/<slug>` → `/?item=<slug>` in the resolver (the reader already resolves both), or leave those paths out of the filter.

## 9. Social posts

Posts can only link to the homepage or a `?item=` link today.

- **First, in 2a: the fact reference must understand the new links.** The social judge checks a caption against the site's own text for the linked moment, found by `scripts/social/lib/site-item-reference.mjs`. It recognises only `?item=vault-…` and returns empty text for anything else, so a caption linking a slug or a `/story/` address would be judged with no reference at all. 2a teaches it `?item=<id, slug or alias>` and `/story/<slug or alias>`, with tests for each form, and makes a site link that resolves to nothing an explicit "unknown link" result instead of empty text. No send path, queue file or approval is touched.
- Only after that may a post link to `https://www.longlivets.com/story/<slug>`. The slug is on the seed row, so a plain-node script builds the link without importing app code. `scripts/social/new-on-site.mjs` switches from the predicted id to the row's slug in 2b.
- The drafter prompts and `validate:social` gain one rule: a post about a vault moment links to its story page. That change belongs to the social desk.
- A post about a live item keeps `?item=<uuid>` until slice 3, or links to the story page once the item is promoted.

## 10. Quality bar and checks

Pages look like Long Live: the era's theme tokens, the era and body fonts, the reader's own tile and chip language.

Automated, in the unit suite:

- Unique `<title>` and meta description across every findable page; each era title names the era and its years; length bounds (`findable.test.ts`).
- No damaged characters (U+FFFD, or UTF-8 read as Latin-1) in any title, description, page model, structured data or rendered page (`findable.test.ts`, `page.test.tsx`).
- Sitemap completeness: every findable path exactly once, one per era, no query URLs, canonical host only.
- Page markup from a static render, which is what a no-JavaScript browser gets: one `<h1>`, the link to `/?era=<id>`, links to all twelve eras, heading order, skip link, disclaimer, `<time datetime>`, "a"/"an" before counts, the track-gap note.
- Moment selection: one per day, every milestone day kept, the whole era covered, the current era's newest days shown (`era-page-moments.test.ts`). Unknown id: the page throws the not-found signal; `dynamicParams` is false.

By hand in a real browser, for each slice, at 390 px and 1280 px, on a production build: every page 200 with no console errors and no horizontal overflow; axe (WCAG 2.2 AA plus best practices) clean; unknown URLs a real 404; the same content with JavaScript off; skip link first, a focus ring on every link; the button into the experience lands on the right era; every link in the homepage footer row can be tapped (nothing fixed sits over it) from 320 px up.

## 11. Acceptance

Slice 1 (#7225), all met:

- [x] `/era/<id>` returns server-rendered HTML for all 12 eras, each with a unique title and description naming the era and its years, its own canonical and a link to `/?era=<id>`. An unknown id returns the site 404 with a 404 status.
- [x] `sitemap.xml` lists all 12 alongside `/`, `/desk`, `/support`; tests assert the count and no query URLs, and render `generateMetadata` for two eras; the web typecheck passes.
- [x] `/` links to every era page in its server HTML.

Slice 2a:

- [ ] The dry-run list has been reviewed; every moment has a unique, well-formed slug literal in the seed; `storySlug` has tests for each step of §3.2.
- [ ] Every consumer in §3.5 is migrated, with the before/after tests: safety-list exemptions, tidewatch keys and content-engine keys are unchanged.
- [ ] The ledger holds all 833 pre-backfill ids; `?item=<old id>` opens the moment after its headline is edited (test).
- [ ] `check:story-urls` fails a PR that drops or reuses a published slug, and passes one that adds a row with no slug.
- [ ] The stamper runs in the vault publish job and loads under plain node; a run with nothing to stamp changes no file.
- [ ] `site-item-reference` resolves id, slug, alias and `/story/` links.

Slice 2b (#6306):

- [ ] The editorial pass of §4.4 is done.
- [ ] `/story/<slug>` renders every curated moment per §5.2; an alias 308s; a covered moment 308s to its story; `gone` is a 410; unknown slugs 404.
- [ ] Titles and descriptions are unique across all era and story pages; the sitemap count equals eras + indexable stories + the fixed pages.
- [ ] Era pages list every story in the era; story pages link to neighbours, related stories and the era.
- [ ] Share, address bar and unfurl write the slug; an existing `?item=` link still opens the same moment, checked in a browser at phone and desktop widths.

## 12. Files (slice 1)

The route is `apps/web/app/era/[eraId]/page.tsx`. `apps/web/lib/longlive/findable.ts` says which pages exist and what they are called, `era-page-moments.ts` picks the moments, `findable-paths.ts` holds the URL shapes for client code. The markup is in `apps/web/components/findable/` (`EraPage`, `EraIndex`, `JsonLd`, `HomeFooter`). Also touched: `apps/web/app/sitemap.ts`, `packages/ui/src/reader/legal/SiteFooter.tsx` (an optional `children` row; the app passes none), `apps/web/components/longlive/LongLive.tsx` (the footer slot), and `packages/experience/src/eras.ts` with its frozen parity copy (the evermore intro's damaged dash, repaired). `MAP.md` lists them.

## 13. Not in these slices

- Pages for threads, songs, theories or track guides. Same pattern later; each needs its own content review.
- An RSS feed, generic share metadata on `?lens=threads` (assessment Finding 12), and making moment ids independent of the headline (§3.3).
- Moving the homepage off "load everything". Era and story pages make it possible; it is its own project.
- Any change to the landing page design, the reader's navigation, or the CSP.
