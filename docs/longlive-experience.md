# The LongLive Experience Layer

Owner: Engineering. This is the source of truth for the **shipped front-end
experience** — the interactive era/threads reader that renders at `/`. Read it
before touching anything under `packages/ui/src/reader/**`,
`apps/web/components/longlive/**` or `apps/web/lib/longlive/**`.

> **Why this doc exists.** `docs/architecture.md` describes the *intended*
> Supabase-backed two-tier Vault. The experience currently shipped on the web
> is a **self-contained, statically-authored layer** that lives entirely
> in-repo under `lib/longlive/`. It does **not** read from Supabase, the
> two-tier serving path, or `lib/vault.ts`. Any AI working on the site will
> spend its time here, so this layer gets its own manual. When the two
> converge (data moving to Supabase), update both docs in the same change.

---

**Where the code lives now (One UI, 2026-10-03).** Most of the reader UI moved
from `apps/web/components/longlive/**` and `apps/web/lib/longlive/**` into
`packages/ui/src/reader/<slice>/` (slices: `era`, `store`, `lib`, `shell`,
`moment`, `threads`, `tracks`, `search`, `merch`, `community`, `clown`,
`settings`, `legal`). Components are `reader/<slice>/X.tsx`; non-component
modules are `reader/<slice>/lib/X.ts`. The per-slice file lists, what stayed in
`apps/web`, and the logged size debt are in `packages/ui/READER-MOVE.md`. The
directory map in §2 still names the original files; look them up in the package.

- **Shim convention.** Where something outside the moved set still imports an
  old path, that path is a one-line `export * from '@swift2/ui/reader/…'`
  shim (kept until WP2.13). New code imports
  `@swift2/ui/reader/<slice>/…` directly, never the shim. Subpath exports are
  declared in `packages/ui/package.json`.
