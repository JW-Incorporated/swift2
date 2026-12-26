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
| 2a | The slug backfill and everything keyed on a slug (§3.2–§3.5), the story ledger and its CI check (§4.3). No new pages | `feature/story-slugs` |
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

**Why the slug, not the id.** The `id` that `?item=` uses is derived from the headline: `vault-<eraId>-<slugify(title)>`, with `-2`, `-3` on a collision (`scripts/lib/moment-ids.mjs`). Edit the headline and the id changes; insert a same-titled row above and the suffixes shift. The seed's `slug` is an authored field, so the story URL key is the slug. Before 2a, 425 of 833 moments had one (181 of the 185 current-era moments; the gap was older content) and nothing validated them. 2a gives every moment one and checks them all (§3.2).

### 3.2 The slug rule

Slug format: `^[a-z0-9]+(?:-[a-z0-9]+)*$`, unique across all moments, and never any of: another moment's id (ids are looked up first, so the slug would open that moment), one of the 241 video slugs (a video link is tried after moments, so the moment would hide it), or a retired name (§4.3). `validate:content` enforces all of it, and equally stops a video slug from matching a retired story name.

`storySlug(title)` is one pure function (`scripts/lib/story-slug.mjs`), used by the backfill, by the stamper (§3.4) and as the stand-in for a row that has no slug yet. **It does not call or change `slugify`; ids keep their rule.**

1. Words: lower-case the headline, fold accents to ASCII (`Hervé` → `herve`), drop quote marks, turn `&` into `and`, split on anything that is not a letter or digit.
2. If the words fit in 72 characters, that is the slug: the whole headline, articles included.
3. Otherwise cut at the last dash, colon, semicolon or comma (not the comma inside a number) that fits and leaves three words or more. If there is none, keep whole words up to the limit, then drop a joining word in the last three words and everything after it, so the slug does not end on half a phrase.
4. Taken already (by a slug, an id, a video slug or a retired name)? Append the event year, then month, then day, then `-2`, `-3`.

**No era prefix (changed while building 2a).** The first dry run prefixed the era id. Read as a list, about one slug in eight then named the wrong album: `evermore-fearless-taylors-version…`, `1989-snake-video-that-announced-reputation`, `midnights-ttpd-announced-live…`. A moment is filed by date and its era can change when a date is corrected (§3.1), so the era does not belong in a permanent name. The 181 authored current-era slugs keep their `showgirl-` prefix; nothing requires it. A side effect worth having: for a headline of 60 characters or fewer the slug equals what `slugify` gave, so most stored keys did not move at all.

**The backfill list was read before it was frozen.** The rule gave 408 slugs with 0 duplicates and 0 clashes; 35 were shortened. Those 35 were read against their headlines and 26 rewritten by hand (before and after are in the 2a PR text). A slug may be any valid one; the rule only proposes. The list is written into the seed rows as string literals (`check:content-inert` allows nothing else) and is never regenerated.

### 3.3 Old addresses stay good: aliases

