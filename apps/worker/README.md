# @swift2/worker — News/Current pipeline (V2, issue #468)

One-shot: ingest → cluster/dedupe → classify/rank → verify → store → extract/
screen/write (Current tier). Run once, exit — no resident process. Scheduled
by `.github/workflows/news-worker.yml`.

Full design: `docs/proposals/2026-07-07-news-pipeline-architecture.md`.
What's actually decided vs. still open: `docs/decisions.md`, 2026-07-18 entry
("News/Current pipeline (V2, #468)... DRAFT, pending Wyatt").

## Running locally

```
cp apps/worker/.env.example apps/worker/.env   # fill in the values, see comments
npm run news --workspace @swift2/worker
```

## Env vars (see `.env.example` for where each comes from)

- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` — this project's existing
  Supabase project, a different credential shape than `SUPABASE_DB_URL`
  (which the `db:migrate`/`db:seed:*` scripts already use via `pg` directly).
- `OPENAI_API_KEY` — optional. Unset means the classify stage runs entirely on
  the deterministic rule-based classifier.
- `CLAUDE_CODE_OAUTH_TOKEN` — Claude subscription auth for `src/extract/`.
  The workflow scopes it to the pipeline step; locally, install Claude Code
  and set the token in `apps/worker/.env`. Missing auth defers the cluster for
  the next cycle instead of dropping it. `CLAUDE_CODE_OAUTH_TOKEN_BACKUP` is
  optional and is used only for P0/P1 calls after the wrapper detects a limit
  on the primary token; P2/P3 calls pause until the primary resets.
- `NEWS_CYCLE_STATS_OUT` — optional path. When set, the worker writes one
  counts-only JSON document at the end of the cycle (or `ok:false` with empty
  stats if the cycle throws): `{ "at": "<ISO time>", "ok": true, "stats": { … } }`.
  `stats` is the printed `cycle complete` object plus `warningCount`, passed
  through `scripts/lib/cycle-stats-sanitize.mjs`, which keeps only finite
  numbers, booleans and one-level number maps (reason counts) under keys
  matching `^[A-Za-z0-9_:.\-]{1,80}$`; strings, arrays and deeper nesting are
  dropped, so no headline, URL, outlet or error text can reach it. The one
  host-keyed map, `imageRejectedHosts`, is published only as
  `imageRejectedHostsTotal`. The file is
  PUBLIC once published. `news-worker.yml` rolls it via
  `scripts/news/roll-cycle-stats.mjs` (7 days, max 300 cycles and 800 KB) into
  `docs/content-ops/news-cycle-stats.json` on the `news-digest` branch. A write
  failure only logs one line. Unset = nothing written.

## What ships in this pass

- Schema: `supabase/migrations/20260718120000_news_init.sql`.
- One adapter: RSS/Atom (`src/sources/rss.ts`) — zero cost, no API keys, no
  ToS ambiguity. Source research for Reddit/X/YouTube/Bluesky/etc lives at
  `docs/proposals/2026-07-18-news-source-research.md`; wiring those up is a
  separate pass (each has real auth/ToS/cost tradeoffs to work through).
- Full cluster → classify → verify stages, all stage-isolated (one bad feed
  or one LLM hiccup never aborts the cycle).
- `news_source` is seeded with 10 publisher tag/topic feeds + Google News
  search (`supabase/migrations/20260719180000_news_sources_seed.sql`,
  `20260719190000_news_source_google_news.sql`,
  `20260823010000_news_sources_seed_wave2.sql`) — run `npm run db:migrate`
  to apply. Validation: `docs/audits/2026-08-23-news-source-feed-validation.md`
  (`node scripts/validate-news-source-feeds.mjs` to re-check).
- First-party sources (Taylor's YouTube channel, site and store)
  come from `20261015000000_news_sources_primary.sql`. The
  UMG and Republic Records press feeds in it are retired
  (`20261202000000_news_source_retire_umg.sql`, `20261212110000_news_source_retire_republic.sql`).
- Eleven talk-show and awards YouTube channels are sources too
  (`20261202010000_news_sources_video_channels.sql`, video-first slice 6):
  tier `established`, normal cycle only, and only uploads that name Taylor
  Swift in the title (`requiredMention` + `mentionScope: "title"`,
  `src/sources/relevance.ts`). Every channel id is on the embed allowlist
  (`packages/shared/src/youtube-channels.mjs`), so the extract stage attaches a
  verified embed with the thumbnail as poster. Ingest drops a video the curated
  seed already cites (`src/sources/curated-videos.ts`). A channel is a source
  only once a migration adds its row; adding it to the allowlist is not enough.
  The Hollywood Reporter is the twelfth
  (`20261212100000_news_source_hollywood_reporter_video.sql`). Title-scoped sources
  also accept the hashtag `#TaylorSwift`.