- **Host adapter seam.** `packages/ui` never imports `next/*` or
  `react-native*`; anything host-specific goes through `useHost()`
  (`packages/ui/HOST-ADAPTER.md`). The web has two adapters in
  `apps/web/lib/host-adapter.tsx`: `createWebAdapter` is the base (also spread
  by the app's DOM host later) and `createWebRootAdapter` is the Next root's
  adapter, adding affiliate ids and browser web push. Every tree that mounts
  `AppProvider` needs a `HostProvider`.
- **Parity-gate rule.** The website is the reference (decisions.md,
  2026-10-02). `parity-gate` is a required check on main (since 2026-10-03):
  every PR's CI renders the website (side a) and the shared UI as mounted by
  the app's DOM entry (side b) and fails if screenshots or requested external
  images differ (`docs/one-ui/parity.md`, `e2e/parity`). On-device screenshot
  comparison (decisions.md Gate 1) comes after the app mounts the shared UI
  (post-G0).

---

**Photo previews (2026-09-15):** Compact moment cards keep their short date/title
body, but any unsuppressed authored photo appears above it in a full-width 16:10
frame. Article length and later arrivals must not shrink that photo to an icon.
Image-free compact rows, media/hero scoring, and video-image suppression are unchanged.

**Reader snapshot provider (One UI WP2.2-B):** `components/longlive/LongLive.tsx` mounts `WebReaderSnapshotProvider` (`lib/longlive/reader-snapshot-provider.tsx`) outermost, around `AppProvider`. It builds one CORE-only `ReaderSnapshot` per instance with `fromBakedCore(bakedModules())` (merch and songMoods attach later, in the merch chunk, via `ReaderExtensionsProvider`); `useReader()` from `@swift2/ui` exposes pure accessors over it (`createReaderQueries`). The search index is the snapshot's own `domains.searchIndex`; the web has no index builder of its own. The synchronous module accessors still serve every other caller until WP2.2-C moves them.

## 1. The one-paragraph mental model

The app is a single client-rendered experience (`app/page.tsx` → `<LongLive/>`)
with **two modes**. (Beside it, each era has a plain server-rendered page at
`/era/<id>` for search and sharing; see §7b. Those pages link into the
experience and are not part of it.)

- **Era mode** (`mode: 'era'`) — a vertical, immersive scroll through the 12
  eras (`debut` → `tloas`). Each era re-skins the entire UI via CSS variables.
  This is the "timeline" the `docs/architecture.md` scrubber concept feeds.
  It is also the site's front door (R1, PLAN.md 2026-08-14, correcting #684):
  every fresh load starts here, on the current era, with `LandingMasthead`
  (wordmark, tagline, rotating gloss line) mounted once above the first era
  section — it scrolls away as the reader goes back in time and collapses
  into the sticky `TopBar` above it. There is no separate landing page or
  `landing` mode; deep links (`?item=`/`?lens=`/`?era=`, routed by
  `lib/longlive/deepLink.ts`) retarget the stream, and `goHome` (the wordmark)
  returns to the current era at the top, not a separate home screen.
  `?item=<live news uuid>` is resolved in a second step: the store reads
  `?item=` once on mount (vault id, then video slug) and leaves the URL alone
  when neither matches; when the live feed first arrives,
  `useEraCurrentFeed` (`packages/ui/src/reader/lib/use-era-current-feed.ts`)
  opens the live item whose id matches, cleaning the URL through the same
  `stripDeepLinkParams` (`lib/deep-link-url.ts`) the vault path uses. An id in
  neither place opens nothing, quietly. The reader itself shows no share
  affordance on a live item's sheet, so it does not yet produce such links.
- **Threads mode** (`mode: 'threads'`) — a cross-era "vault" that reads one
  narrative *through-line* across her whole career (love story, fashion,
  re-recordings, etc.), laid on a shared 2006→now axis. Threads mode uses a
  fixed gold-on-charcoal palette (`VAULT_THEME`) to signal you've stepped out
  of the eras.

Everything else (the Clue Web mini-app, the Crossings overlay, media embeds,
moment detail) hangs off those two modes. Navigation state lives in one store
(`lib/longlive/store.tsx`); content lives in typed data modules
(`lib/longlive/*.ts`); presentation is a flat set of components
(`components/longlive/*.tsx`).

---

## 2. Directory map

Pre-move layout: files listed under `components/longlive/` and the logic modules
under `lib/longlive/` that moved now live in `packages/ui/src/reader/` (see the
note at the top); data modules (`eras`, `content`, `lenses`, `*.generated.ts`)
stay in `apps/web/lib/longlive/`.

```
apps/web/
  app/page.tsx                     mounts <LongLive/> (the whole experience)
  components/longlive/
    LongLive.tsx                   app shell: reads mode, applies theme vars, routes to a mode
    LandingMasthead.tsx            wordmark + tagline + rotating gloss; mounted once by EraStream
    EraGrid.tsx                    the twelve-era tile grid (shared: EraSelector overlay only)
    TopBar.tsx / EraSelector.tsx   era jump UI (TopBar always renders, sticky above the masthead)
    TimelineScrubber.tsx           the morph-on-grab era scrubber (era mode)
    EraStream.tsx                  the vertical era-by-era scroll (era mode); mounts LandingMasthead
                                    once above the sequence, then FilterBar once
    FilterBar.tsx                  the one global sticky six-chip filter row (§5.8)
    EraSection.tsx                 one era: hero + lyric + TrackGuideBar + moment grid + PIVOT strip
    EraSecretCard.tsx              the Era Secret card (#688): one sourced obscure fact per era entry
    ThisWeekNews.tsx               pinned, expandable "This week's news" row under the current era's hero (owner 2026-11-03): the last 7 days of live items (`thisWeekNewsItems`), All filter only; rows open CurrentItemDetail. A rumor wears the `Qualifier` chip, in the words its detail uses; `reported` and `confirmed` wear none; `debunked` and `faded` are labelled too (`currentItemRowLabel`, owner 2026-12-13). Those items and the egg doorway cards no longer merge into the stream (`streamExtraEntries`, both merge sites); eggs stay in Threads' "Theories & eggs" lens. When a filter chip hides the strip (`isWeekNewsPinned`), its items stream as cards again. Search lists the current era's live items under "News" (`currentItemSearchDocs`, merged into the baked index at runtime by `search/use-live-search.ts`; picking one opens CurrentItemDetail from SearchOverlay)
    MomentDetail.tsx               immersive single-moment view (opened from a grid card)
    MomentVideo.tsx                click-to-play YouTube embed (per moment; also used by TrackGuide
                                   for paired track videos)
    TrackGuideBar.tsx              full-width "Track guide" entry pill directly under the era's
                                   quoted lyric — same slot, styling and play button the retired
                                   Spotify player used (decision 2, docs/decisions.md 2026-08-13);
                                   opens TrackGuide
    TrackGuide.tsx                 per-album song track guide overlay; songs paired to an official
                                   video (lib/longlive/track-video.ts) play inline via MomentVideo
    TrackDetail.tsx / OverlayNav.tsx   per-song dossier + shared sticky overlay navigation
    TheoryGuide.tsx                per-era theories/easter-eggs overlay; still functional but no
                                   longer opened from the era hero (the three-pill guide row is
                                   gone) — PR3 reaches it via timeline egg doorway cards
                                   Live theory cards (LiveTheoryCard) require a valid evidence image
                                   (live_theory.image_url); imageless theories are never served.
                                   Owner call (2026-10-29): corpus-promoted (Reddit/Facebook)
                                   theories and the 8 pre-existing legacy theories stay hidden
                                   until a current_item evidence image exists for them — there
                                   is deliberately no default stock image. A held theory adopts
                                   its evidence image in the worker's held-theory pass, which
                                   also emits its one-time easter_egg event.
    ThreadsMode.tsx                threads gallery + immersive thread detail + routing
    ThreadsTimeline.tsx            the shared career-axis rail used by every thread
    ClueWeb.tsx                    the Easter-egg mini-app (home / trail / explore views)
    Crossings.tsx                  two-thread intersection overlay
    ShareSheet.tsx / SiteFooter.tsx    SiteFooter also carries the /privacy + /terms links (#800)
    LegalDocument.tsx              renders a LegalDoc as semantic markup (the /privacy + /terms routes)
  lib/longlive/
    types.ts                       ALL shared types (Era, ContentItem, threads, motifs, crossings…)
    eras.ts                        the 12 ERAS (data) + getEra() + per-era media
    content.ts                     per-era moments (ContentItem[]) + getters
    tracks.ts                      per-album track guide (TrackNote[]) getter
    tracks.generated.ts            generated by scripts/sync-longlive-tracks.mjs (§9)
    theories.ts                    per-era theories/eggs (TheoryNote[]) getter
    theories.generated.ts          generated by scripts/sync-longlive-theories.mjs (§9)
    videos.ts                      per-era videos (VideoNote[]) getters + kind labels +
                                   eraVideoFeed() (everything watchable, de-duped)
    videos.generated.ts            generated by scripts/sync-longlive-videos.mjs (§9)
    track-video.ts                 trackVideoFor(): pairs a track-guide song to its official video
                                   by exact-match title (VideoNote.relatedSongs, falling back to
                                   the video's own title) — pure, no fuzzy matching; consumed by
                                   TrackGuide (see §8)
    era-feed.ts                    PURE selection rules for the era feed (which moments +
                                   which videos the global filter shows, how they merge into
                                   one newest-first feed, and the zero-match empty-state copy).
                                   EraSection renders this; it never decides it — vitest
                                   runs in `node` with no component tests, so logic left
                                   in the component is untestable by construction.
    filters.ts                     FilterId (5 ContentTags + Videos, exactly 6), ALL_FILTERS,
                                   filterMatches()/filtersForEntry() — pure, tested (§5.8)
    anchor-date.ts                 resolveAnchor(): sort position for a feed entry, including
                                   undated ones (era-scatter) — pure, tested (§5.8)
    video-affordance.ts            PURE rules for which video a MOMENT surface shows:
                                   feedVideoFor(), detailVideoFor(), footnoteVideoSources().
                                   (watchAffordance/displayHost lived here until 2026-08-13;
                                   removed with the no-embed card state — see §7)
    era-secrets.ts                 per-era Era Secret pool getter + daily rotation + deeper-link resolver
    era-secrets.generated.ts       generated by scripts/sync-longlive-era-secrets.mjs (§9)
    on-this-day-ledger.generated.ts generated by scripts/sync-longlive-on-this-day.mjs (tour nights and releases by date)
    lenses.ts                      threads, thread points, easter eggs, motifs, clue pairs, crossings
    tags.ts                        content tag metadata
    theme.ts                       EraTheme -> CSS custom properties (the re-skin pipeline)
    legal.ts                       privacy policy + terms COPY and facts (#800). DRAFT, counsel-review-
                                   required. **Any change to what the site collects updates this in the
                                   SAME change** — the old policy went stale three times over.
    store.tsx                      the single React context store (state + actions)
```

Rule of thumb: **data and pure logic go in `lib/longlive/`; components stay
thin.** This mirrors the repo-wide `shared/core` vs. view-layer boundary in
`docs/architecture.md`.

---

## 3. Core data model (all in `types.ts`)

### Era (`eras.ts` holds the 12 instances)
```ts
EraId = 'debut'|'fearless'|'speak-now'|'red'|'1989'|'reputation'
      | 'lover'|'folklore'|'evermore'|'midnights'|'ttpd'|'tloas'
Era = { id, name, shortName, years, album, intro, lyric?, image,
        theme: EraTheme, isCurrent?, media?: EraMedia }
```
`theme` is what re-skins the UI (see §6). `media` is Spotify album metadata —
the field and its `EraMedia` type still exist on the data model, but as of
2026-08-13 no component renders it: the era's Spotify player was removed and
Track guide took its slot (decision 2, `docs/decisions.md` —
Joey: "people don't want to listen to Spotify on our app — they can open a
new tab for that"). See §5.5 and §7.

### ContentItem — a "moment" within an era (`content.ts`)
```ts
ContentItem = { id, eraId, date (YYYY-MM-DD), title, blurb, tags: ContentTag[],
                images: ImageRef[], hiddenClue?, video?: MomentVideo }
ContentTag = 'Music'|'Fashion'|'Tour'|'Relationship'|'Lore'
```
Authoring order doesn't matter — the UI sorts chronologically. `images`
defaults to the era art if omitted (see `build()` in `content.ts`). Each
`ImageRef` may carry `focalPoint` (a CSS `object-position`, such as
`'50% 25%'`). Every surface that cover-crops an `ImageRef` must apply
`focalPointOf(image)`; reducing the ref to its URL drops the authored crop.
Unset focal points deliberately remain centered. Full-photo `object-contain`
viewers do not apply focal positioning because they do not crop.

### Threads / lenses (`lenses.ts`)
```ts
LensId = 'love-story'|'fashion'|'taylors-version'|'easter-eggs'
       | 'hidden-clues'|'the-proposal'
THREADS: ThreadMeta[]   // gallery cards (title, blurb, icon, accent)
ThreadMeta = { id, title, kicker, what, hero,
               heroPosition?, heroAlt?, heroCredit? }
```
Each thread owns its own dataset (relationships, runway looks, re-records,
egg nodes, clue pairs, proposal beats). The **one contract** that puts a thread
on the timeline is `threadPoints(id)` — see §5. Card art: see §5.7.

### Motifs — the Clue Web trails (`lenses.ts`)
```ts
MotifId = 'number-13'|'hidden-messages'|'the-snake'|'color-coding'
        | 'clocks-countdowns'|'doors-rooms'|'the-rerecordings'
MOTIFS: Motif[]                       // trail metadata (label, blurb, icon)
MOTIF_MEMBERSHIP: Record<MotifId, string[]>   // SOURCE OF TRUTH: egg id -> trail
```

### Media
```ts
EraMedia   = { spotifyAlbumId, albumTitle, youtubeId? }   // on Era — data only, unrendered (§5.5)
MomentVideo = { youtubeId, title }                         // on ContentItem
```

---

## 4. Navigation store (`store.tsx`)

One React context. Consume via `useAppState()` (read) and `useAppActions()`
(write). Never thread props for navigation — go through the store.

State:
```ts
mode: 'era' | 'threads'      // 'era' is also the front door (R1, PLAN.md 2026-08-14)
eraId: EraId                 // active era in era mode
eraJumpSeq: number           // bump to force a scroll-to-era
lensId: LensId | null        // active thread, or null = threads gallery
crossing: { a, b } | null    // active Crossings overlay (threads mode)
openItemId: string | null    // open MomentDetail, or null
selectorOpen, share
filters: ReadonlySet<FilterId>  // global, era-independent (§5.8); empty = show everything
```

Key actions (all memoized):
- `setMode`, `setEra`, `setActiveEra`, `goHome` — `goHome` returns to the
  current era at the top of the stream; `setEra` always enters era mode (it's
  also the deep-link path)
- `setLens` / `clearLens` — pick a thread / return to the gallery
- `openThread(id)` — **pivot from an era into a thread** (switches to threads mode)
- `openEra(id)` — **pivot from a thread back into an era** (switches to era mode + jumps)
- `openCrossing(a,b)` / `closeCrossing()` — the two-thread overlay
- `openItem(id)` / `closeItem()` — MomentDetail
- `toggleFilter(id)` / `clearFilters()` — the global filter (§5.8); persists as
  you scroll between eras, since it lives here rather than in `EraSection`
- `saveEraScroll(snap)` / `getEraScroll()` / `clearEraScroll()` — era-stream
  scroll restoration (see §5.6). `setEra`, `openEra`, and `goHome` all call
  `clearEraScroll()` so explicit jumps land at the top.

`LongLive.tsx` reads `mode` and renders the era stream or `ThreadsMode`, and
applies the theme (era palette vs `VAULT_THEME`) to the shell wrapper.

---

## 5. The invariants that keep new content consistent

**This is the most important section for any AI adding content.** The system
is designed so new content "just works" *if* you honor these contracts. Break
one and content silently misbehaves.

### 5.1 A thread joins the timeline via `threadPoints(id)`
Every thread maps its dataset down to a shared shape:
```ts
ThreadPoint = { date: string; eraId: string; label: string }
```
`threadPoints(id)` in `lenses.ts` is a `switch` returning `ThreadPoint[]`. From
that array the timeline derives **everything automatically**: era-colored
ticks (via `getEra(eraId)`), the activity density ridge, drag-scrubbing, hover
tooltips, year labels. Era *bands* come from the global `ERAS` array, not the
thread — so they're identical on every thread. **To add a thread: add its data,
add a `case` to `threadPoints`, done.** No bespoke timeline code.

### 5.2 Dated thread content must be wrapped in `<ThreadItem>`
Scroll-sync (the scrubber handle following your scroll) works by reading
`data-ll-item` / `data-ll-date` attributes off the rendered cards.
`<ThreadItem date=...>` stamps those on. **Any thread whose cards are not
wrapped in `ThreadItem` will render correct ticks but the handle won't track
scroll.** (This was a real bug in "The Decode" — it's the easy thing to forget.)

### 5.3 Every egg belongs to exactly one motif trail
`MOTIF_MEMBERSHIP` in `lenses.ts` is the source of truth. Add an `EggNode` to
`EGG_NODES` **and** to exactly one trail in `MOTIF_MEMBERSHIP`. A dev-only guard
at the bottom of `lenses.ts` `console.error`s any unclassified node — watch for
it. `EGG_LINKS` are the *cross-trail* connections drawn on the explore
constellation; trails are the guided reading path.

### 5.4 Threads that participate in pivots/crossings
`CROSSING_THREADS` in `lenses.ts` lists the narrative threads offered in the
era pivot strip and the Crossings overlay (the clue mini-apps are excluded —
they have their own spatial UI). `threadsInEra()` and `threadCrossings()` are
both built on `threadPoints()`, so a new thread added per §5.1 automatically
participates once added to `CROSSING_THREADS`.

### 5.5 Media IDs must be verified before commit
Never trust a model's memory (or a web-search snippet) for a Spotify album ID
or YouTube video ID — a wrong ID silently plays the wrong thing. Verify against
the platform's oEmbed endpoint and confirm the returned title/author:
```bash
# Spotify album
curl -s "https://open.spotify.com/oembed?url=https://open.spotify.com/album/<ID>"
# YouTube video (check title AND author_name)
curl -s "https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=<ID>"
```
The media component (`MomentVideo`) is a **click-to-play facade** — it mounts
the iframe only on user click, so the infinite scroll never spawns dozens of
players. YouTube uses the privacy-enhanced `youtube-nocookie.com` domain.
Poster thumbnails come from `i.ytimg.com` (allowlisted in `next.config.mjs`).
We embed via official first-party players only; never re-host audio/video.
(There is no first-party Spotify playback surface any more — the component
that used to embed one was deleted 2026-08-13; the Spotify oEmbed
verification step above is retained only in case `media` is ever rendered
again, and is not exercised by anything shipped today.)

### 5.6 Era-stream scroll position survives a trip to Threads
Switching to threads mode unmounts `EraStream`, which would otherwise destroy
the reader's scroll position, anchor era, and lazily-appended older eras. To
avoid that dead-end the store keeps an `EraScrollSnapshot`
(`{ anchorId, count, scrollY }`) in a ref: `EraStream` writes it continuously
on scroll (`saveEraScroll`) and reads it once on mount (`getEraScroll`) to
restore the exact spot (double-`requestAnimationFrame` so appended eras lay out
before the scroll lands). **The contract:** a plain Eras↔Threads *toggle*
restores; an *explicit jump* lands at the top. So **any new code path that
jumps the user to a specific era must call `clearEraScroll()` first** (as
`setEra`/`openEra`/`goHome` do) — otherwise it will wrongly restore the old
position. Also keep the `EraStream` jump effect idempotent: when a snapshot
exists it keys off the `eraJumpSeq` *value* so React StrictMode's double-invoke
in dev can't clobber a restore; when there's no snapshot the mount itself may
*be* the jump (switching into era mode mounts the stream in the same `openEra`
action that bumps `eraJumpSeq` — #747), so the effect runs on mount and the initial
`anchorId`/`count` are seeded from `jumpWindow(eraId)` rather than
`{ eraId, 1 }` — otherwise nothing newer than the picked era ever renders and
the user can't scroll up.

### 5.7 Thread hero art comes in two shapes, and both render in two places
`ThreadHeroArt` in `ThreadsMode.tsx` is the ONLY thing that draws a thread's
art, and both the gallery card and the detail header call it — so a thread can
never look like one thing in the gallery and another once opened.

- **One photo** (`meta.hero`) — the default, and since 2026-08-13 it is a real
  photograph of that thread's own subject (Joey: "they should all represent
  their subject matter"): Travis for End Game, a Bejeweled-video gown for The
  Runway, the "All Too Well (10 Minute Version)" performance for Taylor's
  Version, a stadium of wristbands for The Clue Web, "13" inked on fans' hands
  for The Decode. Era album art is now only the fallback behind a grid hero.
  `heroPosition` fixes the crop when centre isn't the subject, `heroAlt` gives
  it real alt text (omit it and the image renders `alt=""`, correct for
  decorative era art), `heroCredit` names the source.
  **Alt text and comments never claim more than the source caption does** —
  that is why The Decode's alt says *fans'* hands, not Swift's.
- **A grid of portraits** (`threadHeroTiles(id)`, non-empty) — when the
  thread's subject is a *set* of people rather than one. `love-story` is the
  wall of past partners, derived from `RELATIONSHIPS` (ended relationships
  that have a portrait) so the card updates itself as the data does. The tiles
  are `alt=""` inside one `role="img"` label — a screen reader should hear one
  description of one piece of card art, not eight consecutive portraits.

**Heroes are local files under `public/`; portraits are hotlinked Wikimedia.**
That split is deliberate: a hero is committed art (rehost it, downscale it,
record its Commons source in a comment), while the portraits are already
hotlinked everywhere else the Love Story thread uses them.

**Attribution is a licence condition, not a nicety.** `threadHeroCredit(id)`
is the single source for the credit line the detail header renders — it joins
the tile credits for a grid hero and falls back to `meta.heroCredit`. Any new
CC BY / CC BY-SA art must flow through it. `lenses.test.ts` enforces that every
tile has a credit and that every credit reaches the rendered line.
**The gallery card is a deliberate exception, decided 2026-08-13:** it displays
the portraits too, but eight photographer credits do not fit a card whose text
block already fills 246 of its 262 phone pixels, and a truncated attribution is
worse than one a tap away — so the credit renders in full the moment the thread
opens. That reasoning depends on a detail view existing behind the card; a
licensed photo shown with nothing behind it must be credited in place.

**Two surfaces, two a11y treatments.** A gallery card is a `<button>` whose
accessible name is built from its contents, so `ThreadHeroArt` takes
`decorative` there — otherwise the hero's description (eight ex-partners, or
Travis) is announced *before* the kicker and title, and a screen-reader user
hears the art before learning which thread the button opens. On the detail
header the art is the page's own image and keeps its description.

**Grid geometry is derived, not hard-coded.** `heroGridColumns(n)` lays the
tiles in two rows; an odd count widens the last tile to fill the spare cell.
Hard-coding four columns is tidy only while the data happens to hold eight
portraits — the point of deriving the tiles is that adding a ninth should not
need a component edit.

**Two threads must never share hero art** — DoD item 2 exists because End Game
and Blank Spaces both used `/eras/lover.png` with bracelet-led blurbs and read
as the same thread. A test in `lenses.test.ts` locks that.

### 5.8 The filter is global, and every timeline item must carry one
One sticky control (`FilterBar.tsx`, mounted once by `EraStream`), not a fresh
chip row per era: **exactly six chips** — the five `ContentTag`s (Music,
Fashion, Tour, Relationship, Lore) plus Videos — living in `store.tsx` as
`filters`, so the picked set survives scrolling from one era into the next.
Videos is a **peer chip**, OR-matched with the rest, not a second
mutually-exclusive axis — `{Music, Videos}` active shows anything that
matches either. An entry with zero filter ids can never match a non-empty
active set, which is exactly why `check:filter-coverage` (below) exists.

`filtersForEntry()` (`filters.ts`) decides an entry's ids:
1. A moment that **owns** the inline player for its embedded video (i.e. the
   first moment in feed order to embed a given `youtubeId` — see
   `inlineVideoMomentIds`) is reachable under Videos as well as its own topic
   tags. A moment that merely *defers* to another card's embed is not.
2. A video's topics come from its own authored `VideoNote.tags` (optional
   `ContentTag[]`, added 2026-08-13). Every video also carries Videos —
   that's structural (every video is watchable), never authored. This
   REPLACED an earlier inference ("a dated music video is Music"): two
   mechanisms deciding the same thing was the exact defect an adversarial
   review caught twice on this branch. 81 of 84 video records now carry at
   least one authored topic tag, backfilled by reading each record's own
   `kind`/`title`/`relatedSongs`/`summary` — never by inferring facts the
   record doesn't state. The 3 left untagged (an early Ellen interview, an
   NYU commencement speech, a Sundance Q&A) are ones whose own text was
   genuinely too thin to support a topic honestly; they remain reachable
   under Videos.
3. A live news item (`current`) gets its topics from `chipTagsForCurrentItem`
   (`packages/shared/src/current-item-chips.ts`): a deterministic rule over
   the row's `category`, its free-form `tags` and its `headline` (no LLM
   call). The worker stores the result in `current_item.tags` when it writes
   the row; the reader re-applies the same function so rows written before
   that still land under their chips. Tour means a tour, as for moments: a
   one-off gala or awards performance is not Tour unless the extractor
   filed it as `tour`. A person's name is never a topic: a Travis Kelce tag
   alone is not Relationship without a wedding/engagement/couple signal. An
   item that names no chip (a TV cameo, a game-day sighting) shows under All
   only. Videos stays structural (a playable
   embed).