- **Every pre-backfill id is a permanent alias.** The backfill wrote all 833 ids of 2026-12-12 into the ledger (§4.3) as `id → slug`. `/?item=<old id>` opens the moment whatever happens to its headline, and in 2b `/story/<old id>` answers 308 to `/story/<slug>`.
- **Every later id is covered too, by a check and not by memory.** 2a saves the ids of one day, while the share button, the address bar and `new-on-site.mjs` go on publishing ids until 2b. A moment added later, shared, then retitled would lose its link, and a check that compared only slugs would pass. Two cures were open: move the link writers to slugs in 2a, or make the check cover ids. **Chosen: the check covers ids.** `check:story-urls` (§4.3) requires that every id on the base commit still opens its story in the PR, as a live id or an alias, and the stamper (§3.4) writes that alias itself. Why: ids are held in more places than the link writers reach (posted captions, the On This Day pool, `relatedIds`, anything shared between a row landing and 2b); a rule about the base commit covers all of them with no list to keep; and it cannot lapse if 2b slips. It also keeps the share button, address bar and unfurl out of a data PR. The link writers still move to slugs in 2b.
- `?item=` resolves in this order: live news uuid, current id, slug, alias, then a video slug. It never redirects (§6.6). The alias step reads `ContentItem.aliases`, which sync fills from the ledger with only the names that are not the moment's current id, so it adds nothing to the bundle until a headline changes.
- Known and not fixed here: ids are still the key in internal stores (`relatedIds`, the reader's saved and read lists in `ll-progress-v1`, `knowledge_doc`, the social ledgers, merch matcher state). A headline edit still changes them, and `validate:content` still names each `relatedIds` reference to update. Curing that means deriving the id from the slug, a migration of its own.

### 3.4 New moments, and why this cannot stop daily publishing

No prompt or template mentions a moment slug today; the 181 current-era slugs exist because agents copy the neighbouring rows. So the rule is built to hold when a writer forgets:

- **A missing slug is a warning, never an error.** Sync gives such a row its *effective slug*, `storySlug(...)`, and every consumer reads the effective slug. A row an agent adds without one still gets a page.
- **The stamper makes it permanent.** `scripts/stamp-moments.mjs` (`npm run stamp:moments`), a deterministic script, writes the effective slug into any row that lacks one. On a row that is new compared with the commit the branch left `main` at, it also replaces a slug that cannot be used (malformed, taken, a video's, retired). It adds the ledger alias for an id or slug that a headline edit, a rename or a move between era files left behind, whenever the row can still be told apart, and re-points older aliases at a renamed slug. **It skips every era claimed in `.github/content-ownership.json`**: the fleet does not edit a claimed era's file (the ledger is not an era file). It runs in the daily vault run's publish job, before the "vault: regenerate" commit, so a row from any lane is stamped within a day; a failure there is a warning, not a stop, because an unstamped row still works. It re-imports each file before writing and writes nothing unless the rows are otherwise identical. A row it cannot write into (one written on a single line) is skipped and named, with the lines to add by hand, and the rest are stamped.
- **The CI check in §4.3 protects the gap.** A row's effective slug is frozen from the moment it is on `main`, stamped or not: a PR that would change it fails and names the fix (`npm run stamp:moments`, or the alias line).
- What still fails a PR: a duplicate or malformed explicit slug on a row that is not new, and removing or renaming a published slug without a ledger entry. Both are deliberate acts. The prompts and `_example.mjs` now ask for a slug, but nothing depends on them. Known limit: two PRs that each add the same explicit slug are each green, and `validate:content` then fails on `main`; the remedy is to change the slug of the row that merged second.

**The stamper also writes `publishedOn`.** #7650 made `publishedOn` (the UTC day a moment went live) required on newer moments and relied on a prompt line to get it written. A row that is new compared with the base and has none gets today's date, unless its event is still to come (the validator rejects a publish day before the event). Rows the base already has are never dated. Both PRs changed the content schema and each took fingerprint 7; merged, it is 8. Story pages use `publishedOn` as `datePublished` and sitemap `lastmod` (§6.4).

### 3.5 Everything keyed on a slug or id, and what 2a did to each

Found by two sweeps of `scripts/`, `apps/`, `packages/`, `supabase/`, `.github/`, `social/`, `docs/` and the agent prompts (2026-12-12; the second after review found two misses). The backfill gave 408 rows a slug they did not have, so anything keyed on `slug ?? <something from the title>` would change key for those rows. One frozen map, `scripts/lib/moment-legacy-keys.mjs` (`slug → the keys that row had before`), serves the stores that cannot be rewritten. It is read only for a slug a row carries itself, or one it used to carry (a ledger alias), so renaming such a slug moves no key. **A row with no slug of its own gets nothing that belongs to a stored story:** the slug the rule would give it can equal an older story's (a long headline is cut at its first clause), so it is exempt under no list, and tidewatch and the content engine file it under the slug the whole tree gives it, which no other story has.

| Consumer | Key before | After 2a |
|---|---|---|
| `scripts/lib/sourcing-gate.mjs` `momentKey`; `SINGLE_OUTLET_LEGACY` (19 entries) | `file#(slug ?? slugify(title))` | `file#slug`, from the slug the row carries; a row with none has no key and no exemption (`exemptedBy`, tested for every list). 7 keys rewritten by script from the snapshot; the other 12 were already equal |
| `scripts/lib/rumor-redlines.mjs` `PROSE_REDLINE_LEGACY` (9 entries) | same `momentKey` | No key changed. **Added the "matches no moment" error this list lacked**, so a stale redline exemption cannot sit unnoticed |
| `scripts/lib/moment-media-gate.mjs` (`MEDIA_LEGACY` is empty) | `file#(slug ?? slugify(title))` | the same `momentKey` |
| `scripts/tidewatch/adapters/files.mjs` → `watch_item.item_key`, `story_id`, `source_ref` (in the database) | `moment:<era>:(slug ?? slugify(title))` | Frozen key for the 408 (through any later rename), slug for the rest. Without it, renamed moments would be inserted as new watch items. `collect.mjs` passes each row's name from the whole tree |
| `scripts/content-engine/lib/corpus.mjs` key → `finding.mjs` fingerprints in filed issues, `photo-marker.mjs` comments on #762, `docs/audits/engine/agent-review-ledger.json` | `slug ?? "era\|year\|month\|title"` | Frozen key for the 408, slug for the rest. Without it, open findings are re-filed and reviewed rows reviewed again |
| `scripts/era-date-audit.test.ts` (two exceptions listed by headline), `apps/web/lib/longlive/content.test.ts` artwork allowlist (one entry an id), `scripts/lib/sourcing-gate.test.ts`, `scripts/tidewatch/adapters.test.ts` | `slug ?? title`, `slug ?? id` | Entries are slugs; tests rewritten |
| `apps/web/lib/longlive/era-page-moments.ts` `LEADS_ITS_DAY` | slug | Unchanged: all three rows already had slugs |
| `apps/worker/src/extract/context-loader.ts` | only moments that have a slug | No code change. 4 more current-era rows qualify (177 → 181); it keeps at most 3 candidates, so the model's input does not grow |
| `scripts/social/lib/site-item-reference.mjs` | understood `?item=vault-…` only | Resolves `?item=` and `/story/` by id, slug or alias (§9) |
| `getContentItemByIdOrSlug` (web, `reader-snapshot/queries.ts`, the mobile shim) | id, then slug | Adds the alias step (`ContentItem.aliases`; schema fingerprint 8) |
| `scripts/validate-content.mjs`, `scripts/sync-longlive-content.mjs` | no moment slug checks; slug copied if present | The rules of §3.2 and §4.3; every moment is emitted with its effective slug and aliases |
| Prompts and templates: `docs/agents/runner-prompts/vault-lanes/1-content-shift.md`, `docs/agents/content-shift.md`, `supabase/seed/content/_example.mjs`, `docs/content-ops/depth-push.md` | no slug instruction | Ask for one; nothing depends on them |

**Proof, as tests that stay.** `scripts/story-names.before.json` was taken with main's code and seed before any slug was written: every moment's id, tidewatch key and content-engine key, the moment behind every exemption-list entry and every review-ledger key, and what every `?item=` link in `social/` and the On This Day pool opened. `scripts/story-names.test.ts` and `apps/web/lib/longlive/story-links.test.ts` assert against it: every id still opens its own story, every stored key is unchanged, each list exempts only moments it exempted before, every review key still belongs to its moment, every link opens what it opened. They are written to stay true as headlines change.

Keyed on the id and so untouched by the backfill, but protected from now on by §4.3: the 974 `relatedIds` references, ids in `tracks` and `era-secrets` seeds, the On This Day pool, posted social links, the merch matcher, `knowledge-rows.mjs`, search fixtures, `ll-progress-v1`. Three places rebuild an id from a headline besides `moment-ids.mjs` (`merch-engine/demotion-source-scan.mjs`, `content-engine/checkers/crosslink-opportunity.mjs`, `validate-content.mjs`'s `validMomentIds`); they are unchanged.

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

- `aliases`: `old name → live slug`. An old name is a pre-backfill id, or a slug that was renamed or merged away. (One of the 408 with frozen keys cannot be merged into a story that already existed: keep both rows or use `gone`.) Served as a 308 from `/story/<old name>`; resolved by `?item=`.
- `gone`: `slug → { on, reason, era? }` for a story withdrawn for good. Served as a 410 page that says so, with the date and the reason, and links to its era page when the entry names one (`era` must be an era id). The page is not a route: `apps/web/proxy.ts` answers the address itself, status and whole HTML document (`apps/web/lib/longlive/story-gone-page.ts`), reading the withdrawn names from a small generated module (§7). As first shipped it was a route the proxy rewrote to with a 410; on Vercel that was served as the platform's own "GONE" error page (`docs/decisions.md` 2026-12-13, second entry).

**Rules checked on the ledger alone** (in `validate:content`, so in the required `build` check on content-only and code PRs alike):

- A retired name (any key of `aliases` or `gone`) is never a live slug. **A retired slug can never be reused.**
- **A live id never equals a retired name**, unless the name is an alias of that same moment (true of all 833 on the day they were written). Ids are looked up before aliases, so a new row whose headline rebuilds a retired id would take over the old link; the fix is a different headline.
- Every alias points at a live slug. No chains: retiring a slug means repointing the aliases that led to it (the stamper does). No retired name is a video slug.

**Rules checked against the base** (`check:story-urls`, same job), loading the base's seed and ledger beside the PR's:

- **Every slug and every id** the base published still opens its story in the PR (live, or an alias), or is `gone`. An id and a slug that named one story never come to name two.
- An alias is never removed or re-pointed at a different story, and `gone` stays gone. `gone` withdraws a story: it is refused for a name whose story another of its names still opens (that name is an alias).
- The base is exact. A pull request is checked out as its merge with `main`, so the base is that merge's first parent, not `main`'s live tip (a story `main` gained meanwhile would read as dropped). On a push to `main` it is the commit the push replaced, which catches two PRs that were each valid alone. Run by hand, it is where the branch left `main`.
- A row with no slug counts as published under the rule's slug only once the base has the ledger: before 2a, `main` published no such slug. If the base cannot be read the check exits 2; it has no skip path.

So a story can be renamed (add an alias), merged into another (add an alias) or withdrawn (add `gone`), each in the PR that does it, and never by accident.

### 4.4 Near-identical moments: one page per story

The vault often holds two or three write-ups of one event: an album's release as a timeline milestone and again as a feature, an awards night and the dress worn to it. A list generated on 2026-12-12 has 118 pairs at most three days apart that share a day or much of their wording: 12 that read as the same story, 84 same-day pairs with overlapping text, 22 same-day pairs that are both notable or better. Left alone, the first group would become competing pages for one search.

- A moment can name the story that covers it: `coveredBy: '<slug>'` on its seed row. The target must be a live slug, not the row itself, and not itself covered (`scripts/lib/covered-by.mjs`, in `validate:content`).
- A covered moment has no page of its own. `/story/<its slug>` answers 308 to the covering story, at the section that prints it (`/story/<cover>#<its slug>`); it is not in the sitemap; lists show the covering story only. The covering story's page prints the covered moments in full under "More from this story", with their sources, so nothing is lost and the one page is the richer for it.
- Nothing is deleted. In the reader the covered moment is still its own card and `?item=<its slug>` still opens it. If `coveredBy` is later removed, the redirect becomes a page again. No state is a 404.
- **The editorial pass (2026-12-13).** Of the 12 likely-same pairs, four are marked: the Rascal Flatts diary entry, "marjorie" for her grandmother, Travis on the record in WSJ. Magazine, and the Schiaparelli gown at the 2024 Grammys. The other eight are deliberately left as two stories: each half tells a different part (an album and its cover shoot, a show and the outfit worn to it). Every same-day pair of milestone or defining moments is left too, the timeline entry and the feature each being linked from different places. Two are worth an editor's second look: `tloas-debut-chart` with `showgirl-four-million-week`, and `tloas-album` with `showgirl-release-day`. Two write-ups that disagreed on a fact were corrected against their sources in a content PR of their own. The content engine's `duplicate-content` checker goes on filing "consider merging" tickets; it never fails a build.
- Era pages apply the simplest form of this, one moment per calendar day (§5.1), and honour `coveredBy` in both of their lists.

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
  - Each has its date (`<time datetime>`), headline and summary. A sub-confirmed moment carries "Unconfirmed" or "Debunked" (`docs/decisions.md` 2026-07-19). Headlines link to `/story/<slug>`.
- The track guide: every song with its sourced one-line note, numbered as on the album. Where the album's numbering has a track with no guide row (Fearless 16 and Red 20, alternate takes on the Taylor's Version albums), the page says so, so the count and the last number never disagree unexplained.
- "All N stories of the <era> era": every story of the era, oldest first, each a date and a headline linking to its page (`EraStories`), with the same "Unconfirmed" or "Debunked" beside a sub-confirmed one. This is the crawl path to every story. Then the era before and after, and a grid of all twelve eras.
- The shared site footer, with the fan-site disclaimer and legal links.
- Not shown: `era.lyric`. An indexed text page stays on the cautious side of the lyrics rule (`docs/decisions.md` 2026-07-09).

### 5.2 Story page (built)

- Headline as `<h1>`, date, era (linked to `/era/<id>`), byline persona, tags. The title tag is the headline with the year, and "Taylor Swift" when the headline does not already say "Taylor".
- **A sub-confirmed story is labelled wherever its headline is printed, not only in its own body.** A result list, a shared link and a list row are read without the page. The words come from one module (`packages/experience/src/confidence-copy.ts`). First in the `<title>`, `og:title`, `twitter:title`, JSON-LD `headline` and breadcrumb: "Unconfirmed: " or "Debunked: ". First in the three descriptions and the JSON-LD `description`: the full label ("Reported — not confirmed."), so truncation cannot drop it. Beside the headline in the era list, the previous and next cards and "Keep reading": the `Qualifier` chip. `labels.test.tsx` walks every such story and every one of these places.
- Summary and the full body. The "Reported — not confirmed" / "Rumor — unconfirmed" / "Debunked" banner for a sub-confirmed moment, naming the first source's outlet, and "What's rumored" kept separate from the confirmed text, exactly as `MomentDetail` does. Sources as a list of links to the publishers.
- Media: the moment's own photos with credit lines where known, each with alt text; the official video as the existing click-to-play facade, with a plain link to the video inside `<noscript>`, since the facade needs a script. A moment whose only image is the era-art stand-in shows no photo block.
- "More from this story": the moments it covers (§4.4).
- Related stories (resolved `relatedIds`, thread membership), the previous and next story in the era by date, and the era page.
- A button to open the same moment in the experience: `/?item=<slug>`. Not shown, and still in the reader: the embedded social post, shop links and clue cards. Each loads a third party or needs the reader around it. A story built on an Instagram post links to the post instead. Since 2026-12-24 a story page can carry shop links of its own, as plain links that load nothing and need no reader: built and switched off (`STORY_SHOP_ENABLED`, `docs/specs/2026-12-24-affiliate.md`).

## 6. Search and sharing plumbing

### 6.1 Canonicals

Every findable page has a self-referencing canonical. Query links (`/?era=`, `/?item=`) keep `/` as their canonical: they serve the reader shell, which is not a duplicate of the page.

### 6.2 Structured data

One JSON-LD block per page, from authored data only, through the single `JsonLd` component (the reviewed sink in `apps/web/lib/no-html-sink.test.ts`), with the request nonce.

Era page: `CollectionPage` (`about` a `MusicAlbum` by Taylor Swift, `isPartOf` the `WebSite`) and a `BreadcrumbList`. Story page: `Article` with `headline` (labelled per §5.2), `datePublished` and `dateModified` only when the moment has a `publishedOn` (the event date is not a publication date), `image` when an established moment has a real photo, `author` as the Long Live `Organization`, `isPartOf` and a `BreadcrumbList`. No `NewsArticle`, no ratings. Blank Spaces (2026-12-23): `CollectionPage`, `about` Taylor Swift as a `Person`, and the `BreadcrumbList` the page prints; nobody on the timeline is listed as a person. Site-wide, from the root layout: `WebSite` and `Organization`, whose `sameAs` is the footer's own social links (`SITE_JSON_LD` in `lib/longlive/home-meta.ts`).

### 6.3 Share images

The era page uses the existing 1200×630 card at `/api/og?era=<id>` (allowed in `robots.txt`, cached a day at the CDN). A story page uses the moment's own real photo when it has one, else `/api/og?item=<slug>`: the same resolver as the `?item=` unfurl, so words and picture cannot disagree. A sub-confirmed story always uses the card, never its photo: a photo passes for proof, and the card carries the label as a stamp (`OgCardCopy.stamp`). The `?item=` unfurl of the same story is labelled the same way. The card sizes a headline by its length (`ogCardLayout`); a feature's name is set as before.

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

Nothing redirects. `/?era=<id>` opens the reader on that era; `/?item=<id, slug or alias>` opens that moment; live `?item=<uuid>` behaves as before. Links already shared, push notifications and posted social links are untouched, and after 2a an old id keeps working through a headline edit (§3.3). Since 2b the preview of a `?item=` link names the moment by its slug (`og:url` is `/?item=<slug>`, the card `/api/og?item=<slug>`), whichever name the link used. It does not point at the story page: the link opens the reader, and the preview says so.

## 7. Rendering, caching, build time, cost

- **Rendered per request, like every page on the site.** The CSP uses a per-request nonce (`apps/web/proxy.ts`, `docs/decisions.md` 2026-09-02) and the root layout reads it with `headers()`, so no page here can be static HTML. Production confirms it: `/support` is served `private, no-store`.
- **No I/O in the render.** Era and story pages read baked seed data already in the server bundle. No database, no network, no model call.
- **Build time: unchanged.** No page is prerendered; 12 or 850 pages cost the same build. Unknown ids are 404s at the router (`dynamicParams = false` with `generateStaticParams` over the known ids). For stories the known names are every slug, id, alias and withdrawn name (about 1,690): the page answers a slug, and `permanentRedirect`s any other name to it. A withdrawn name renders the "no longer here" page and the proxy rewrites the response to 410, since a page cannot set that status itself. (Superseded the same day: the withdrawn names are no longer known names of the route, and the proxy sends the 410 and the notice itself, §4.3. A rewrite with a 410 is not rendered on Vercel.) The proxy reads the names from `story-ledger.generated.ts`, written by `sync:content` from the ledger, so it never loads the vault. It decodes the path first, so a withdrawn name written with percent-escapes is still a 410, and it answers a malformed escape (`/story/%`, `/era/%`) with the not-found page and a 404: the router throws on one, which was a 500.
- **Measured on a local production build (2026-12-12):** an era page is about 145 KB of HTML, rendered in 15–20 ms, with about 210 KB of JavaScript. The homepage is 734 KB of HTML and about 2.3 MB of JavaScript. With 2b (2026-12-13): a story page averages 52 KB of HTML; an era page with its full story list is about 205 KB for a 98-story era; the build lists 1,693 routes in 1.4 s and takes the same 19 s. Measured again on 2026-12-23: beyond the framework's own 436 KB, a story page loaded 368 KB of client JavaScript, 337 KB of it the root layout's (the reader's baked data and zod, reached through package barrels). With the barrel imports narrowed it is 64 KB, and `check:budget:bundle` holds every page but the reader to 150 KB.
- **Requests per view.** One function invocation for the page. The page's own links do not prefetch (`prefetch={false}` on all of them): every route is dynamic, so each prefetch would be another invocation for a visitor who may never click. A reader who scrolls to the foot triggers the shared footer's prefetch of the two legal pages (4 small requests, measured), as on every other page of the site. A crawler triggers none.
- **Cost.** If a crawler fetched all ~850 pages every day, that adds about 25,000 invocations a month to today's roughly 45,000. A human view costs 1, or 5 if they reach the footer. The plan's allowance is not written down in `docs/deploy.md`; check the Vercel usage page before 2b ships. Share images are CDN-cached for a day.
- **Considered and not done: caching or static generation.** Every view is one function call, served `private, no-store`. What would have to change to cache these pages: (1) the nonce. `proxy.ts` mints one per request and puts it in the CSP header; the root layout reads it with `headers()` and so does `JsonLd`, which makes every route dynamic, and a cached page would carry a stale nonce that the next response's header no longer allows. These routes would need a policy with no nonce: hashes of their inline scripts (the JSON-LD block and the framework's own) or script files only with integrity attributes. (2) A layout for `/era` and `/story` that does not call `headers()`, and a proxy that sends those paths the nonce-free header. (3) Then `generateStaticParams` already lists every name, so the pages can be prerendered or revalidated on a timer, and the redirects and the 410 stay where they are. That reverses a settled security decision (`docs/decisions.md` 2026-09-02) for a speed gain nobody has measured a need for; it needs its own entry there first.

## 8. The mobile app

The app is a shell around the shared reader; it does not load `www.longlivets.com` pages.

- Today no `apple-app-site-association` or `assetlinks.json` is served, so no web link opens the app. The app's link resolver hands any site path it does not know to the system browser (`apps/mobile/lib/destination-resolver.ts`). `/era/red` tapped inside the app opens the web page.
- Slice 1 adds no `/era/` link to the shared UI. Since 2b the share button shares `/story/<slug>` for a curated moment, from the app too (`buildShareUrl`): it is the address a recipient can open. A live news item, which has no slug, keeps `?item=<uuid>`.
- **Before universal links ship** (`docs/one-ui/x4-universal-links.md`): the Android intent filter claims every path. Map `/era/<id>` → `/?era=<id>` and `/story/<slug>` → `/?item=<slug>` in the resolver (the reader already resolves both), or leave those paths out of the filter.

## 9. Social posts

Posts can only link to the homepage or a `?item=` link today.

- **First, in 2a: the fact reference must understand the new links.** The social judge checks a caption against the site's own text for the linked moment, found by `scripts/social/lib/site-item-reference.mjs`. It recognises only `?item=vault-…` and returns empty text for anything else, so a caption linking a slug or a `/story/` address would be judged with no reference at all. 2a teaches it `?item=<id, slug or alias>` and `/story/<slug or alias>`, with tests for each form, and adds `siteItemReference`, which says what a link leads to: `found`, `live` (a news uuid), `unknown` or `none`. What to do with `unknown` (fail the draft in `check-drafts`, or tell the judge) changes a gate on posting, so 2a leaves the judge's prompt as it is and the social desk decides. No send path, queue file or approval is touched.
- Only after that may a post link to `https://www.longlivets.com/story/<slug>`. The slug is on the seed row, so a plain-node script builds the link without importing app code. Since 2b `scripts/social/new-on-site.mjs` reads the row's slug instead of predicting an id: each feed row carries `slug`, `deepLink` (`/?item=<slug>`, the form the drafters and `validate:social` accept today) and `storyLink` (the story page), which nothing reads until the desk's rule below lands.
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

Slice 2a, all met:

- [x] The list was read (§3.2); every moment has a unique, well-formed slug literal in the seed; `storySlug` has a test for each step.
- [x] Every consumer in §3.5 is migrated, with the before/after tests: exemptions, review keys, tidewatch keys, content-engine keys and posted links are unchanged.
- [x] The ledger holds all 833 pre-backfill ids; a name the ledger retired opens its moment through the reader's lookup (tests on the snapshot queries and on a seed tree).
- [x] `check:story-urls` fails a change that drops or reuses a published slug **or strands a published id**, and passes one that adds a row with no slug.
- [x] The stamper runs in the vault publish job, skips claimed eras, dates new rows and loads under plain node; a run with nothing to stamp changes no file. `site-item-reference` resolves id, slug, alias and `/story/` links.

Slice 2b (#6306), all met:

- [x] The editorial pass of §4.4 is done.
- [x] Era pages list every story in the era; story pages link to neighbours, related stories and the era. `/story/<slug>` renders every curated moment per §5.2 (829 pages; 4 more are covered); an alias 308s; a covered moment 308s to its story; `gone` is a 410; unknown slugs 404. Swept over HTTP on a production build, the 410 with rehearsal entries that are not committed.
- [x] Titles and descriptions are unique across all era and story pages; the sitemap count equals eras + indexable stories + the fixed pages (12 + 817 + 3; 12 stories sit under the §4.1 floor, and the suite prints the count).
- [x] A sub-confirmed story is labelled in every place of §5.2, in its share card and in its `?item=` unfurl (4 stories today; checked in a browser at both widths, and over every story in the suite).
- [x] Share and unfurl write the slug; an existing `?item=` link still opens the same moment, checked in a browser at phone and desktop widths. (The reader never writes the address bar: it reads `?item=` once and clears it.)

## 12. Files

**Slice 2b.** The route is `apps/web/app/story/[slug]/page.tsx`; `apps/web/lib/longlive/story.ts` decides what each name answers (`findStory`) and builds the page's meta, model and structured data. Markup: `components/findable/` `StoryPage`, `StoryBody`, `EraStories`, `shared`; the withdrawn notice is `apps/web/lib/longlive/story-gone-page.ts`, sent by the proxy. Labels: `packages/experience/src/confidence-copy.ts`, `og-card.tsx` (the stamp). Seed to page: `scripts/lib/covered-by.mjs`, `sync-longlive-content.mjs` (`coveredBy`, `story-ledger.generated.ts`), `apps/web/proxy.ts` (410). Link writers: `packages/experience/src/share-copy.ts`, `apps/web/lib/longlive/share-target.ts`, `scripts/social/new-on-site.mjs`.

**Slice 1.** The route is `apps/web/app/era/[eraId]/page.tsx`. `apps/web/lib/longlive/findable.ts` says which pages exist and what they are called, `era-page-moments.ts` picks the moments, `findable-paths.ts` holds the URL shapes for client code. The markup is in `apps/web/components/findable/` (`EraPage`, `EraIndex`, `JsonLd`, `HomeFooter`). Also touched: `apps/web/app/sitemap.ts`, `packages/ui/src/reader/legal/SiteFooter.tsx` (an optional `children` row; the app passes none), `apps/web/components/longlive/LongLive.tsx` (the footer slot), and `packages/experience/src/eras.ts` with its frozen parity copy (the evermore intro's damaged dash, repaired). `MAP.md` lists them.

**Slice 2a.** Names: `scripts/lib/story-slug.mjs` (the rule), `seed-moments.mjs` (loads a seed tree with every name), `story-ledger-rules.mjs` (the rules of §3.2 and §4.3), `seed-at-ref.mjs`, `seed-row-writer.mjs`. Entry points: `scripts/check-story-urls.mjs`, `scripts/stamp-moments.mjs`. Data: `supabase/seed/story-ledger.mjs`, `scripts/lib/moment-legacy-keys.mjs`, `scripts/story-names.before.json`.

## 13. Not in these slices

- Pages for threads, songs, theories or track guides. Same pattern later; each needs its own content review.
- An RSS feed, generic share metadata on `?lens=threads` (assessment Finding 12), and making moment ids independent of the headline (§3.3).
- Moving the homepage off "load everything". Era and story pages make it possible; it is its own project.
- Any change to the landing page design, the reader's navigation, or the CSP.