- Clustering matches cross-outlet coverage of the same event, not just
  near-identical titles: canonical URL match, cheap-embedding cosine within
  48h, or shared named entity + date
  (`packages/shared/src/news/cross-outlet-similarity.ts`). Each cycle logs
  `news-worker: cluster: new_story ...` (closest candidate, cosine, shared
  entities, hours apart, same date) per item that formed a new story, then one
  `news-worker: cluster: summary ...`; same-event-gate holds log
  `held reason=same_event_gate:<reason>`.
  A merge may clear only a hold the copy-quality gate itself sets
  (`isQualityHoldReason`), or a judge hold `writing_quality:<x>` when the merge
  writes a rewrite the writing judge passed (`mergeMayClearHold`); a target held
  for significance, a cap, a retire or any other reason stays held, and a
  retracted target is never shown. Each merge logs `news-worker: dedupe: merged ...`,
  a kept hold `merge_kept_hold ...` and a released judge hold
  `merge_released item=<id> from=<reason>` (ids and reason codes only); the cycle
  summary counts `mergedIntoHeld` and `mergeReleased`. `mergeReleased` counts
  every held target that ends visible (quality cures included); the
  `merge_released` log line marks the writing-judge subset. A held item still absorbs
  new stories about its event (#7350).
  With `NEWS_WRITER_V2=on` and `NEWS_SIGNIFICANCE=on`, a story matched to an item held for importance
  (`not_notable:*`) or wording (`writing_quality:*`) does not merge into it at all: `src/extract/held-recovery.ts`
  judges the new story on its own facts and sources. If it publishes, the held row points at it (`merged_into`); if
  not, the held row stays as it was. Refused: redline text in the held item or in the new story's headline, tags, entities or facts (the final text is screened at the write), an event over 3 days old, an event another
  row has retracted, retired, capped or redlined, and any judgement after the model rejected the event twice (counted in
  `significance_verdict.recoveries`; a pass is not counted). An error after the judgement counts as a `v2_attempts` try. Logs: `news-worker: held_recovery action=<kept|matched_other|stand_alone|published> ...`;
  counters `heldRecovered`, `heldRecoveryRedirected`, `heldRecoveryKept` (by reason); a kept story's outcome is
  `merged` with detail `held_kept:<reason>`.
  A draft held only for its writing gets one extra rewrite with every fault fed back
  (`src/extract/writing-retry.ts`): `news-worker: writing_retry ...`, counters `writingRetries` and
  `writingRetryPassed`. `news-worker: writing_hold ...` logs each rejected draft's scores, reasons and a lead
  excerpt (`text=withheld`, with rule codes only, when the redline screen trips or the text rests on a refused outlet).
- Story-grouping rule v2 (`packages/shared/src/news/cluster-v2.ts`, switch in
  `src/pipeline/cluster-v2-shadow.ts`, docs/decisions.md 2026-12-02):
  `NEWS_CLUSTER_V2` = `shadow` (default when unset; an unknown value is shadow
  plus one warning), `off` (not computed) or `on` (v2 decides). Each cycle logs
  `cluster: candidates=<rows> window_h=72 stories=<n>` (a warning when rows is
  exactly 1000: the window may be truncated). In shadow, each item where the
  rules disagree logs `cluster: shadow ... current=<...> v2=<...>` with, for a
  v2 join, `rule`, `hours_apart`, `cosine`, `shared_rare` and `words`; in `on`
  each join logs `cluster: join` with the same fields. A v2 failure logs
  `cluster: v2_error` and the current rule's decision stands. The `cycle
  complete` log carries `clusterCandidates` and the `clusterShadow*` counters.
  The `new_story` lines always describe the current rule.
- Google News redirect links are resolved to the real publisher URL at
  ingest and re-tiered from `packages/shared/src/news/outlet-tiers.ts`'s
  domain→tier map (`src/sources/resolve-google-news.ts`); unresolved items
  stay `unverified`. Google News no longer HTTP-redirects, so links are decoded
  (old ids: embedded protobuf URL; new ids: signed `batchexecute`). Sources are
  re-resolved before extract, and `held-image-pass.ts` retries recent
  `missing_image` holds each cycle; the `cycle complete` log carries `gnews*`/`image*` counters.
- `src/extract/embed-pass.ts` runs at the end of each cycle (`NEWS_EMBED_PASS`, on
  unless `off`, `0`, `false`, `disabled` or `no`): a published live item whose story, or a story merged
  into it (`news_story.merged_into_item`, logged `via=merged_story`), gained a verified official
  video in the last 24 hours gets it as its embed (own-story sources must postdate the item, since its
  extraction already saw them; merged-story sources need not, since it never did, but their title must open with Taylor as its subject,
  `titleIsAboutTaylor`), and an embed whose video the
  curated seed now cites is removed. At most 5 attached per cycle; the
  `cycle complete` log carries `embeds*` counters and each change logs the item
  id, video id and channel. Both it and the manual `scripts/news/attach-live-video.mjs`
  (`video_pairs` input of the `correct-current-item` workflow, dry run unless `apply_video`)
  write through `src/extract/embed-attach.ts`.
- `src/extract/video-offer.ts`: when a story that is only a video is held, the embed pass offers the video, in that
  same cycle, to one live item about the same event: title about Taylor herself, at most 2 days apart, a shared
  distinctive word, then an Opus answer that must be "certain". At most 3 a cycle; each logs
  `news-worker: video offer ... outcome=`. A match is stored in `news_story.merged_into_item`.
- The manual `scripts/news/correct-live-batch.mjs` (`batch` input of the same workflow, dry run
  unless `apply_batch`) applies a reviewed batch of corrections to live items; its merge calls
  `markDuplicateMerged`, `unionSources` and `bestSourceTier` from `src/extract/write-knowledge.ts`.
- Fresh-draft checks (`NEWS_WRITER_DRAFT_CHECKS`, on unless `off`, `0`,
  `false`, `disabled` or `no`; read by `src/extract/compose-post.ts`, not set
  in the workflow; the hourly live cycle only: `composeForStory` and
  `rewriteMergedForStory` opt in with `draftChecks: true`, while backfill,
  shadow and the harness never run them): the two-pass writer's draft is also checked for stock
  closers, process text and "is said to"-style hedges
  (`packages/shared/src/current-item-draft-checks.ts`). Process text is strict:
  the one existing rewrite names it, and a second trip holds as
  `writing_quality:<reason>`. Stock closers and said-to hedges are advisory:
  they can improve a post but never hold one. If the rewrite does not publish,
  `composePost` judges the original draft as before. Each trip logs
  `news-worker: draft check story=... check=... matched=...`, and the
  `cycle complete` log carries `draftCheckTrips` and `draftFallbacksToOriginal`.
  Stored rows are never checked. One more strict check, `oscar_not_nominated`
  (`packages/shared/src/current-item-oscar-status.ts`): a story whose facts say a song or film
  qualified for the Oscars, and report no nomination that could be this one, may not state that Taylor or
  her work is nominated for an Oscar, headline included. It stays silent when in doubt.

- Extract stage (`src/extract/`, PLAN.md Stage 3): Claude Code runs
  `claude-haiku-5-5` through the subscription wrapper with structured output.
  News extraction and same-event dedupe are P1; the worker theory helper
  defaults to P2, while the standalone `theory-miner.yml` caller explicitly
  runs it as P3. Content backfill inherits the P1 news-extract priority.
  Results are screened through `packages/shared/src/redline.ts`'s
  `screenTopic()`, written to `current_item`/`fan_signal`/`live_theory`, and
  projected into `knowledge_doc tier='current'`. Facts are screened one by one
  (`src/extract/fact-redline.ts`): a hit drops that fact, or the whole story
  (`skipped: redline`) when its headline or lead rests on it. The shared extract ledger is
  capped at 150 calls/run and 600/day (`usage_daily(scope='extract')`); over
  cap defers work, never drops it. Run-summary poster
  (`scripts/knowledge-engine/run-summary.mjs`) exists but is not called by the
  workflow yet.

## Story-source write design

The worker plans one source row per distinct article, then per normalised
publisher host; the best tier and direct URL win while the publisher's display
name remains the stored label. Unresolved Google News publishers use `unknown`
and never contribute to verification. A Google News item's publisher comes from
its `<source url="…">Name</source>` element (name and site), else from the
` - Publisher` title suffix with the site looked up by exact name in
`packages/shared/src/source-tiers.ts`; `candidateFromRaw` applies the same
`readPublisher` to stored raw items, so the feed's own name is never the outlet
when a publisher can be derived. For a link still on `news.google.com`,
`candidateFromRaw` carries that site as `labelUrl` rather than publisher
identity. The label names and folds stored rows, while counting
(`independentStorySources`) strips only `labelUrl`; all other candidates follow
the same identity path as before. Thus tier, `source_count` and
`verification_status` are unaffected, and only a resolved publisher link earns
a tier or corroborates.

Gossip outlets (`packages/shared/src/refused-outlets.ts`, one list by host and name)
are never a source. The extract stage drops their articles, links, lead picture and
facts before the floor; a story only they carry, or whose headline rests on them, ends as `held: refused_outlets_only`
and is queued again when another outlet reports it (`src/pipeline/story-source-reopen.ts`).
A picture one of them supplied to Yahoo's CDN (`media.zenfs.com`, `s.yimg.com`) is refused by `isRefusedImageUrl`,
the check the seed gate uses: it is dropped at ingest, and image resolution moves on to the next source's page (five pages at most, never a refused outlet's).
The live feed drops their credits and facts again when it is read.

Before writing, planned rows collapse again by the database conflict key
`(story_id, outlet_name)`. The worker upserts those winners, then deletes only
superseded ids whose stored conflict key is neither kept nor present among the
upserted keys. This ordering prevents an upserted row from being deleted by its
old id (#5938). It is safe only under the workflow's single-concurrency group;
concurrent cycles could delete a row that another cycle just updated.

Finally, verification rereads the rows actually stored. Corroboration requires
at least two distinct articles from at least two distinct normalised hosts; one
syndicated or wire article can never corroborate itself.

## Extract outcomes on `news_story` (#7346)

Each cycle the extract stage writes what it last did with a story onto the story row
(`src/extract/extract-outcome.ts`; latest decision wins): `extract_outcome`,
`extract_detail` (a reason code, `[a-z0-9_:]`, at most 80 chars), `merged_into_item` (the
item a merge targeted, and also the item that absorbed a discarded story's sources; no
foreign key, because `current_item.story_id` already references `news_story` and the cycle
would break restore order, so it can point at an item later deleted: left-join it),
`extract_sources` / `extract_hosts` (source and distinct-host counts at the decision)
and `extract_at`. A failed write is logged and counted (`outcomeRecordFailed`), never an
error; before the migration it is skipped and counted as schema-pending.
`extract_at` is when the outcome was last recorded; it is not `extracted_at`, which is
when the story left the pending queue.

| `extract_outcome` | `extract_detail` | When |
|---|---|---|
| `item_written` | — | a servable `current_item` row was written |
| `held` | hold reason, `same_event_gate:<code>`, `not_notable:*` or `screened_out` | a held row was written, or the same-event gate held the story |
| `held` | `headline_only` | every fact only repeats a headline (no row); queued again when a new link joins the story |
| `below_tier_floor` | the worth-gate reason | the two-source / tier floor held it (no row) |
| `merged` | — | folded into an existing item (`merged_into_item`) |
| `discarded` | see below | not published as its own item |
| `attached_to_video` | — | attached to a curated video |
| `skipped` | the model's skip reason; `theories_only` (only fan theories came back) or `no_current_item` | no item to publish |
| `deferred` | `extract_unavailable`, `missing_facts`, `writer_deferred`, `judge_deferred`, `significance_deferred`, `merge_rewrite_deferred`, `writer_budget_exhausted` | left pending for a later cycle |

`discarded` details (`dedupe-gate.ts` sets `outcomeCode`; the stage maps the rest):

| `extract_detail` | Path | `merged_into_item` |
|---|---|---|
| `no_new_info` | the same-event gate found no new information, or the fact merge added no fact | the matched item |
| `duplicate_of_moment` | same event as a curated moment | — |
| `legacy_item_vs_v2_original` | a legacy item matched a v2 original | the original |
| `merge_target_missing` | the matched item was not among the loaded candidates | the matched item |
| `merge_call_failed` | the merge model call threw | the matched item |
| `merge_unavailable` | the merge model was unavailable or capped | the matched item |
| `merge_limit` | the merge output exceeded its length limits | the matched item |
| `merge_failed` | reading or writing the original failed (nothing merged) | — |
| `gave_up` | the last retry was used (`v2-retry.ts`); the story is marked extracted and never retried | — |

## What's explicitly NOT in this pass (see the architecture proposal §9)

No `/current` UI surface, no notifications, no Reddit/X/YouTube/Bluesky
adapters, no user-report/moderation loop. All deferred by design, not by
oversight.

## Where this output actually goes (there IS a place for it — 2026-07-18)

No `/current` page exists, but that doesn't mean nothing can be published
from this yet: `docs/content-ops/intake.md` is the real destination.
`news_story` rows this worker produces are **candidate leads**, not
publishable copy — a human/content session still triages, re-verifies
sources, and re-writes each in fan-editor voice before it ships, landing as
a normal dated moment in **whichever era is current/ongoing** (named in
`intake.md`). Same rule regardless of origin: a lead from this worker gets
exactly the same re-verification as one Joey drops by hand or one ChatGPT
drafted — never a paste-through, no matter how confident its
`verification_status` looks.