**Anchor dating** (`anchor-date.ts`): every entry in the merged feed carries
an `anchor` — `{ sortDate, displayDate, via }`. `sortDate` is always present
and drives sort order; `displayDate` is **null unless `via === 'exact'`**, and
a synthetic anchor is never rendered as if it were a real date (the same
honesty rule the shipped "Date unknown" card copy already relied on). A
moment always has an authored date (`exact`). An undated video record (26 of
84 as of 2026-08-13) falls back to `era-scatter`: a deterministic,
id-derived position spread across the era's own `[start, end]` span, so
undated records interleave through the timeline instead of piling at the
feed's tail or clumping at a single shared midpoint.

**Zero-match empty state:** a global filter can now land on an era that
genuinely has none of what's selected (Tour in folklore — that era never had
a tour). The era section does not collapse — it keeps its hero, lyric, and
scroll height (so the scrubber still has a sane anchor for that era) and
swaps only the feed body for one line naming the active filter(s) and the
era by its own `shortName` (`emptyFeedMessage()` in `era-feed.ts`, e.g.
"Nothing under Tour in folklore.").

**`scripts/check-filter-coverage.mjs`** walks every moment and video that can
appear in a timeline and fails the build if any carries zero filter ids
(`npm run check:filter-coverage`, wired into the `build` CI job). It also
*reports* (without failing) appearance-family videos that carry no topic
tag — 3 as of the 2026-08-13 backfill (rule 2 above), down from 18 before
`VideoNote.tags` existed; a record left untagged is one whose own text
genuinely didn't support a topic, not a gap to close by inference.

---

## 6. Theming — how an era re-skins the whole UI

`theme.ts` turns an `EraTheme` into CSS custom properties
(`--era-bg`, `--era-surface`, `--era-surface-2`, `--era-ink`, `--era-ink-soft`,
`--era-line`, `--era-accent`, `--era-accent-2`, `--era-glow`, `--era-font`).
`LongLive.tsx` applies `eraStyle(era)` (or `vaultStyle()` in threads mode) to
the shell wrapper, so **all descendants read the same tokens** and recolor
together.

Consequences for component code:
- Style with the tokens, e.g. `text-[color:var(--era-ink-soft)]`,
  `bg-[color:var(--era-accent)]`, `border-[color:var(--era-line)]`. Do **not**
  hard-code hex or use raw `text-white`/`bg-black`.
- Note the token is `--era-surface-2` (hyphen-two). A `--era-surface2` typo
  produces an invisible/transparent surface — has bitten us twice.
- The same tokens are what let a "payoff" recolor into its own era inside a
  thread (e.g. The Decode) — you just render it under that era's variables.

---

## 7. The feature surfaces at a glance

| Surface | Component | Notes |
|---|---|---|
| Mobile navigation | `BottomNav` | mobile-only (`md:hidden`) fixed bottom tab bar with four tabs: Eras, Threads, Mood, Clownbot. Mounted on every surface including the front door, because the front door is the main page, not a separate landing page. `lib/longlive/bottom-nav-layout.ts` — pure `layoutBottomNavTabs()` decides label-vs-icon-only for the whole bar at once: icon-only at 5+ tabs, so Marketplace and Community can arrive without a redesign; never a mixed bar. Padded with `env(safe-area-inset-bottom)` to clear the iPhone home indicator and mobile browser chrome. Unmounts entirely while a text input, textarea, or contenteditable holds focus, so Mood's keyboard never fights it. `LongLive.tsx` renders a spacer of `calc(3.5rem + env(safe-area-inset-bottom))` below the footer, `md:hidden`, because a fixed bar cannot push content — without it the last card of every surface sits under the bar. On mobile, `TopBar` shows a context label instead of the pill toggle: "Era: <short name>" in an era, "Thread: <title>" in a thread. On desktop the pill rail is unchanged and there is no bottom bar. `TopBar`'s own `ModeToggle` is desktop-only, so mobile does not show the same four destinations twice. `FeedbackButton` floats above the bar on mobile. Below `md` (767px) it is a 44px icon-only circle at every scroll position, with no floating X, and it is hidden on the Clownbot tab. This is pure CSS (`max-md:`), so the server HTML and first paint are already compact. Expanded, the label plus X sat on the hero's "Track guide" / "Share as image" controls. On phones the session dismiss is a "Hide this button for this session" control inside the open panel (`md:hidden`). From `md` up the trigger keeps its "Feedback" label, with a quiet `.era-icon-btn--quiet` X beside it. Both controls write the host session-storage key `ll-feedback-dismissed-v1`, which is read before paint after mount. Never show a lone X without the label: a high-contrast X alone in the corner read as the close button of a pop-up that had failed to render. |
| The masthead | `LandingMasthead` | mounted once by `EraStream`, above the first era section — the front door's eyebrow, wordmark, and tagline, structure and styling unchanged from before, plus one rotating gloss line. Tagline: "Real-time updates on her whole life — every moment sourced and dated, back through all twelve eras." Once live items load, that line becomes "Updated N ago · N new this week" (`summarizeCurrentActivity`): live items plus the current era's curated moments, counted by `publishedOn`, the day each went live, never by event date (docs/decisions.md 2026-12-12). `lib/longlive/gloss-rotation.ts` — `dailyGloss(dayKey)` picks one section's gloss per day, deterministically, reusing `epochDay` from `era-secrets.ts` (the same daily-rotation mechanism, not a second one). It teaches one section at a time so the line never grows as sections are added. Sections carry a `built` flag; unbuilt ones (Marketplace, Community) can sit in the data and are never selected, so no "coming soon" surface is ever shown. |
| Era scroll | `EraStream` → `EraSection` | hero + lyric + `TrackGuideBar` + moment grid + pivot strip. There is no first-party music player in the era body — the Spotify embed component and the three-pill guide row (Track guide / Theories & eggs / Videos) were both removed 2026-08-13, and `TrackGuideBar` now sits alone in the old player's slot (decision 2, `docs/decisions.md`). **ONE video treatment (#2080):** every playable video in the feed — video record or story moment carrying `video` — renders the same `VideoPoster` (exported from `MomentVideo.tsx`): full-width 16:9, the video's own YouTube thumbnail, one large centered accent play glyph. Tapping the poster plays inline in the feed; tapping the card still opens `MomentDetail` (#2051). Three rules hold it together: (a) the poster is a DOM sibling of the card button — never nested — but sits INSIDE the card's border, because the box is drawn by a wrapper rather than by the button (`lib/longlive/card-chrome.ts`); (b) a card that plays a video is at least `media` tier (`withInlineVideoTiers`) — a full-width poster under a 56px `chip` or inside the no-photo `text` breather destroys the silhouette that IS that tier; (c) only the card that PLAYS a video hides a photo, and only a photo that is a frame of that very video (`feedCardImageHidden`; its own poster is about to render the same footage, #2080). Every feed card with any photo or video shows a visual (owner's rule, 2026-12-02): a card that DEFERS its embed (another, newer card owns that `youtubeId`) keeps its own photo even when it is a frame of the shared video, or, with no photo, shows the video's YouTube poster as a plain non-playing image (`feedCardStill`, `packages/experience/src/card-still.ts`; its tier is floored at `media` so the still has an image silhouette). Tapping it opens the story. A still that fails to load in the browser (dead URL, hot-link block, a 429 from a throttled host) falls through to the next one in `feedCardStills` — the card's other real photos in gallery order, then the poster of a video it does not play — via `useStillFallback` next to `MomentCardButton`; each URL is tried once per mount. When every candidate fails the card renders exactly as an image-less card of its tier (no image block, never a broken-image icon); era art is never a candidate. The content gate (`scripts/lib/card-media-ratchet.mjs`) counts only a photo or video as card media; an Instagram embed alone does not render on the card Rejected predecessors: #2055's pill outside the box read as "no video here" (#2057), and #2063's compact 96px row was a second vocabulary for the same thing — Joey rejected both on his phone. When two moments in one era embed the same `youtubeId`, only the first in feed order plays it; the later one keeps its full text and its own detail-page embed (`inlineVideoMomentIds`) |
| Current tier / live feed | `CurrentItemCard` + `CurrentItemDetail` | Knowledge-engine Stage 5 (`docs/proposals/2026-08-23-knowledge-engine.md`). `current_item` rows for the current/ongoing era merge into `mergeEraFeed` as a 5th `EraFeedEntry` kind, `'current'` (`current-feed.ts`'s `currentFeedEntries`), fetched via `app/vault/current/[eraId]/route.ts` → `packages/core/src/knowledge` at request time, ISR `revalidate: 900` — the Vault stays static, only the current era's live slice is dynamic. The card reuses `MomentDetail`'s dashed-unconfirmed visual language (`border-2 border-dashed`, era-accent) rather than the component itself — every `current_item` is provisional by definition (not yet promoted into the Vault) so the treatment is unconditional, not gated on a rumor status. Header chip reads "Live" or "Live · reported by `<outlet>`" (`outletFor()`, first source's outlet name). `CurrentItemDetail`'s status is MANDATORY at every status (unlike `MomentDetail`'s banner, which hides once confirmed) but compact since 2026-11-09 (owner: the old dashed box pushed the story below the fold): a small dashed `role="note"` chip beside the eyebrow, with the status blurb repeated in a quiet "About this story" footer that also holds the sources and the "Help us verify this" button (an `/api/intake` POST). The detail reads like an article: eyebrow + chip, headline, date, image, the `summary` as an accent-ruled dek, then `detail` split on newlines into real paragraphs (`splitParagraphs`; the writer emits 2-4 paragraphs and a single `<p>` used to collapse them into one wall). Rows with `promoted_to` set are hidden from the feed. The masthead (`LandingMasthead`) swaps its tagline to "Updated Nh ago · N new this week" (`summarizeCurrentActivity`) once the current era has live data, computed client-only after mount. |
| Era scrubber | `TimelineScrubber` | morph-on-grab; snaps to era boundaries. The rail never sits over card content: the era's sections (feed, this-week news, era secret, threads pivot) reserve its footprint as right padding (`SCRUBBER_GUTTER_CLASS`, 3rem, 3.5rem from `md`), and the Track guide bar is inset to the same column. Idle, the date pill is a slim vertical one inside that gutter; the wide pill, milestone labels and year labels show only on hover, touch drag or keyboard focus and fade 1.2s after release (`prefers-reduced-motion`: no fade). The rail is `visibility:hidden` until its first measurement so hydration cannot shift it |
| Moment detail | `MomentDetail` | opened via `openItem`; the video renders **above the article body** — right after the confidence banner, never below the body or inside the citations footnote (#2051; the banner stays above it so a rumor warning is met before the media). YouTube **citations** still embed in the sources footnote exactly as before (minus one duplicating `item.video`) — #2051 proposed promoting a lone citation to the top slot too, and that is deliberately NOT shipped: 6 of the 29 it would fire on are fan re-uploads, and presenting one as a page's lead media is a rights call for Joey, not a refactor (see `detailVideoFor`). **The ~42vh hero itself PLAYS when the hero image is only a still of the moment's own video** (`heroVideoFor` — 10 of the 16 video-carrying moments; Joey, 2026-08-13: "played the video from the top"). There the body embed yields to it (`detailVideoFor` returns null), and the player's width is capped at `42vh*16/9` so it fills the column on a phone and lands at exactly 42vh on desktop. **A sub-confirmed `confidence` blocks the promotion** — the hero sits above the rumor banner and #2051 requires the banner first, so a rumored moment keeps its video in the body. Any OTHER image that is a frame of the page's own video also leaves the gallery and the photo viewer (`imageDuplicatesPageVideo`; matched by id, since one video appears as `maxres2`/`maxres3`/… in the seeds). A hero that is a genuinely different photo is untouched — photo hero, body video, lightbox and all. Selection is `heroVideoFor` / `detailVideoFor` / `footnoteVideoSources` in `video-affordance.ts`, not in the component. Also shows the hidden clue; sub-confirmed `confidence` renders the loud rumor banner and `rumors` renders the "What's rumored" split (see the rumor recipe in §8) |
| Track guide | `TrackGuide` / `TrackDetail` | opened via `TrackGuideBar` (the full-width pill directly under the era's quoted lyric, in the old player's slot — same shape, same play button) or `openTrackGuide`; per-song sourced notes. Both the guide and each song dossier keep `OverlayNav` sticky at the top with the Long Live wordmark, the current-era label/menu, the global mode rail, Share, and the shared 44×44 close affordance (#773). Choosing the era menu exits the stacked track overlays before opening `EraSelector`, so it cannot render hidden behind the song page. Since PR2, a track can also play inline: `trackVideoFor()` (`lib/longlive/track-video.ts`) pairs a track's title against the era's videos, matching on `VideoNote.relatedSongs` (falling back to the video's own title), both sides lowercased/punctuation-stripped/whitespace-collapsed and compared with exact equality — no fuzzy or substring matching. Edition qualifiers ("Taylor's Version", "From The Vault", "10 Minute Version") are never stripped, since they name a different recording (Fearless carries both "The Best Day" and "The Best Day (Taylor's Version)" as separate videos). 48 of 244 track-guide songs pair today (~20%), all `music_video` kind; a paired row renders an inline click-to-play `MomentVideo` under the note, an unpaired row shows no play control at all (#2051 — a card that can't play must never look like one that can) |
| Theories & eggs | `TheoryGuide` | the overlay and `openTheoryGuide` action still exist and work, but nothing in the era hero opens them as of PR2 — the three-pill guide row that used to launch it was removed. PR3 reaches it via egg doorway cards in the timeline instead. Confidence + outcome badges on every record |
| Global filter | `FilterBar` (mounted once by `EraStream`) | one sticky six-chip control — the five `ContentTag`s plus Videos, a peer chip rather than a second axis — that persists as you scroll between eras (§5.8). Selecting Videos shows everything watchable in the era (every video record + moments carrying footage), de-duped by `youtubeId` — records against moments (#439) and, since #2057, moments against each other, so it shows one card per video rather than one per moment. Selection rules in `lib/longlive/filters.ts` + `lib/longlive/era-feed.ts` |
| Thread gallery | `ThreadsMode`/`ThreadsGallery` | thread cards + "Where threads cross" launcher |
| Thread detail | `ThreadsMode`/`ThreadDetail` | `ThreadsTimeline` rail + `ThreadItem` cards |
| Clue Web | `ClueWeb` | 3 views: home (trail picker) / trail (readable) / explore (constellation) |
| Crossings | `Crossings` | two threads on one axis; markers where they intersect |
| Era ↔ Thread pivots | `EraSection` strip + `Crossings` links | via `openThread` / `openEra` |
| Clown bot | `ClownChat` + `ClownBoard` | 4th toggle surface (`mode === 'clown'`). Build B (`docs/decisions.md` 2026-08-13, J1–J7) — a big `clown bot` title (`font-era`, the shipped page-title pattern), one full-width chat box that stays blank until the reader sends a first message (a small "Try our chat bot — ask a question below" line in the empty stream, no pre-filled example conversation), and beneath it `ClownBoard`'s two prefill columns: "What we're clowning on" (open theories, recency-ranked, no padding to a fixed count) and "Past confirmed easter eggs" (ledger-derived). Tapping a column item, or a starter chip, prefills the composer (`clown-starters.ts`) without auto-sending — the reader still hits send. Every column item and chip resolves with **zero model calls**; only sending a composed message reaches `POST /api/clown`. Answers show a compact delulu-only indicator in the header (J4 — Evidence/Confidence meters were dropped as redundant with the source cards) with source cards beneath it. Retrieval is deterministic and grounded — the model is handed corpus docs and may not invent entities (`clown-retrieve.ts`/`clown-index.ts`, blocklist-filtered at index build time). A disabled or over-cap model falls back to a deterministic, zero-model card composer (`clown-fallback.ts`) — see `docs/ops/clown-kill-switch.md`. Never speaks as Taylor; no imagery of her on the surface. Share is disabled here for the same reason as Mood. |

**Clownboard honesty invariant (#1998):** `confirmedEggs()` means exactly
confirmed records whose authored `kind` is `easter_egg`. Confirmed fan
predictions, common readings, and lore-ledger verdicts never enter the decoded
count, and the rebuilt surface exposes no aggregate "called/clowned" accuracy
stat. The column copy says "Planted, decoded, then confirmed" so an egg is not
presented as a prediction the bot successfully called.

**Mood matching invariants (#1999/#2000):** the keyword fallback understands
Swiftie era framing (`reputation`/`villain era`), hype/anticipation language,
and negated sit-still phrases as high energy. When an otherwise-unrefined
single mood axis gives several songs the same primary score, `mood-match.ts`
uses the catalogue's authored energy/valence dimensions as the secondary
signal before the final deterministic slug fallback. The hand-tuned `feral
about a bridge` starter remains pinned to the cathartic bridge set led by All
Too Well (10 Minute Version), and energetic starter vectors do not receive the
heavy-heartbreak intro.

**Failure containment (2026-11-18):** four rules keep one failure from
blanking the reader.

- **Live rows are normalised once, at the fetch.** `fetchLiveData`
  (`reader/lib/use-live-data.ts`) passes `items` through
  `normaliseCurrentItems` (`reader/lib/normalise-live-items.ts`): a row with
  no id, headline or date is dropped, everything else is defaulted
  (`sources` → `[]`). A `status` this build does not know keeps the row and
  reads as `reported`, so a status added by a later migration cannot make
  stories vanish. Components may therefore dereference `item.sources[0]`,
  `item.tags` and friends without guards; a new field the UI dereferences
  gets a default there, not a guard in each component. Each fetch attempt is
  bounded at 20 s; a timeout (only a timeout, never a non-2xx) is retried
  once, then resolves to the empty payload.
- **A code-split surface carries its own boundary.** `MerchSection` is loaded
  with `lazyWithRetry` (`components/longlive/lazy-with-retry.tsx`), not
  `next/dynamic`. If the chunk cannot load (offline after first paint), that
  surface shows "You're offline" with a Try again button that re-attempts the
  import; every other tab keeps working, and leaving and re-entering the tab
  retries too. Only a chunk or import failure is handled there
  (`isLoadFailure`); a render error inside the loaded surface is rethrown to
  `app/error.tsx`. Any new lazily loaded surface uses the same wrapper. There
  is deliberately no boundary inside the shared `ReaderShell`.
- **Chat requests time out.** Mood (30 s on the web, `WEB_MOOD_TIMEOUT_MS`;
  a real answer has been measured at about 15 s) and Clownbot (60 s without
  a stream event) run under `withTimeout`
  (`reader/clown/lib/chat-request.ts`); the constants live in
  `bridge/api-timeout.ts`. In the app the bridge applies its own 8 s to
  `/api/mood` first. A
  timeout lands in the existing error line and the composer keeps its text. A
  429 reads "Too many requests, try again in a moment."; every other failure
  keeps the generic line. Neither surface has a retry button: the reader
  sends again.
- **Everything else lands on `app/error.tsx`** ("Something went wrong", Try
  again, Reload), with `app/global-error.tsx` behind it for a root-layout
  failure. Both render `components/ErrorFallback.tsx`, which uses no era
  tokens and no stylesheet.

---

### 7a. Share cards (W9, Bots v2)

`GET /api/share-card` renders a branded PNG a fan can post: **Format A** a
moment (`?item=<id or slug>`: date, title, lead sentences of the summary),
**Format B** "My Eras" (`?eras=<id,id,id>&m=&e=&f=`: top three eras plus
bucketed moment/egg/saved counts), and an era card (`?era=<id>`, used by the
era hero's "Share as image"). `size=portrait` is 1080×1350, `size=story`
1080×1920; unknown sizes fall back to portrait. Palette and heading family
come from each era's `theme` (`eras.ts`) — `/api/og` and its single hard-coded
palette are a separate renderer and stay untouched.

Rules that must survive edits:

- **The query only selects, never supplies text.** Era and item ids are
  allowlist lookups (inherited names like `constructor` resolve to nothing),
  counts snap down to `COUNT_BUCKETS` (`share-card-params.ts`) so a hostile
  `?m=` cannot mint cache keys, and anything invalid renders the default
  brand card with a 200 — never a 500. No LLM, no DB, no network.
- **Legal:** no Taylor photos, album art, lyrics (`era.lyric` is never drawn),
  official logos or typography — our own type and era-inspired gradients only.
- **Honesty:** a sub-confirmed moment is always stamped "Unconfirmed"
  ("Debunked" for `disproven`), mirroring the feed card.
- **Watermark** "Fan-made · longlivets.com" sits inside the story safe zone
  (`STORY_SAFE_Y` = 270px top and bottom; all content shares that inset).
- **Canonical URLs only:** any query that is not exactly
  `canonicalShareCardPath` for the card it resolves to (extra keys, slug
  instead of id, conflicting item+era, invalid ids, unbucketed counts, missing
  size) gets a 308 to the canonical URL — invalid input to the canonical
  default card — so the CDN never renders a decorated URL.
- **Prefetch:** `ShareImageMenu` prefetches both sizes when it opens
  (`prefetchShareCard`), so the tap calls `navigator.share` with a ready File
  and no `await` first (iOS Safari drops transient activation otherwise).
- **Caching:** `Cache-Control: public, max-age=3600, s-maxage=86400,
  stale-while-revalidate=604800` on every render including the fallback.
- **Fonts** are vendored in `lib/longlive/share-fonts/` and listed in
  `next.config.mjs` `outputFileTracingIncludes`; ImageResponse needs raw
  woff/ttf/otf bytes and a 500 KB bundle ceiling (we ship ~150 KB).
- **Share UI:** `ShareImageMenu` (Story / Post) fetches the PNG and calls
  `triggerImageShare`: native `navigator.share({files})` on touch devices
  that `canShare` files (the link rides in `text`, never `url`, or some
  targets drop the file), otherwise a download. Desktop always downloads.
  "Your Long Live" (`YourLongLiveCard`, top of `EraSelector`) appears once
  `ll-progress-v1` has ≥1 item; only top eras and bucketed counts leave the
  device, and its share link deep-links to the top era (`?era=`).
- The era card's fonts: serif/script → Playfair Display, sans → Inter 800,
  mono → tracked uppercase Inter (the site's script/mono faces are not vendored).

---

### 7b. Findable pages (`/era/<id>`, `/story/<slug>`)

Spec: `docs/specs/2026-12-12-findable-pages.md`. Decisions: `docs/decisions.md`
2026-12-12 and 2026-12-13. Each era and each curated moment has a real page a
search engine can index and a person can share. `app/era/[eraId]/page.tsx`
renders `components/findable/EraPage.tsx` from `eraPageModel`
(`lib/longlive/findable.ts`); `app/story/[slug]/page.tsx` renders
`StoryPage.tsx` from `storyPageModel` (`lib/longlive/story.ts`).

Rules that must survive edits:

- **A story page answers its slug only.** `findStory(name)` is the one place
  that says what a name does: the slug renders, an id or a ledger alias
  redirects (308) to the slug, a covered moment redirects to its section of
  the covering story, anything else is a router 404. Do not add a second lookup.
- **A withdrawn story is answered by the proxy, whole.** `apps/web/proxy.ts`
  sends the 410 and the notice itself (`lib/longlive/story-gone-page.ts`: plain
  HTML and CSS, no script, every ledger value escaped) before the router is
  reached. It must stay the proxy's own response: a rewrite to a route with a
  410 is served on Vercel as the platform's "GONE" error page, which no local
  run shows. `e2e/withdrawn-story.spec.ts` watches the live address.
- **`coveredBy` removes a page, never a moment.** The covered moment is printed
  in full under "More from this story" and is still its own card in the
  reader. Lists on these pages show the covering story only.
- **Titles lead with what was searched** (`docs/decisions.md` 2026-12-18): a
  headline that opens on her pronoun names her (`searchHeadline`), one that
  never names her opens with "Taylor Swift — " (`namesHer`), and the
  description is the stored summary. Add no other words to a headline.
- **`/blank-spaces`** is the Love Story thread's own page (the relationship
  timeline, from `RELATIONSHIPS`/`SINGLE_PERIODS`); other threads have none
  yet and stay `/?lens=` links (`threadPath`).
- **`/daily`** is the daily game, Long Story Short (spec
  `docs/specs/2026-12-23-daily-game.md`): five vault moments to put in date
  order. Its words are server HTML; the board (`components/daily/DailyGame.tsx`)
  is the one client component, and it keeps its state in the browser
  (one localStorage key). The page is sent sealed days, never an answer
  (`lib/longlive/daily-game-seal.ts`). Story, era and Blank Spaces pages each carry one
  `DailyGameInvite` card; it prints nothing of the day's puzzle.
- **`/on-this-day` and `/on-this-day/<month>-<day>`** file the vault by calendar
  date (`docs/specs/2026-12-23-on-this-day.md`): every day-dated story, tour
  night and release of a date, in any year. A story known only to the month is
  never placed on a date (`momentDay`). A date page is indexed from two
  stories up; tour nights and releases do not count (`MIN_INDEXABLE_STORIES`).
  The ledger build fails when a release or tour date contradicts a vault story
  about the same event (`scripts/lib/on-this-day-guard.mjs`). A visitor can
  save a birthday: it stays in `localStorage`, and the two personal facts (the
  era they were born in, the era Taylor was in at their age) are worked out in
  the browser from the era start dates. Every day-dated story page links to
  its date page.
- **The indexing floor is `isIndexableStory`** (a source and 250 characters).
  Below it a page is `noindex, follow` and out of the sitemap; nothing else on
  these pages sets `noindex`.
- **The share button shares `/story/<slug>`** for a curated moment
  (`buildShareUrl`); a live news item keeps `?item=<uuid>`.
- **`story-ledger.generated.ts` is written by `sync:content`** from the
  ledger's `gone` entries, so the proxy never imports the vault.

- **Server components only, no client state.** The page must read the same
  with JavaScript off. The only client code on it is the shared `SiteFooter`
  (and the video poster on a story that has one).
- **A page loads only its own client code, and CI measures it.** Client
  components that every page loads (the root layout's `WebHostProvider` and
  `SiteAnalytics`, `SiteFooter`, `MomentVideo`) import the one file they
  need by package subpath (`@swift2/ui/host`, `@swift2/content/api-fetch`,
  `@swift2/experience/format`, `/freshness`, `/card-still`), never a package
  barrel: the barrels are not tree-shaken, and until 2026-12-23 they put the
  reader's baked data and all of zod (337 KB) on every story, era and legal
  page. `check:budget:bundle` fails any page but the reader over 150 KB of
  its own client JS, and `scripts/check-bundle-size.test.ts` names the
  import that reached a barrel.
- **Baked data only.** No database, network or model call in the render.
- **Every page states its own address.** The root layout's metadata has no
  canonical and no `og:url`, because every page that does not replace them
  inherits them; the home page sets its own in `app/page.tsx`. A new plain
  page uses `pageMetadata()` (`lib/longlive/page-meta.ts`); a page with a
  card of its own spells out `openGraph` and `twitter` whole, as the era
  and story routes do (Next merges them shallowly). `app/page-metadata.test.ts`
  walks every `page.tsx` and fails one whose canonical or `og:url` is not
  itself.
- **One list of pages.** `findablePaths()` feeds the sitemap and the
  uniqueness and completeness tests. Add a page kind there, not in the
  sitemap.
- **Unknown ids are router 404s** (`dynamicParams = false`). Never fall back
  to `getEra()`, which returns the current era for any string.
- **Links into the reader use its existing deep links** (`/?era=`,
  `/?item=<slug>`, `/?guide=`, `/?lens=`). Nothing redirects, and those query
  URLs keep `/` as their canonical. Links between findable pages go to the
  pages (`/era/<id>`, `/story/<slug>`), never to a query URL.
- **A sub-confirmed moment is labelled wherever its headline is printed**,
  not only under its chip on its own page: first in the page title, the
  preview titles and descriptions and the structured data, on its share card
  (always the card, never its photo), in the `?item=` preview, and beside the
  headline in every list row and card. The words come from
  `packages/experience/src/confidence-copy.ts`; a new place that prints a
  headline uses `qualifiedHeadline` or the `Qualifier` chip, and
  `app/story/[slug]/labels.test.tsx` fails if one does not. The reader keeps
  the same rule for the rows that print a headline away from its own detail
  (a search result, "Keep reading", "From the Eras", a Proposal beat, the
  timeline rail's hover card, the share sheet's title and body, a Proposal
  point where threads cross, a release-day cluster's summary line, a compact
  card's warning mark), walked by `labels-reader.test.tsx` beside it.
  Clownbot follows the same rule: a moment's status is its own tier
  (`clown-index.ts` `mapConfidence` and `scripts/lib/knowledge-rows.mjs`, which
  must agree), so an unconfirmed one is never answered as "Confirmed", and an
  open rumor note never makes a confirmed one "not confirmed". For a stored
  `knowledge_doc` row the vault in the build wins over the row's own status
  (`vaultMomentStatus`), so the answer is right before the knowledge sync has
  run (it has no schedule); a row whose story the vault no longer has is at
  most "reported". A rumor note is named "A rumor about “…”". All of it is
  walked by `clown-moment-status.test.tsx`. `era.lyric` is not printed.
- **A live item that is a rumor, debunked or faded is labelled wherever its
  headline is printed**, in the words its opened item uses
  (`currentItemRowLabel`); `reported` and `confirmed` wear none. The
  `Qualifier` chip leads the headline in the "This week's news" row, the feed
  card, the search result and the countdown banner. Where the headline is text
  only, `currentItemHeadline` puts the label first: the link preview's title
  (its description and picture text too), the banner's announcement, the opened
  item's dialog name, and the name of its photo and of an untitled video. The line over the
  headline, on the card and the opened item, says "Live · source: …" for a labelled
  item, never "reported by" (`currentItemSourceLine`). Walked by
  `reader/era/live-item-labels.test.tsx` and `live-share.test.ts`.
- **The crawl path from `/`** is the era row in `HomeFooter`, shown on the
  era stream only. Do not move it into the shared `SiteFooter`: the app would
  hand a `/era/` link to the browser, and the parity gate compares that footer.
- **A moment's names are permanent.** `?item=` opens a moment by its id,
  then its `slug`, then a name it used to go by (`ContentItem.aliases`,
  filled by sync from `supabase/seed/story-ledger.mjs`), and only then tries
  a video slug. Every moment has a slug; never change one without leaving
  the old name in the ledger (`npm run stamp:moments` does it), and never
  reuse a retired name. `npm run check:story-urls` and `validate:content`
  hold this in CI (spec §3.2, §4.3).
- **Sitemap `lastmod` only where true.** A story carries its `publishedOn`
  when it has one, an era page the newest among its stories, and a page with
  neither carries none (spec §6.4). Never the deploy time.
- **Which moments an era page leads with** is `lib/longlive/era-page-moments.ts`:
  one per calendar day, every milestone or defining day, spare places to the
  notable days that fill the widest gaps, and on the current era the four
  newest qualifying days always. Do not go back to "sort and slice": that cut
  the end off long eras.
- **No link on the page prefetches** (`prefetch={false}`). Every route is
  rendered per request, so a prefetch is a function call for a click that may
  never come.
- **Track numbers are the album's.** Where a number has no guide row the page
  says so (`trackGaps`); do not renumber.

### 7c. The Sky (`/sky`)

Spec `docs/specs/2026-12-23-the-sky.md`, decision `docs/decisions.md`
2026-12-23. Every story with a page is a star on one spiral arm (2006 at the
centre, today at the edge); each era is a stretch of the arm in its accent
colour. Layers drawn over it: strings (`relatedIds`), a constellation per
thread that tags stories (`threadIds`), The Decode (`CLUE_PAIRS`), The Clue
Web (`EGG_NODES`/`EGG_LINKS`), and "your day". It is a findable page, so
everything in §7b applies. Its own rules:

- **One model, three readers.** `skyData()` (`lib/longlive/sky.ts`) is the
  only place the vault becomes a sky. The canvas fetches it from `/sky/data`
  (static), the server list (`skyList()`) walks the same stories in the same
  order, and the link preview (`sky-card.tsx`) draws the same stars. A new
  layer is added to the model first.
- **No quotation reaches the page, so no lyric can.** Code cannot tell a
  lyric from any other quotation, so nothing the Sky sends or prints holds a
  quotation of three words or more unless it is exactly an album name or a song
  the site already lists: the track guide, and the songs the vault's videos
  are of (`knownTitles()` in `sky.ts`, `lib/longlive/sky-words.ts`). A clue's `line` and
  `what`, an egg's `detail` and a story's summary are not sent at all. A
  headline, a clue's title and `connection`, an egg's label, a tag and a
  thread's name are sent with each quotation replaced by “…” (or, when the
  headline was only a quotation, by a line built from data). The build
  does not throw on one (a content PR must never break the site build over
  this); `components/sky/sky-quotes.test.tsx` is the guard, and it scans
  every string of `/sky/data`, the page HTML, the metadata, every card and
  the saved picture's words. Any new text field goes through `withoutQuotes`
  or `quietTitle` in `sky.ts`; do not add one that carries her words, and do
  not add a hand-kept list of allowed quotations.
- **A date is printed as the vault words it.** A star carries `l` (the
  story's `dateLabel`) and that is the only date a card or a list prints;
  `d` only places the star in time. When the label does not name a day
  ("Spring 2007", "August 2016", stored as the 1st) the star is flagged `r`:
  `starsOnDay` never finds it, a clue never names it as "a story from
  around then", and the server list prints it without a `<time>`.
- **A star's place is its date, and it does not move.** The arm is shared
  between eras by story count and length in time (`eraShares`); inside an era
  a star sits by date and by rank (`eraAnchors`), across the arm by a hash of
  its slug (`seededAcross`). No `Math.random`, no clock: the same vault draws
  the same sky, and a test builds it twice to prove it.
- **The canvas is never the only way.** The page renders without scripts
  (`SkyPage`): the heading, what it is, and every story as a link under its
  era. Every card on the canvas ends on a link into the site, and a picked
  star's link is `/story/<slug>`.
- **Qualifiers.** A sub-confirmed story is labelled in the card, in every list
  of stars, in the server list and in the labels drawn on the canvas. A clue
  pair or an egg that is not confirmed says "Fan theory" on its card, is
  drawn dashed (a clue's arc, a line to an unconfirmed egg) or faded with a
  dashed edge (an egg), and a saved picture of either layer says "dashed =
  fan theory". Nothing confirmed is drawn dashed, so the key stays true.
- **The page ships almost nothing until the sky is near.** `SkyStage` is the
  only client code in the page's own bundle; it imports `SkyCanvas` and
  fetches `/sky/data` when the stage is within 400 px of the viewport. Do not
  import `@swift2/experience` (the barrel) from anything under
  `components/sky/` that the canvas loads: it is not tree-shaken.
- **A frame is drawn only when asked for** (`use-sky-painter.ts`): the view
  moved, the pick changed, a layer is drawing itself out, or the twinkle
  ticks (four times a second). The twinkle has no timer while the canvas is
  off screen (an `IntersectionObserver`), the tab is hidden, or nothing has
  touched the sky for 20 seconds; any input wakes it. With reduced motion
  nothing moves on its own. The backing store is capped at
  twice the CSS size.
- **Scroll is the page's until the visitor zooms.** At the whole-galaxy view
  the canvas is `touch-action: pan-y` and the wheel scrolls the page (Ctrl or
  a trackpad pinch zooms); once zoomed in, the canvas takes drags and the
  wheel. Do not make the whole-galaxy view swallow a vertical swipe on a
  phone.
- **The saved picture** (`sky-export.ts`) is drawn by the same `drawScene` and
  always carries `Fan-made · longlivets.com/sky`. It is made without an
  `await` before `navigator.share`, which iOS requires. A day's picture says
  "within N days of" when the day was widened.
- **The link preview** (`sky-card.tsx`) is drawn with flat discs, not
  gradients, and `route.test.ts` holds it under 300 KB. It grows with the
  vault: when the test trips, lower `HAZE` or `HALO`.
- **Links in.** `skyStarPath`, `skyEraPath`, `skyThreadPath`
  (`findable-paths.ts`). The view rides after `#`, so every one is the same
  page with the same canonical; `parseSkyHash` reads it and `skyHash`
  writes it back (star, layer, or the era flown to, until the visitor moves
  the view by hand). The address is written only after the link's own view
  has landed, and a link to a star, era or thread the sky does not have shows
  one line saying so.

### Casual-language guardrails

Mood's keyword fallback recognizes the issue-named casual register (including
breakup rumination, 1am/2am/4am, `meh`/`bored`/`idk`/`eh`, promotions, work
stress, fatigue, and loneliness). Three narrow matcher intents keep loneliness
on a hand-checked companionship set, work stress on calm mid-valence relief,
and bare fatigue away from breakup devastation; the general eight-axis matcher
is unchanged for every other query.

Clownbot's empty chat state defines *clowning*, *delulu*, and *Easter egg* in
plain language and offers four concise composer prefills, all readable without
prior lore. Explicit meta-questions such as `what is clowning?` are answered by
`clown-explain.ts` before retrieval, memory, usage reservation, or the agent
loop. Prefill taps never auto-send.

### 7d. Song pages (`/song/<slug>`, `/songs`)

Spec: `docs/specs/2026-12-24-growth.md`. Decision: `docs/decisions.md`
2026-12-24. Every song in the track guide has a server-rendered page, and
`/songs` lists them album by album. They are findable pages, so everything in
§7b applies. `app/song/[slug]/page.tsx` renders
`components/findable/SongPage.tsx` from `songPageModel`
(`lib/longlive/song.ts`). Their own rules:

- **The pages write nothing.** Every sentence is the track guide's, and the
  page lists the guide's sources. Confirmed, supported and fan theory stay
  under separate labels. A fix to a song page's words is a fix to the seed.
- **No quoted line reaches the page.** The Sky's rule (`quotedSpans`,
  `knownTitles()`): a paragraph that quotes three words or more, other than
  a song or album title, is left off the page whole and counted
  (`heldBack`); the page says so and links the song in the reader. Any new
  text a song page prints goes through `quotesALine` first, source names
  included (`song-sources.ts`). A quotation of one or two words passes, as
  on the Sky.
- **The filter only sees quotation marks.** Lyric wording written without
  them is covered by the seed's rule (`supabase/seed/tracks/_example.mjs`:
  describe a lyric, never reproduce it) and by the audit of 2026-12-24,
  which rewrote every case found in the notes and in the paragraphs song
  pages print. Paragraphs a song page holds back are still shown in the
  reader and were not audited for unquoted wording; neither were quoted
  lines the reader prints as written (tracked separately).
  `app/song/[slug]/no-lyrics.test.tsx` reads the rendered pages with a
  quotation finder of its own and holds the list of wordings the audit took
  out. A wording found on a page later: fix the seed, then add it there.
- **The floor counts what is printed.** A page may be indexed from a source
  and `MIN_PAGE_WORDS` (120) words left after the rule. At launch
  `isIndexableSong` asks for `MIN_INDEXABLE_WORDS` (300); the rest are
  `noindex, follow` and out of the sitemap, and still linked from `/songs`.
  `songsHeldForLater()` is what lowering it would add
  (`song-held-for-later.json` is that list on 2026-12-24).
- **A story is linked only when it names the song** (`song-stories.ts`). The
  test errs toward no link: one-word titles and titles that are also a
  person's name count only inside quotation marks, and a title that is also
  an album's name is never matched.
- **The 244 launch names are frozen** in `lib/longlive/song-names.json`. When
  `song.test.ts` fails on a missing name, add a redirect from the old name;
  do not edit the list.

---

## 8. Recipes

**Which era is "correct"?** Always the era whose date range contains the
content's real-world date (`supabase/seed/eras-data.mjs`), never the era of
whatever songs/subject the content is *about* (`docs/decisions.md`
2026-08-25). A recent performance of old catalog songs goes in the current
era, not the songs' original era — that was the exact mistake in "The Icon
Sessions at the Grammy Museum" video, filed under folklore because the
medley included "august," when the performance itself happened in 2026,
inside The Life of a Showgirl's window. Full rule + rationale:
`docs/agents/content-shift.md` § "Era placement is by real-world date, never
by subject."

**Add a moment to an era:** add a `RawItem` to the correct `EraId` array in
`content.ts` (`id`, `date`, `title`, `blurb`, `tags`). Optionally add
`video: { youtubeId, title }` (verify per §5.5) and/or `hiddenClue`.
`dateLabel` must show the day ('June 19, 2006') when the date is researched
to the day; a moment whose exact day is unknown gets an editorial period
label ('Spring 2007', 'Late 2012') over a representative placeholder date —
never a bare month+year label, which is indistinguishable from a masked
day-precision date (#682; a test in `content.test.ts` enforces this for
curated items).

**Add a video to a moment:** add `video` to that `ContentItem`. Verify
the ID. It renders automatically in `MomentDetail`, captioned
`Official video · <title> · YouTube` (the moment `video` has no kind, so the
caption never claims "music video").

**Add shoppable products to a fashion or beauty moment:** add `moment.products` to the
seed item (in `supabase/seed/content/<era>.mjs`, or in its own story file beside it):
`[{ brand, item, retailer, url, price?, inStock?, isAlternative?, altNote? }]`
— `retailer` is a bare lowercase hostname (`'ralphlauren.com'`; it's the
future affiliate-routing key), `url` is the exact retailer product-detail page
(verify it resolves HTTP 200 before adding — never a search page, never
guessed), `inStock: false` for a verified sold-out item (renders dimmed +
"Sold out"; on the Merch page `MerchCard` also drops the shop/alternate links). Re-run `npm run sync:content`; MomentDetail renders the "Shop the
look" block automatically. The UI must always link via `buildShopUrl()`
(`lib/longlive/shop.ts`) — never `product.url` directly — that function is
the single seam where affiliate wrapping (keyed by `retailer`) gets injected
later with zero content edits (`docs/decisions.md` 2026-07-19). The
`content.fashion-products` checker (content engine) queues moments that name
branded garments or specific cosmetics (including shades) but carry no products.

**No exact product page exists (custom/couture/discontinued):** don't skip
the moment silently — offer the closest verified buyable match instead
(2026-07-20, docs/decisions.md): same `Product` shape, plus
`isAlternative: true` and a required `altNote` (<=200 chars) naming what's
different (e.g. `"The exact custom Etro gown was a one-off runway piece —
this is Etro's closest current silhouette"`). Renders an explicit "Similar
style" label + the note — never presented as the literal garment. Still
subject to every other product rule: real retailer, verified HTTP 200,
direct product page, no search pages. If nothing genuinely similar exists
either, skip the garment rather than force a weak match.

**`Era.media` (Spotify album metadata) is authorable but unrendered.** The
field still exists in `eras.ts`/`types.ts`, but no component displays it as of
2026-08-13 (decision 2, `docs/decisions.md`) — authoring it has no user-visible
effect. To make a song playable, add/verify its official video via "Add/edit an
official video" below; if its title exact-matches a track-guide song (see the
Track guide row in §7), `track-video.ts` pairs them automatically — no separate
authoring step.

**Add/edit a track-guide note:** author it in `supabase/seed/tracks/<era-slug>.mjs`
(content track owns those files), then `node scripts/sync-longlive-tracks.mjs`
regenerates `tracks.generated.ts` (also runs automatically on `prebuild`). The
UI shows only songs that have a sourced note — never an empty placeholder row.
Beyond the note, a seed track can carry (issue #440):
- **Essential facts** — `slug`, `release`, `releaseDate`, `writers`,
  `producers`, `isSingle`, `singleReleaseDate`, `themes`. Grouped by the
  generator into `TrackNote.facts` and rendered as the facts card on the
  song's `TrackDetail` page. A dated `singleReleaseDate` implies single
  status.
- **A dossier** — `dossier: { whyItMatters, meaning: { confirmed, supported,
  fanTheories }, connections, live, voices, sources }` (shape: `TrackDossier`
  in `types.ts`). The generator DROPS a dossier whose `sources` is empty.
  Meaning tiers are structurally separated and render with the site's
  existing pill language (accent fill = confirmed, solid border = supported,
  dashed border = fan theory) — never blend a fan reading into a confirmed
  tier. `connections` entries are `{ relatedId, label, why }`, where `why`
  must explain the relationship; `song:<slug>` ids resolve against the whole
  track guide (slugs must stay globally unique — tested), `moment:<id>`
  against era content, and unresolvable ids are skipped silently (also
  tested against real data, so a typo fails CI rather than shipping dead).

**Mark a moment as rumored / add rumor entries (the rumor tier, 2026-07-19):**
for a hot topic where solid sourcing is thin (the MSG wedding was the pilot),
never let reported claims read as fact and never leave the page quietly thin.
Two structural tools, both authored on the seed row in
`supabase/seed/content/<era-slug>.mjs` (or the story's own file beside it) and piped through
`scripts/sync-longlive-content.mjs`:
- **Whole item rests on unconfirmed reporting** → set `confidence` to one of
  the 8 shared levels (below `official`/`confirmed_interview`, the
  `CONFIRMED_TIER` in `types.ts`). `MomentDetail` stamps it twice, compactly
  (owner 2026-11-09, matching the live news detail; the full-width dashed box
  of 2026-07-19 is gone): a dashed `role="note"` chip under the title
  (`ConfidenceBanner`) and a footer line above the sources (`ConfidenceNote`)
  — "Reported — not confirmed" / "Rumor — unconfirmed" / "Debunked" —
  naming the first source's outlet (keep the outlet that reported the claim
  FIRST in `moment.sources` on sub-confirmed items). The qualifier follows
  the item to its other surfaces too: an "Unconfirmed" chip on the era-feed
  card (`MomentMeta`), the same chip (`Qualifier`) on its search result, its
  "Keep reading" and "From the Eras" rows, its Proposal beat and its timeline
  hover card, and in outbound share copy (`momentShareCopy`) "Unconfirmed: "
  before the title plus a `[reported — not confirmed]` marker in the text.
  Confirmed items (no `confidence`) are
  unchanged everywhere.
- **Confirmed core + a rumor cloud around it** → keep the confirmed narrative
  in `moment.context` and add `moment.rumors` entries (`claim` ≤400 +
  `reportedBy` + `reportedOn` ISO date + `status` + `url`, optional `note`
  ≤400 — shape: `RumorNote` in `types.ts`). They render in the visually
  distinct dashed "What's rumored" section after the narrative (which gains a
  "What's confirmed" header), each badged by `status`
  (`unconfirmed` / `partially_confirmed` / `confirmed` / `debunked`) — update
  the status as facts land instead of deleting the entry. Every rumor names
  who reported it; estimates say so in `note`; nothing is ever fabricated.
  The 2026-07-04 hard ban carries over verbatim: NO speculation about
  sexuality, family, or identity — a rumor entry is an outlet-reported claim
  about a public event, never the app's own private-life speculation. Rumor
  `claim`/`note` prose flows into the content engine's text checks like any
  other prose (corpus `texts`).
  The generator drops an unattributed/undated entry and
  `npm run validate:content` makes that a hard error. The content engine's
  `content.rumor-gap` checker flags high-visibility moments that are thin on
  sourcing and have neither treatment.

**Add/edit a theory or easter egg (era guide):** author it in
`supabase/seed/theories/<era-slug>.mjs` (content track owns those files; a
valid `confidence` + `outcome` + ≥1 source are REQUIRED or the record is
dropped), then `node scripts/sync-longlive-theories.mjs` regenerates
`theories.generated.ts` (also runs on `prebuild`). Rendered by `TheoryGuide`.

**Add/edit an official video (era rail):** author it in
`supabase/seed/videos/<era-slug>.mjs` (≥1 source REQUIRED; the YouTube id is
extracted from the oEmbed media entry / `officialUrl` — verify per §5.5), then
`node scripts/sync-longlive-videos.mjs` regenerates `videos.generated.ts`
(also runs on `prebuild`). Rendered in the chronological era feed
(`era-feed.ts` → `EraSection`, §7) and, when its title exact-matches a
track-guide song, inline in `TrackGuide` (`track-video.ts`, §7 Track guide
row) — the dedicated era-bottom videos rail component was deleted 2026-08-13
(its rail duplicated what the feed already showed). A work with no verified
embed does not render at all — it is hidden until an upload is added (§7,
playable-first). So if a card you authored isn't showing
up, check its `media` / `officialUrl` first.

**Link-out cards can carry a poster still (#7378).** A work with no embed but a
verified `watchUrl`/`platform` pair (#3476) renders as a "Watch on {platform}"
link. Give it an optional `posterVideoId` (the YouTube id of the work's
OFFICIAL trailer or promo, verified per §5.5) and `VideoMomentCard` shows that
video's thumbnail above the link: same 16:9 frame as `VideoPoster`, no play
glyph, linking to the same `watchUrl`. It is a picture only: `youtubeId`
stays null and the record stays a link-out. A thumbnail that fails to load
falls back to the text-only link (`useStillFallback`). The media gate counts
a well-formed `posterVideoId` as media for a video record.

**Add an APPEARANCE (talk show, award speech, speech, press event):** same file,
same pipeline — use the `appearance()` helper in
`supabase/seed/videos/_appearance-helpers.mjs` and pick the `kind` by what the
viewer sees, not what the event was called (full semantics in
`videos/_example.mjs`; the two families are documented on `VIDEO_KINDS` in
`packages/shared/src/vault-types.ts`). Five rules that are not negotiable:
- **Taylor herself must be the on-screen participant** (Joey, 2026-08-12: "it
  should only be Taylor"). An announcement or news segment ABOUT her — however
  big the news, however honest the card — is a timeline moment, never a
  Videos-rail record. The Time Person of the Year TODAY reveal was removed on
  exactly this line; a test bans its video id from the rail.
- **Official uploads only.** The upload must belong to whoever owns the footage
  — the show, the network, the awards body, or the outlet that filmed it. A fan
  archive can be a timeline *source*; it is never an `officialUrl`. If the only
  surviving copy is a re-upload, the appearance stays a timeline moment and off
  this rail. (10 of the 31 researched in PR #2035 are in exactly that state.)
- **Verify before commit** (§5.5), and record oEmbed's real `author_name` as the
  channel — several manifest "official" labels turned out to be fan archives.
- **Don't duplicate the moment.** An appearance usually already exists as a
  timeline moment; the video record is the watchable half. The Videos filter
  de-dupes the two by `youtubeId`.
- Seed files must stay **provably inert** (`scripts/check-content-inert.mjs`) —
  no array spread, no member access. That is why `appearance()` takes a complete
  `sources` list instead of merging one in.

**Add/edit an Era Secret (#688):** author it in
`supabase/seed/era-secrets/<era-slug>.mjs` (`{ eraSlug, secrets: [...] }`; each
secret needs a kebab `slug`, `title`, `secret`, and **≥1 real source** — the
generator DROPS any secret with no source, and `npm run validate:content` makes
a missing source a hard error, so no invented fact can ship), then
`node scripts/sync-longlive-era-secrets.mjs` regenerates
`era-secrets.generated.ts` (also runs on `prebuild`). Rendered by
`EraSecretCard` at the top of every `EraSection`, one per era entry, rotating on
a deterministic daily cycle (`dailyEraSecret`). Optional `deeperLink`
(`song:<slug>` / `moment:<id>` / `egg:<id>`) is resolved by
`resolveEraSecretLink` — `song:`/`moment:` navigate, anything unresolvable
(including `egg:`) degrades to no link rather than a dead one.

**Add a new thread:** add its data + a `ThreadMeta` entry to `THREADS`, add a
`case` to `threadPoints()` returning `ThreadPoint[]` (§5.1), render its cards
inside `<ThreadItem>` (§5.2), and add it to `CROSSING_THREADS` if it should
appear in pivots/crossings (§5.4).

**Add an Easter egg:** add an `EggNode` to `EGG_NODES`, classify it in
`MOTIF_MEMBERSHIP` (§5.3), and optionally add `EGG_LINKS` to connect it on the
constellation.

**Add a clue pair (The Decode):** add a `CluePair` to `CLUE_PAIRS` in
`lenses.ts` (plant + payoff, `confirmed` flag, sources).

---

## 9. Current state / known gaps

### Media-aware video interleave (video-first slice 1)

- Over the last 7 days, `interleaveRecentVideo` (`media-interleave.ts`) lifts a
  video above text/image cards once two of them have run in a row, counted in
  rendered cards (a same-day cluster is one card). Older cards keep pure recency.
- It runs inside `buildEraStreamViewModel` after clustering and only when
  `interleaveNowMs` is passed. `EraSection` sets that in a mount effect, so SSR and
  the first client render are pure recency (no hydration mismatch).
- Web only for now: the snapshot builder (`reader-snapshot/build.ts`) and the mobile
  stream pass no clock, so mobile stays on pure recency. Reversible: pass a clock
  there to turn it on.
- `TimelineScrubber` drops anchors a lifted card makes non-monotone
  (`dropDisplacedAnchors`).

### Reader data flow (One UI WP2.2)

- The web reader reads content only through the `ReaderSnapshot`: the web
  provider (`lib/longlive/reader-snapshot-provider.tsx`) builds the CORE
  snapshot from `baked-modules.ts` (`fromBakedCore`) and exposes it through
  the `@swift2/ui` context; components call `useReader()` (or
  `createReaderQueries`) and never import the content modules.
- Extension domains (merch, songMoods) attach in the lazy merch chunk via
  `ReaderExtensionsProvider` (`@swift2/ui`); components read them with
  `useMerch()` / `useSongMoods()`. The main route never holds them, and no
  component is allow-listed in `eslint.config.mjs`.
- Server-only code (API routes, `*.server.ts`, `vault-wiring.ts`) may still
  use the module-global accessors and injected wrappers; shared helpers take
  their data as a required parameter.
- Enforcement: `eslint.config.mjs` bans the old accessors, baked/`*.generated`
  modules and injected `@swift2/experience` wrappers in
  `apps/web/components/longlive/**` and `packages/ui/**` (tests and
  `*.server.*` exempt); `packages/ui/src/reader-lint-ban.test.ts` proves it.
- Out of scope (PM ruling 2), still module-global readers: server API routes
  (`app/api/{mood,og,share-card}` via `vault-wiring.ts`), native screens
  (`apps/mobile/lib/*-data.ts`) and the WP0.5 spike. They retire with native
  retirement (WP2.13/C5).

- Content in `content.ts` is a mix of hand-curated items plus a generated
  sync (`content-vault.generated.ts`, `VAULT_RAW`) produced by
  `scripts/sync-longlive-content.mjs`, which runs automatically as a
  `prebuild` step (`apps/web/package.json`) on every build/deploy. It reads
  the **local `supabase/seed/content/**` files** — the repo is the source of
  truth, so a merged content PR is live on the next deploy with no
  credentials or re-seed step (see `docs/decisions.md` 2026-07-17, which
  supersedes the 2026-07-08 DB-first order after it served stale content).
  Setting `LONGLIVE_SYNC_SOURCE=db` makes the build read the live Supabase
  `month_item` table first instead (seeds as fallback) — only useful if the
  DB ever carries content the repo doesn't. Either way the UI stays static
  (build-time read, no live per-request DB call — see cost discipline in
  `CLAUDE.md`). The per-album track guide follows the same pattern:
  `scripts/sync-longlive-tracks.mjs` (also a `prebuild` step) reads
  `supabase/seed/tracks/**` (opt-in: live `track_note` table) and writes
  `tracks.generated.ts` (rendered by the `TrackGuide` overlay). The
  theories and videos pipelines follow the same pattern (audit T1):
  `scripts/sync-longlive-theories.mjs` (`supabase/seed/theories/**`, opt-in
  live `theory` table) writes `theories.generated.ts` (rendered by
  `TheoryGuide`), and `scripts/sync-longlive-videos.mjs`
  (`supabase/seed/videos/**`, opt-in live `video_work` table) writes
  `videos.generated.ts` (rendered in the era feed and, per-song, in
  `TrackGuide` — see §7 and §8; there is no dedicated videos-rail component
  any more). The Era Secret pipeline
  (#688) follows the same shape but is **seed-only** — there is no `era_secret`
  DB table today, so `scripts/sync-longlive-era-secrets.mjs` reads
  `supabase/seed/era-secrets/**` and writes `era-secrets.generated.ts`
  (rendered by `EraSecretCard`). Coverage: **11 of 12 eras** carry 5 sourced
  secrets each (55 total); **the Life of a Showgirl (`tloas`) has no
  era-secrets seed yet** — that's the authoring residue (a content gap, not
  fabricated filler), and the card renders nothing for that era until it's
  authored. The tours and releases seed pipelines
  (`supabase/seed/{tours,releases}/**`) are **not yet synced at all** —
  that's still a gap, tracked as follow-up.
- The `lib/vault.ts` / two-tier Supabase serving path in
  `docs/architecture.md` (live DB reads, not a static sync) is **not**
  wired into this experience yet.
- **OS-014 (2026-09-05, `docs/specs/2026-09-05-one-source-three-surfaces.md`
  §6):** the eight `apps/web/lib/longlive/*.generated.ts` files above (3.6 MB)
  are no longer committed to git — they are gitignored, build-time-only
  output of `npm run sync:content` / `prebuild`, identical to what they always
  were on disk, just never checked in. This is intentionally the narrower of
  two options weighed for OS-014 (a Fable ruling recorded on kanban task
  t_61250204 chose it): the literal "web reads the bundle via
  `packages/content`'s loader" architecture the spec describes would require
  first breaking a real circularity — `scripts/build-content-bundle.mjs`
  (OS-011) builds the bundle BY IMPORTING these same `lib/longlive/*.ts`
  modules (and therefore their generated RAW data), so those modules cannot
  simultaneously read FROM the bundle without extracting their enrichment
  logic (`build()`, `defaultThreadIdsForTags`, the playable-video filter,
  milestone derivation, the merch catalogue construction) into a
  bundle-builder-side module with no dependency on `apps/web`. That is a
  separate, larger redesign (tracked as a follow-up, OS-014b) with its own
  regression surface across all 8 domains; OS-014 itself ships the
  narrower, zero-risk win the card's Done-when bar actually asks for
  (`git ls-files | grep generated.ts` empty, `npm run build` unchanged,
  no pixel changes) without touching `scripts/build-content-bundle.mjs`.
  `npm run sync:content` / `prebuild` are unchanged; `scripts/sync-longlive-
  *.mjs` and the other generators keep running exactly as before, just
  writing to files git no longer tracks. `scripts/check-generated-in-sync
  .mjs` (whose whole point was catching a *committed* vault drifting from a
  seed edit) is retired for these eight files since there is no longer a
  committed copy to drift — the sync scripts remain the single derivation
  path from `supabase/seed/**`, so a content PR that doesn't run
  `sync:content` locally still gets the freshly-generated data at the next
  `prebuild`/CI build, never a stale one.
- Media coverage: all 12 eras carry `Era.media` Spotify album metadata, but it
  is unrendered as of 2026-08-13 (decision 2, `docs/decisions.md` — the era
  page has no first-party Spotify playback by design; see §5.5/§7/§8). 10
  signature moments have YouTube videos. 1989 + folklore point at
  original/deluxe (not Taylor's Version). Taylor's Version rerelease-video
  placement is no longer pending: the 2026-08-25 era-by-date decision puts
  each video in the era containing its real publish date, never the original
  album's era.
- Track-video pairing (`lib/longlive/track-video.ts`): 48 of 244 track-guide
  songs pair with an official video today, all `music_video` kind — an exact
  title match against `VideoNote.relatedSongs` (or the video's own title), no
  fuzzy matching. The rest show no play control in `TrackGuide` (#2051 — no
  control beats a wrong one).
- Persona bylines (#462, `docs/specs/2026-07-11-persona-authors-copy-desk.md`): moments carry a derived `author` (Theo/Loren/Vera/Deb) stamped by `sync-longlive-content.mjs` via `routeAuthor()` (`packages/experience/src/copy-desk/`); track dossiers and the theories guide are bylined Theo / Loren from the same table. `Byline` renders in detail headers only (feeds stay clean) and links to `/desk`. Not yet bylined: videos, tours/releases tables, hand-curated items without a seed category.
- Clue Web "explore" constellation label overlap in dense clusters is a known
  polish item (collision-avoidance not yet implemented).

Keep this file current in the same change that alters behavior here — it is the
handoff contract for the next AI (v0, Claude Code, or Codex).
