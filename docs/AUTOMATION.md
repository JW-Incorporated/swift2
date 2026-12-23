# AUTOMATION.md — everything that runs by itself

**Read this first for anything scheduled.** The index of the automated
routines keeping longlivets.com running: *what runs, when, why, and where its
real documentation lives*. It duplicates none of that documentation and
overrides none of it — [`CLAUDE.md`](../CLAUDE.md) is the authoritative
operating manual, and where two docs conflict this file says so rather than
picking a winner.

**It does not list every workflow.** The complete list of every job that runs
on a clock is `scripts/watchdog/cadence-registry.json`, which CI holds to the
workflow files. On 2026-12-23, 64 of the 143 workflow files had no row here
(every `routine-*.yml` desk is in Tier 2 under its desk name only);
`npm run check:doc-drift` lists them (`AUTOMATION_UNDESCRIBED` in
`scripts/lib/doc-drift-rules.mjs`), fails a PR that adds a workflow without a
row, and lets that list only shrink.

- Owner: the repo (any desk may propose changes by PR).
- Last full audit: **2026-08-31**, written up in two companion files so this
  index stays a reference rather than a report:
  [`doc-quality`](automation/doc-quality-2026-08-31.md) (per-routine
  documentation quality + every doc reference pointing at a routine or cadence
  that no longer exists) and [`review`](automation/review-2026-08-31.md)
  (overlaps, retirement candidates, gaps, seven recommendations).
- **Fires on its own:** GitHub Actions workflows (cron, PR, push, or issue
  triggered), the product's Vercel Cron job, and 2 Dependabot update
  schedules. The old Claude desk-routine fleet has **0 enabled triggers** as
  of 2026-09-06; its work is retired or superseded by Actions callers such as
  the four quality-and-integrity workflows listed below.
- **Manual-only: 14 workflows**, `workflow_dispatch` and nothing else, badged
  **MANUAL** below. They never fire by themselves and are **not** counted as
  scheduled routines; most sit behind a typed confirmation because they spend
  money, call a vision model, or delete something live. Indexed anyway,
  because what *can* run matters when auditing blast radius.
- Counting unit is *one independently-triggered thing*, not one file:
  `.github/dependabot.yml` contributes two separate `updates:` entries with
  their own cadences, and `watchdog.yml`'s two crons are one workflow. The
  former Claude desk-routine registry is historical: [`agents/runners.md`](agents/runners.md)
  records 23 retired standing-fleet triggers (24 rows including the
  self-retiring `swift2 Getty purge` one-shot), all disabled on 2026-09-06.
  The active migrated callers are GitHub Actions workflow files, not Claude
  dashboard triggers.

---

## The three tiers (this is the architecture already in use)

The repo runs on a deliberate split, stated as a standing rule in
[`CLAUDE.md`](../CLAUDE.md) § Cost discipline:

> **Freshness on Actions, judgment on routines** — a scheduled GitHub Action
> keeps the site/bot's data current and never depends on a founder's Claude
> account being logged in; a Claude routine only ever adds judgment on top of
> data an Action already produced. A routine going dark must never make the
> site stale.

| Tier | What it is | Runs on | Costs | Fails how |
|---|---|---|---|---|
| **1 — Actions (deterministic)** | `.github/workflows/*.yml`. Zero or near-zero LLM. Detects, files tickets, ships queued work, commits state, alerts. | GitHub's scheduler | Actions minutes | Loudly — a red run is visible in the Actions tab |
| **2 — Desk routines (judgment)** | Judgment desks now called by scheduled `routine-*.yml` GitHub Actions workflows. The retired Claude trigger registry, charters, and prompts remain as historical context in [`docs/agents/`](agents/). | GitHub's scheduler | Actions minutes | Loudly — a red run is visible in the Actions tab |
| **3 — Product runtime** | Cron built into the deployed product, not into CI. Today: exactly one, the notifications dispatcher. | Vercel Cron | Vercel plan | Silently, and **currently unwatched** — see [REC-1](automation/review-2026-08-31.md#rec-1) |

**Historical rationale for the split:** Karen (the content integrity engine)
went dark for 10+ days in August 2026 and nobody noticed — a Claude routine
left no trace here when it did not run. Karen's deterministic half became
`cie-scan.yml` for that reason. The 2026-09-06 migration moved its judgment
half, and the other desk callers, to scheduled Actions as well.

**Kill switch:** [`agents/README.md` § The kill switch](agents/README.md#the-kill-switch--pausing-the-org-gap-analysis-g10).
Instant per-tier stops: repo variable `SOCIAL_FREEZE` halts all posting;
`CONTENT_AUTOMERGE_FREEZE` halts all content auto-merge. `SOCIAL_VIDEO_ENABLED`
is narrower: unless it is exactly `true`, the poster sends a video item's
poster still as a photo instead of the video
([`social/pipeline.md`](social/pipeline.md), #7318).
`GROUP_POSTS_ENABLED` is the switch of the Facebook group cards: unless it is
exactly `true`, no card is made ([`social/group-posts.md`](social/group-posts.md)).
The daily Windows task `Long Live Facebook Comments Page` makes a page with comments
for posts by others. The task `Long Live Facebook Comments Quen` hands them to Quen, the
owner's local agent session, one at a time (7:50, 10:40, 12:10; one run a day posts), in a
Chrome profile kept for it. `SOCIAL_FREEZE`, a Facebook warning and the local stop file
`~/.longlive/groups/quen.stop` stop it, also between two comments
([`social/group-comments.md`](social/group-comments.md)).

### Paused lanes

Paused by the owner on 2026-12-12 until there is an audience
([decision](decisions.md)). **This is not a fault: do not repair, retry or
re-enable one without the owner's go-ahead.** One mechanism for all of them: the
workflow's job carries `if: vars.<SWITCH> == 'true'`, so with the switch unset or
`false` every start (cron, home clock, `workflow_run`, push, manual) is skipped
and costs no runner time. The home clock also stops dispatching it, and the
watchdog neither alerts on it nor counts it as healthy: it lists it as "Paused on
purpose" in the daily run summary (`scripts/ops/lane-pause.mjs`).

| Switch | Lanes | Why paused | Before resuming |
|---|---|---|---|
| `MERCH_EXTRAS_ENABLED` | `merch-fanmade`, `merch-fanmade-curate`, `merch-verify`, `merch-audit-detect`, `merch-matcher-authoring`, `merch-revenue` | no change a fan could see, revenue 0 | nothing |
| `MERCH_AWIN_SYNC_ENABLED` | `merch-awin-sync` | Awin has rejected the token (HTTP 401) since 2026-11-02 | a new Awin token (HUMAN-ACTIONS #150) |
| `TIDEWATCH_REPORT_ENABLED` | `tidewatch-shadow-report` | a daily shadow-week report nobody acts on. The collector `tidewatch` keeps running, and the watchdog took over this lane's two collector alarms (nothing started for 2 hours, 3 failed sweeps in 6 hours; `scripts/watchdog/tidewatch-check.mjs`). Its third, router-versus-classifier disagreement, is off while paused | nothing |
| `AWARENESS_LANE_ENABLED` | `community-awareness-scan`, `community-draft-replies`, `community-awareness-deliver` | Reddit blocks the runners, 0 threads found | a home relay (not `reddit-read`, which is interactive-only: `docs/research/reddit-read.md`); also set `COMMUNITY_REPLIES_ENABLED`, which reads the owner's ✅/❌ |
| `COMMUNITY_REPLIES_ENABLED` | `routine-community-answerer`, `community-reaction-poll` | no leads to draft, no cards to read | nothing; leads `community-inbox` files meanwhile wait as `new` |
| `COMMUNITY_CRAWL_ENABLED` | `community-crawl` | Reddit answers 429 on every sub, 0 bundles. This switch was `true` until it was set to `false` on 2026-12-13 01:43Z (`docs/ops/switch-ledger.md`) | a home relay (not `reddit-read`, which is interactive-only) |
| `MOBILE_AUTO_RELEASE_ENABLED` | `mobile-release` **on push only**; manual dispatch still works | the app has no public users | nothing; then dispatch it once to catch up |

**Resume:** `node scripts/ops/set-switch.mjs <SWITCH> true --reason "..."` and commit the
ledger line. **Pause again:** the same with `false`. Nothing else to edit.

Visitor link submissions still arrive as `link-submission` issues; while
`merch-fanmade` is paused nothing turns the merch ones into catalog candidates.
While push releases are paused `mobile-parity` treats "production is behind main"
as expected and still alerts on any iOS/Android divergence.

> **Account note.** The live fleet runs on Joey's account (verified
> 2026-08-27), and Joey's 2026-08-31 decision (D1=B) confirms that as the
> permanent, intended policy — the prior stated policy naming Wyatt's account
> was the stale half of the gap and has been corrected. See
> [`agents/runners.md` § Which account the routines actually run on](agents/runners.md#which-account-the-routines-actually-run-on--current-policy).
> Trigger IDs in the registry resolve against the live account.

---

## Home clock (the table that beats GitHub's late cron)

GitHub's own cron starts jobs hours late or not at all (Monday plan 13h and 21h late,
daily numbers up to 21h late, 2026-12-21). the 5-minute poll workflow runs
`scripts/ops/clock-dispatch.mjs` (`bot-chat-poll.yml` is the
primary caller, `watchdog.yml` the backup); it reads `scripts/ops/clock-table.json`
and dispatches each workflow on `main` unless a `schedule`/`workflow_dispatch` run
already started inside the entry's gap. Never run the script by hand. An entry:

| Field | Meaning |
|---|---|
| `workflow`, `minGapMinutes` | the file and the smallest gap between two starts (any schedule or dispatch start counts, so a cron start on time stops the clock) |
| `inputs` | workflow inputs sent with the dispatch |
| `runName` | count only runs with this exact run title (several modes of one workflow, or a replan that must not count) |
| `notBeforeUtc` | "HH:MM": not before this UTC time of the day |
| `weekdaysUtc` | UTC weekdays it may start on, 0 = Sunday (`[1, 2]` = Monday, with Tuesday as the catch-up) |
| `onlyOnDateUtc` / `notBeforeDateUtc` | one UTC day only / not before that day |
| `retryOnceAfterFailure` | one start inside the gap that concluded `failure` does not hold the next start; a second failure, a run still going, or a cancelled/timed-out/startup-failed start does. A failure in a late job (e.g. send-brief) also reruns the whole workflow, at most once (the weekly plan) |
| `disabled` | row kept but never dispatched (give `disabledReason`) |

Rule for adding one: **a double run must be harmless or held by a guard (two clock callers racing inside the same minute is the one gap, which is why the costly rows carry the guard and a gap well under a week).** Keep the cron as the
backup only if a second start is safe: `social-new-on-site` (same-day feed, no-op when
unchanged), `growth-snapshot` (rewrites the same day file; has a concurrency group) and
`social-tiktok-rehearsal` (a dry run, never posts). The two that are not harmless, the
Monday plan (a second plan PR and brief) and the Thursday loop (a paid Fable run), carry the
`once` job in their workflow: `scripts/ops/ran-this-week.mjs` holds back a **cron** start
when another run (a replan does not count) already started this ISO week. Manual and clock
starts always go. The weekly plan's run title is `routine-tree-weekly-plan (plan|replan)` for
this reason. Rows added 2026-12-21: weekly plan (Mon/Tue from 10:00, 5-day gap), growth
snapshot (from 11:05, 20h gap), new-on-site (from 07:41, 20h gap), Thursday loop (Thu from
14:07 and not before 2026-12-31), TikTok test (2026-12-21 only, from 14:41). Retire the TikTok
row after that day. `social-poster.yml` keeps its own dispatch rules. Not yet moved: the daily
`watchdog.yml` run (35 14 cron).

## Tier 1 — GitHub Actions (33 automatic + 12 manual)

Cadences are UTC. "LLM" = does this workflow itself call a model. Minute
offsets are deliberately non-`:00`/`:30` — see `watchdog.yml`'s header on this
repo's scheduling contention. **MANUAL** = `workflow_dispatch`-only; section
counts are `automatic + manual`.

### Gates and merge machinery (3)

| Workflow | Trigger | LLM | Mutates | Reviewed by | Docs |
|---|---|---|---|---|---|
| [`ci.yml`](../.github/workflows/ci.yml) | every PR + push to `main` | no | nothing | it *is* the gate | header (cost model); the required check is `build` |
| [`codeql.yml`](../.github/workflows/codeql.yml) | PR, push `main`, Mon 12:27 | no | security alerts | Paul Blart | [`agents/paul-blart.md`](agents/paul-blart.md) |
| [`auto-merge-content.yml`](../.github/workflows/auto-merge-content.yml) | PR events | no | enables auto-merge on allowlisted PRs | path allowlist + branch/author gate | header + [`.github/content-automerge-allowlist.txt`](../.github/content-automerge-allowlist.txt) |

`auto-merge-content.yml` is the single most load-bearing workflow here: it is
why desk routines can open a PR and exit instead of babysitting it (which was
~69% of all agent token spend before 2026-07-25).

### Routine failure triage (1)

| Workflow | Trigger | LLM | Mutates | Docs |
|---|---|---|---|---|
| [`bot-failure-triage.yml`](../.github/workflows/bot-failure-triage.yml) | `workflow_run` completed, every `routine-*` (listed explicitly; failure / timed_out, or cancelled on a turn cap) | no | one deduped `routine-failure` + `desk:ops` + `marjorie-filed` issue per workflow per UTC day (or a comment on it), adopts Tree's `desk:tree` receipts, starts `routine-marjorie-ask-response.yml` | [`agents/marjorie.md`](agents/marjorie.md) § Amendment 2026-10-05 |

Logic in `scripts/marjorie/routine-failure-triage.mjs`. Skipped, no issue: a cancelled run that is not a timeout, and a failed run in which EVERY failed job's annotation says the Claude plan usage limit is exhausted, and only while the parsed reset time is still ahead or within 15 minutes behind (a passed reset, no parseable reset, an unreadable annotation or any other failed job files as normal) (transient; the next scheduled run recovers; `reason: 'usage-limit'`, a `::warning::` names the run URL and reset time). The escalation prompt format for founder-only items in `scripts/marjorie/escalate.mjs`.

**Recovery auto-close** (`scripts/marjorie/lib/routine-failure-recovery.mjs`, run at the end of every `--sweep`): an open issue this script filed — `routine-failure` label AND its `<!-- routine-failure: <workflow> <day> -->` marker AND the exact `routine failure: <workflow> <day>` title (keys spelled once, in `lib/routine-failure-keys.mjs`) — is closed with a one-line comment naming the green run(s) once it has recovered **per trigger**: every failing run the issue records (body + triage's repeat-failure comments) is looked up for its event, and for each such event the newest completed `main` run of that same event (skipped/neutral ignored; a cancelled run blocks) must be a `success` newer than that event's last failure. A green manual dispatch therefore never closes a failing schedule, and an unreadable failing run keeps the issue open. Adopted Tree receipts and every other issue are never touched. Preview with `node scripts/marjorie/routine-failure-triage.mjs --recover --dry-run`. A failure that finishes after the day's latest issue was closed (by recovery or a human) files the next sequence — `routine failure: <workflow> <day> (2)`, marker `<day>#2`, linking the closed one — through the normal filing + dispatch path, so Marjorie is notified once per new failure. A failure that finished before the close only comments, as before.

### Watchdogs and freshness (5)

| Workflow | Trigger | LLM | Mutates | Docs |
|---|---|---|---|---|
| [`watchdog.yml`](../.github/workflows/watchdog.yml) | daily 14:35 + **hourly :05** | no | opens/closes `watchdog-alert` issues, emails founders; its daily chat-alarm sweep also closes stale `bot-chat-alarm` issues (`chat-alarm.mjs sweep`); hourly step also keeps the single `Pipeline health is red` alert in step with the cached verdict (`scripts/ops/pipeline-health-alert.mjs`) | header (very thorough); `docs/ops/status-page.md` |
| [`e2e.yml`](../.github/workflows/e2e.yml) | daily 13:05 + dispatch | no | nothing (Playwright against live prod) | header |
| [`a11y.yml`](../.github/workflows/a11y.yml) | daily 16:10 | no | nothing (axe/pa11y artifacts, non-blocking) | [`agents/laura.md`](agents/laura.md) |
| [`unowned-sweep.yml`](../.github/workflows/unowned-sweep.yml) | issue events + daily 15:20 | no | applies `needs-triage`, refreshes one ledger issue | [`ops/unowned-queues.md`](ops/unowned-queues.md) |
| [`backup-restore-drill.yml`](../.github/workflows/backup-restore-drill.yml) | monthly 1st 06:20 + PR touching `supabase/migrations/**` | no | nothing (scratch DBs only, no prod access) | [`backup-restore.md`](backup-restore.md) |

`watchdog.yml` is a set of independent checks, and it is the only
thing watching Tier 2. In file order: brief exists → brief was mailed → alert
founders → brief recovered → degraded answer propagation → **hourly prod smoke
check** → Vercel production deploy → latest `db-migrate.yml` run on `main`
(self-closing failure alert) → scheduled-workflow cadence view → PRs stuck on failing/missing
checks → Karen CIE ticket-filing freshness (`STALE_DAYS=9`) → `scripts/ops/normalize-desk-labels.mjs --apply` (keeps only the newest `desk:*` label on any open issue carrying 2+, so re-routes never read as `ambiguous`) → work-ownership →
Karen post-repair confirmation → news-worker rotation confirmation →
content-lane liveness (`vault/`, 36h) → Facebook export freshness →
knowledge-engine freshness. **Cadence, one registry (2026-12-22):** the scheduled-workflow cadence view reads `scripts/watchdog/cadence-registry.json`, where every scheduled workflow and every home-clock row declares how long it may go without a green run (or `unwatched`, with the reason) and what tells someone when it is green but produced nothing; it runs on every trigger, the hourly one included, and `check-cadence.test.ts` fails CI when a new scheduled workflow or clock row has no entry. The repeated-failure view lists clock-only workflows too and opens on the hourly pass, not only the daily one. `Watchdog: main is red` (`check-main-red.mjs`) pages the owner on the first hourly look that finds the newest finished CI run (`ci.yml`) of a push to main red. The watchdog itself is watched from outside: `marjorie-status.yml` opens `Watchdog: the watchdog itself is not running` when `watchdog.yml` has had no green run for 3 hours. The format output alarm (`check-format-output.mjs`, daily: a format, photo, news, reel, swipe post or story, drafted 0 or published 0 in its window; one alert per format, to the owner) counts outcomes per lane. The social silence alarms (`check-social-silence.mjs`, every trigger incl. the hourly one: nothing posted to Instagram, X or Facebook for 40h, or Tree green two days with no draft) replaced the daily 48h posting-gap step on 2026-12-21, which was too slow and would have paged twice for one outage. The stuck content PR alarm (`check-content-prs.mjs`, hourly) reports a content PR that is still open after 12 hours with a merge conflict, a red or missing `build`, as a draft, parked, or with auto-merge off; no label silences it, and `docs/agents/content-stuck-prs.md` says how each is repaired. The reel engine alarm (`check-social-engine.mjs`, `docs/social/results.md`) runs after the Facebook cross-post alarm; it also says so when nobody has read the Meta key's end date for three days. Two more alarms sit in `social-poster.yml` itself: failed posts (`post-failure-alert.mjs`) and an emergency stop that cannot be read (`freeze-read-alert.mjs`). Those two confirmations are expired scaffolding
still firing daily — see [the review](automation/review-2026-08-31.md#rec-5).

### Founder communications (1)

| Workflow | Trigger | LLM | Mutates | Docs |
|---|---|---|---|---|
| [`tree-mail.yml`](../.github/workflows/tree-mail.yml) | PR opened + dispatch | no | emails Tree's weekly plan; digest job applies `founder-mailed` | header — **but see [REC-5](automation/review-2026-08-31.md#rec-5), the header is stale** |
| [`marjorie-status.yml`](../.github/workflows/marjorie-status.yml) | hourly `:07`, push to main touching HUMAN-ACTIONS.md/`social/**`, dispatch (`health_force`), owner comment | no | rewrites the pinned `status-page` issue body; its first section is the pipeline-health verdict (`scripts/ops/pipeline-health.mjs`, cached in the body, recomputed every 6h while green and every run while not) | [`ops/status-page.md`](ops/status-page.md) |

Standing constraint (Joey, 2026-08-23): **at most 1–2 founder-facing report
emails total** — the morning brief and Tree's weekly report. A new one must
displace one of those, not add a third.

### Content engine (3)

| Workflow | Trigger | LLM | Mutates | Judgment partner (Tier 2) |
|---|---|---|---|---|
| [`appearance-discovery.yml`](../.github/workflows/appearance-discovery.yml) | daily 13:40 **and 21:40** | no | files `intake` issues; stages templated `social/queue/*.json` drafts | Content Shift / Vault Run lane 1 |
| [`cie-scan.yml`](../.github/workflows/cie-scan.yml) | daily 09:09 | no | files/dedupes `cie` tickets, commits the dated report to `docs/audits/engine/` | Karen (judgment half) |
| [`news-worker.yml`](../.github/workflows/news-worker.yml) | every 4h (`10 1,5,9,13,17,21`) | optional (OpenAI classifier; rule-based fallback) | `news_*` tables, `news-digest` branch (candidate digest, plus rolling counts-only `news-cycle-stats.json`, never failing the job) | News Triage routine |

These three are the clearest illustration of the two-tier model: each is the
deterministic detector for a desk that supplies the judgment.

### Social (6 automatic + 3 manual)

| Workflow | Trigger | LLM | Mutates | Docs |
|---|---|---|---|---|
| [`social-poster.yml`](../.github/workflows/social-poster.yml) | **every 30 min** | no | **posts live to X, Instagram, Facebook**; commits queue state | header (the `social-ledger` dedupe design) + [`agents/growth.md`](agents/growth.md) |
| [`social-draft-judge.yml`](../.github/workflows/social-draft-judge.yml) | a `tree/draft/*` PR touching `social/queue/` (`pull_request_target`), or a dispatch on main with `pr` | yes (judge + one rewrite) | commits signed `critique.judge` records to the draft branch, comments scores, dispatches `social-tree-approve.yml` on a clean pass | header + [`social/pipeline.md`](social/pipeline.md) § How the independent judge starts; both entry points pass the `resolve` job (`scripts/social/judge-target.mjs`) |
| [`social-judge-sweep.yml`](../.github/workflows/social-judge-sweep.yml) | **every 15 min** (clock-dispatched) | no | dispatches `social-draft-judge.yml` with `pr` for open drafts nobody judged, at most 3 per sweep; first adds the `social-draft` label to any Tree draft with queue files that lacks it (#7394) | header; exists because GitHub stopped starting `pull_request_target` runs here (#7355) |
| [`growth-snapshot.yml`](../.github/workflows/growth-snapshot.yml) | daily 11:05, and the home clock from 11:05 (cron is the backup) | no | commits `social/metrics/**`: followers for the brief's Growth bullet, the numbers of each post, and the reel mix and health files | header; `docs/social/results.md` |
| [`social-video-render.yml`](../.github/workflows/social-video-render.yml) | Sun 09:14, or manual with item ids | no | opens one PR (branch `social/video-render`, not auto-merged) adding library videos, their poster stills (Git LFS) and `social/library/videos.json` entries; **posts nothing** | header + [`social/pipeline.md`](social/pipeline.md) § Video; main only, ids reach the script through `env:` and a strict pattern; retire when video posting is switched off for good |
| [`social-reel-planner.yml`](../.github/workflows/social-reel-planner.yml) | daily 08:52 and by the home clock, or manual (`plan` by default; `rehearse` makes one reel and only uploads it) | no | makes at most one reel a day and four a week and hands it over as the artifact `reels-<run id>`; **posts and queues nothing** | header + [`social/reel-planner.md`](social/reel-planner.md); off until the repo variable `SOCIAL_REEL_PLANNER_ENABLED` is `true`, and makes nothing while no reel may become a draft ([`social/switching-on.md`](social/switching-on.md)) |
| [`social-reel-rehearsal.yml`](../.github/workflows/social-reel-rehearsal.yml) | **MANUAL** | no | **posts nothing**; runs one reel through its whole path, with `upload` also up to the last step before publishing on each platform | header + [`social/reels.md`](social/reels.md) § Rehearsal; main only; retire when reels are switched off for good |
| [`social-audio-search.yml`](../.github/workflows/social-audio-search.yml) | **MANUAL** | no | **posts nothing**; asks Instagram which songs of its licensed library our account may put on a reel | header; main only; retire when the question is answered |
| [`social-format-planner.yml`](../.github/workflows/social-format-planner.yml) | daily 09:17 and again 11:47, and the home clock; after each `social-reel-planner` run; or manual (`rehearse` by default: only uploads the pictures) | yes (captions) | one draft PR per daily story, carousel or reel (`tree/draft/*`, not armed), and per Day Math carousel while `SOCIAL_DAY_MATH_ENABLED` is `true` ([`social/day-math.md`](social/day-math.md)); a reel's video goes into the public store; the caption of a reel or carousel comes from a short model call (Claude key, at most 12 a day, [`social/captions.md`](social/captions.md)); **posts and approves nothing** | header + [`social/format-planner.md`](social/format-planner.md); off until the repo variable `SOCIAL_FORMAT_PLANNER_ENABLED` is `true` and the owner accepted the plan |
| [`social-tiktok-rehearsal.yml`](../.github/workflows/social-tiktok-rehearsal.yml) | manual, once a year on 12-21 14:41, and the home clock on 2026-12-21 from 14:41 (first: the day before reels start going to TikTok) | no | nothing: checks the Zernio key and the TikTok account, uploads a test clip and runs the service's dry run; **cannot post** | header + [`social/tiktok.md`](social/tiktok.md); main only, no inputs; retire once the poster posts to TikTok regularly |
| [`social-audit.yml`](../.github/workflows/social-audit.yml) | **MANUAL** | no | opens/refreshes one "IG media audit" issue (recommends, cannot delete) | header |
| [`social-delete-media.yml`](../.github/workflows/social-delete-media.yml) | **MANUAL** | no | **deletes live IG/FB posts** | header — ⚠️ agents are forbidden to run this |
| [`remove-x-site-screens.yml`](../.github/workflows/remove-x-site-screens.yml) | **MANUAL** | no | deletes two specific X posts | header — one-time cleanup, see [REC-5](automation/review-2026-08-31.md#rec-5) |

`social-poster.yml` is the only workflow that takes an irreversible public
action on a schedule. Its safety model is the `social-ledger` branch (dedupe
correctness does not depend on any PR merging) plus `SOCIAL_FREEZE`.

### Merch autonomy engine (7 automatic + 6 manual)

Spec: [`SPEC.merch-autonomy.md`](SPEC.merch-autonomy.md) · plan:
[`PLAN.merch-autonomy.md`](PLAN.merch-autonomy.md) · receipt:
[`ops/MERCH-PHASE-4-ACCEPTANCE.md`](ops/MERCH-PHASE-4-ACCEPTANCE.md). Every
scheduled merch lanes are zero-LLM except E6's bounded Tue/Fri matcher; other
lanes that spend money or call a model remain separate **manually confirmed**
workflows.

| Workflow | Engine | Trigger | LLM / spend | Mutates |
|---|---|---|---|---|
| [`merch-awin-sync.yml`](../.github/workflows/merch-awin-sync.yml) **PAUSED** | E0 | daily 07:53 | no | gated PR (advertiser map) + Actions cache |
| [`merch-verify.yml`](../.github/workflows/merch-verify.yml) **PAUSED** | E1/E2 detect | daily 09:46 | no | artifacts only |
| [`merch-fanmade.yml`](../.github/workflows/merch-fanmade.yml) **PAUSED** | E5 | daily 09:47 | no | files candidate issues |
| [`merch-official-sync.yml`](../.github/workflows/merch-official-sync.yml) | E4 | 08:17 + 20:17 | no | gated PR only when the catalog really changed, or once its `verifiedAt` stamps are 2 days old (the product page drops price and stock at 7); store-drop fact sheet |
| [`merch-audit-detect.yml`](../.github/workflows/merch-audit-detect.yml) **PAUSED** | E3 detect | Mon 15:24 + push to content paths | no | scoring-queue artifact |
| [`merch-audit-authoring.yml`](../.github/workflows/merch-audit-authoring.yml) | E3 author | **MANUAL** + typed `RUN_AUTHORED_VISION_AUDIT` | **vision model, $5/run cap** | artifacts + issues |
| [`merch-matcher.yml`](../.github/workflows/merch-matcher.yml) | E6 detect | **MANUAL** | no | deterministic handoff plan |
| [`merch-matcher-authoring.yml`](../.github/workflows/merch-matcher-authoring.yml) **PAUSED** | E6 author | Tue + Fri; manual overage or non-`main` dispatch needs typed `RUN_MATCHER_AUTHORING` | **vision + paid search, 2 runs/ISO week on `main`, 3 looks + 5 searches/run** | seed-only diff artifact -> isolated PAT author job |

The E6 two-run weekly cap is enforced only for runs dispatched on `main`:
GitHub Actions cache scope prevents a run on another ref from seeing main's
matcher-state cache. A non-main manual dispatch therefore fails unless the
operator supplies the same typed `RUN_MATCHER_AUTHORING` override used for an
intentional cap overage.
| [`merch-revenue.yml`](../.github/workflows/merch-revenue.yml) **PAUSED** | reporting | Mon 15:23 | no | gated PR (`docs/ops/MERCH-REVENUE.json`) |
| [`merch-terms-recheck.yml`](../.github/workflows/merch-terms-recheck.yml) | compliance | quarterly, 1st of Jan/Apr/Jul/Oct 15:17 | no | one review ticket per quarter |
| [`merch-e5-evidence.yml`](../.github/workflows/merch-e5-evidence.yml) | E5 evidence | **MANUAL** + typed `COLLECT_E5_EVIDENCE` | no (Etsy API) | artifacts only |
| [`merch-awin-directory-shortlist.yml`](../.github/workflows/merch-awin-directory-shortlist.yml) | E0 join | **MANUAL** + typed confirmation | no | artifacts only |
| [`merch-awin-directory-recommendations.yml`](../.github/workflows/merch-awin-directory-recommendations.yml) | E0 join | **MANUAL** + typed confirmation | no | artifacts only |

### Database operations (2 automatic + 2 manual)

| Workflow | Trigger | Mutates production |
|---|---|---|
| [`db-migrate.yml`](../.github/workflows/db-migrate.yml) | dispatch + push to `main` touching `supabase/migrations/**` | **yes** — applies migrations, then re-runs to prove idempotency |
| [`db-seed.yml`](../.github/workflows/db-seed.yml) | **MANUAL** — `target` from a fixed allowlist | **yes** — operator-triggered seeds |
| [`db-connectivity-check.yml`](../.github/workflows/db-connectivity-check.yml) | dispatch + PR touching itself | no — `SELECT 1` |
| [`inspect-news-stories.yml`](../.github/workflows/inspect-news-stories.yml) | **MANUAL** — `days` (1-30, default 14), `main` only | no — SELECT-only dump of the last N days of `news_story`, `news_story_source`, `news_raw_item` and `current_item` as one JSON document between `===NEWS-STORIES-JSON-BEGIN===`/`END` markers in the job log and the 3-day `news-stories` artifact (issue #7328) |

### Retraction operations (1 manual)

| Workflow | Trigger | Mutates production | Safety |
|---|---|---|---|
| [`tidewatch-retract.yml`](../.github/workflows/tidewatch-retract.yml) | **MANUAL** — story id, plan by default | apply hides the story card, kills its pending events, and records the decision | apply requires `RETRACT-<story_id>`; correction targets come only from instant deliveries and enqueue is separately default-off behind owner-only `TIDEWATCH_CORRECTIONS_LIVE` |
| [`correct-current-item.yml`](../.github/workflows/correct-current-item.yml) | **MANUAL** — item id + new headline, plan by default | apply snapshots the old copy (`manual_correction`), updates `current_item.headline` and the mirrored `knowledge_doc` title | main only; headline must pass the redline screen and the 140-character cap; inputs reach the script only through `env:` |
| [`correct-current-item.yml`](../.github/workflows/correct-current-item.yml) with `video_pairs` | **MANUAL** — up to 25 `itemId:videoId` pairs (comma or newline separated), dry run unless `apply_video` is true; leave `id` and `headline` empty | apply writes only `embed`, a credit in `sources` and `updated_at` on each accepted live item (`scripts/news/attach-live-video.mjs`) | main only; each pair must pass the embed pass's rules (live item without an embed, video not curated, not on another live item, `resolveYouTubeEmbed`); a refused pair never stops the rest and is not a failure; undo with `update current_item set embed = null where id = '<id>'` (decisions 2026-12-02) |
| [`correct-current-item.yml`](../.github/workflows/correct-current-item.yml) with `batch` | **MANUAL** — a batch file NAME (`^[a-z0-9][a-z0-9-]{0,80}.json$`) in `scripts/news/batches/`, dry run unless `apply_batch` is true; leave `id`, `headline` and `video_pairs` empty | apply writes only: `headline`/`summary`/`detail` (one exact replacement) or one fact's `claim`, with a `manual_correction` snapshot and the `knowledge_doc` mirror; a duplicate's `merged_into` and `expires_at` plus the survivor's `sources`, `heat`, `source_tier` and `last_checked_on`; a retired item's `expires_at` (`scripts/news/correct-live-batch.mjs`) | main only; items must be served by the feed (`getCurrentItems` filters); `old` must occur exactly once; an item whose edits would drop it under the publish gate (or that already fails it) has every edit refused, and the dry run prints the gate result per item; a refused op never stops the rest and is not a failure, a malformed file or database error is (a mid-op error marks that op `failed`, the rest run, exit non-zero); apply prints an `UNDO` line per op before its first write; undo edits with `restore-copy-snapshot.mjs --id <id> --no-dry-run`, merge and retire by hand from the printed previous values (retire is `expires_at`, not a hold reason, so `--clear-retired` does not apply) (decisions 2026-12-02) |
| [`heal-source-labels.yml`](../.github/workflows/heal-source-labels.yml) | **MANUAL** — one-off, plan by default | apply renames source credits that name the aggregator ("Google News", `unknown`, empty) to the publisher re-derived from the stored raw item, in `current_item.sources`, the mirrored `knowledge_doc` and `news_story_source` | main only; names only — never deletes a row, never changes a url or tier; a credit with no derivable publisher is reported and left alone; a row that changed since it was read, or a rename onto a name the story already has, is logged and skipped; the run log lists every written credit old -> new and the step summary carries the counts |

### Security and standing reminders (3)

| Workflow | Trigger | Docs |
|---|---|---|
| [`dependabot-alerts-snapshot.yml`](../.github/workflows/dependabot-alerts-snapshot.yml) | Mon 21:00 (one hour before Paul Blart's patrol) | header — exists because the routine's own token 403s on the alerts API |
| [`fb-export-reminder.yml`](../.github/workflows/fb-export-reminder.yml) | Sun 16:00 | files the weekly status issue, then closes earlier weeks' still-open reminders it filed as "not planned" (watchdog's freshness check counts only COMPLETED closes, so a missed week still alarms); Joey's Windows task performs the deterministic export at Sun 23:00 local (`docs/decisions.md`, 2026-09-30) |
| [`fleet-telemetry-snapshot.yml`](../.github/workflows/fleet-telemetry-snapshot.yml) | monthly, 1st 08:17 | header — T-17 (`TIER2-OPTIMIZATION.md`); zero-LLM Actions-workflow half of monthly fleet telemetry. The retired Routine Auditor's invariant work is now covered by CI's `npm run check:routines`. |

### Community engine (Phase 0–2 fully landed; Phase 3 hardening/docs, P3-1 landed)

Operator's guide (non-developer, what emails to expect, how to ack, how to
stop it): [`docs/community/README.md`](community/README.md) (P3-1).

Spec: [`docs/proposals/2026-09-06-community-engine-plan.md`](proposals/2026-09-06-community-engine-plan.md)
(Fable-approved plan, board `swift2`, Phase 0–3 cards). Standing rule from
the plan: a human always posts; nothing here auto-posts, auto-comments, or
auto-DMs on Reddit or Facebook. `community-scan.yml` (P1-2),
`community-crawl.yml` (P2-1), `community-inbox.yml` (P1-1),
`community-mailer.yml` (P1-6), `theory-miner.yml` (P2-2),
`theory-promote.yml` (P2-3), and `theory-weaving-intake.yml` (P2-6) are all
live Tier-1 workflows now. The
Community Answerer desk (P1-4) shipped as a Tier-2 routine, not a Tier-1
workflow — see its row in the Tier 2 table below.

| Workflow | Trigger | LLM | Mutates | Card that creates it |
|---|---|---|---|---|
| [`community-scan.yml`](../.github/workflows/community-scan.yml) | **retired 2026-10-18** (schedule removed, manual dispatch only; was daily 08:17 UTC) | no | RSS hot-thread scan per `community_watchlist` → `engagement_lead`, deduped vs `community_post_ledger`; gated by repo variable `COMMUNITY_SCAN_ENABLED` (shipped off; **flipped to `true` 2026-09-07 by P1-7** after its fixture end-to-end dry run — see `docs/community/p1-7-dry-run.md`) | P1-2 (landed) |
| [`community-crawl.yml`](../.github/workflows/community-crawl.yml) **PAUSED once `COMMUNITY_CRAWL_ENABLED` is `false`** | daily 07:13 UTC, bounded | no | year-deep Reddit top-post walker (RSS `t=year` feed, real ceiling ~100 posts/sub) + bounded home-relay full-tree fetch; writes to a transient 24h Actions artifact only, never the repo/DB; gated by repo variables `COMMUNITY_CRAWL_ENABLED` (default `false`, **ships OFF**) and `COMMUNITY_CRAWL_BUDGET` (threads/run cap) | P2-1 (landed) |
| [`community-inbox.yml`](../.github/workflows/community-inbox.yml) | every 30 min | no | reads Marjorie's Gmail (Reddit alert/reply mail, DKIM-verified) → `engagement_lead`; also parses founder `posted <id>`/`skip <id>` replies | P1-1 (landed) |
| [`community-mailer.yml`](../.github/workflows/community-mailer.yml) | daily 15:36 UTC (after the Community Answerer desk) + a bounded 21:12 UTC replies-waiting second send (`reply_to_us` leads only) | no | reads `engagement_lead` rows the Answerer desk drafted (`status='drafted'`) → sends the daily "Community Tasks" HTML email (paste-ready drafts, one-click ack/skip links via `/api/community/ack`, P1-5) → marks each lead `status='emailed'`; degrades to a clean no-op when `SUPABASE_*`/`COMMUNITY_ACK_SECRET`/`MARJORIE_EMAIL`+`GMAIL_APP_PASSWORD` are unset | P1-6 (landed) |
| [`community-awareness-scan.yml`](../.github/workflows/community-awareness-scan.yml) **PAUSED** | every 20 minutes (minutes 7, 27, 47; jittered) | no | awareness image-reply lane discovery: many tiny anonymous runs, 2 RSS requests each, rotating through per-sub hot+new and search feeds from `scripts/community/awareness-subs.json` (cursor + 429 cooldowns in `awareness_source_state`; never a Reddit API key) → filters → `engagement_lead(kind='awareness_reply', status='new')` with a validated share-card `image_ref`; kill switch repo variable `AWARENESS_LANE_ENABLED=false` | owner direction 2026-10-01 |
| [`community-awareness-deliver.yml`](../.github/workflows/community-awareness-deliver.yml) **PAUSED** | after each `community-draft-replies` success (every 3 hours) | no | picks ≤5 drafted awareness leads (≤3 per sub/day, 4 for r/TaylorSwift and r/swifties, ≤15/day), posts two Discord messages each (the bare thread link + ✅/❌ reaction footer, then the reply alone in a code box; no batch header), marks them `delivered`; the owner posts every reply. Replies are **text-only by default** — the share-card PNG is attached to the first message only when the drafting step set an `image_ref` for that lead AND the sub allows image comments (#4767) | owner direction 2026-10-01; text-only default #4767 |
| [`theory-miner.yml`](../.github/workflows/theory-miner.yml) | daily 08:20 UTC (after `community-crawl.yml`) | yes (Haiku 4.5 extract, `apps/worker/src/extract/theory-haiku-client.ts`'s forced `record_fan_theories` tool) | downloads the latest successful `community-crawl.yml` run's transient artifact (`gh run download`, since this is a separately scheduled workflow, not a `workflow_run` trigger); one Haiku call per post+comment bundle; every theory screened (`screenTopic()`) before `fan_theory_candidate` upsert, deduped by `theory_key`; a redline hit is never stored at all (no "written but unservable" state, unlike `current_item`/`fan_signal`); has nothing to mine while `COMMUNITY_CRAWL_ENABLED` stays off, which is a clean no-op, not a failure | P2-2 (landed) |
| [`theory-promote.yml`](../.github/workflows/theory-promote.yml) | weekly, Sunday 09:45 UTC | no (deterministic merge — see `apps/worker/src/extract/theory-promote.ts`'s header for why this is not the Opus call the plan's §4 table originally described) | reads `fan_theory_candidate` rows `status='candidate'`, merges near-duplicates via the existing name-similarity + symbol-overlap rule (`theory-match.ts`), promotes clusters with `mention_count >= 3` (and stance not `debunked_by_fans`) into `live_theory` (origin='fan', persistent=true, carries `track_slug` — added by P2-6, see below); merged rows marked `status='merged'`, rejected/held clusters marked accordingly; degrades to a clean no-op when `SUPABASE_*` are unset | P2-3 (landed) |
| [`theory-weaving-intake.yml`](../.github/workflows/theory-weaving-intake.yml) | weekly, Sunday 09:52 UTC (after `theory-promote.yml`) | no (deterministic — reads `live_theory`, no model call) | reads `live_theory` rows `origin='fan'`, `persistent=true`, `track_slug is not null`, not `debunked`, `mention_count >= 8` (a higher bar than P2-3's own `mention_count >= 3` promotion floor — see the script's header for why); files one `intake`-labeled GitHub issue per not-already-filed theory (fingerprint-deduped the same fail-closed way as `appearance-discovery`) pointing Content Shift at `docs/content-ops/theory-weaving.md`'s mainstream-coverage sourcing bar — a LEAD, never a song-page edit; degrades to a clean no-op when `SUPABASE_*` are unset | P2-6 (landed) |

**30-day review (P3-2, `docs/community/30-day-review-plan.md`)**: the
plan's Phase 3 scheduled review (posted-ratio, link-CTR, corpus size, cost,
cap recommendations) is a dated follow-up, not a build item — it runs
2026-10-07 (30 days after the engagement engine's `COMMUNITY_SCAN_ENABLED`
flip) via a one-shot cron job that opens a results card on board `swift2`.
See that doc for the exact metrics/queries and a flagged gap: no UTM
parameters are appended to drafted links today, so link-CTR cannot be
measured from click data until that's added.

The local `knowledge:fb-export` command collects and parser-gates weekly
Facebook HTML, ingests each passing file before upload, uploads it, and closes
the reminder issue; its
Windows task is installed with `knowledge:fb-schedule`, and
`knowledge:fb-export:dry` never uploads or changes GitHub. Raw files, the
run ledgers, private comment files, and the persistent Chrome profile
all live under `%LOCALAPPDATA%\longlive-fb`, outside the repo.

Run guards (#4870, #4879): before collecting, the export runs `git rev-parse
--abbrev-ref HEAD` and `git status --porcelain -- scripts/knowledge
scripts/community` in the checkout it was launched from, and refuses (printing
the reason as its summary, exit 1) unless that checkout is on `main` and clean
there, because the unattended run must execute reviewed `main` code. The upload
is retried once; a group whose upload still fails stays ledgered `ingested`
with its kept file so the next run uploads it without re-ingesting. A GitHub
lookup or comment failure is a warning appended to the summary, which always
prints; `ok` is false whenever any warning occurs. A refusal is also posted as a
best-effort comment on the weekly issue, and `fb-export-task.ps1` appends every
scheduled run's output with a timestamp to `%LOCALAPPDATA%longlive-fbb-export.log`.
The week ledger is read strictly: only a missing file is an empty ledger; any
other read error or corrupt JSON aborts the run (exit 1) before any write.

Facebook export runbook (extension collector, 2026-09-30). The run starts a
local receiver on `127.0.0.1:<random port>` and opens plain Chrome (no
debugging port) in the dedicated profile
`%LOCALAPPDATA%\longlive-fb\chrome-profile`; the unpacked extension in
`scripts/knowledge/fb-extension` walks the groups and posts results back.
One-time setup: in that profile open `chrome://extensions`, enable Developer
mode, and Load unpacked from `<Projects/Swift2>/scripts/knowledge/fb-extension`
(Chrome 137+ ignores `--load-extension`, so this cannot be automated). The
profile must stay logged in to Facebook as the owner: there is no automatic
login any more (the DPAPI login path was removed), so if it logs out, sign in
by hand in that profile. Stop statuses: `login` (logged out, sign in),
`checkpoint` / `captcha` (clear the Facebook prompt by hand), `wrong-profile`
(the profile is not the expected account), `stunted` (feed stayed at 3 or fewer
slots after 20 scrolls: Facebook is limiting this browser; stopped, retry
later), and `run-wall-budget` (total wall time, sum of group budgets + 10 min,
ran out; unfinished groups are marked failed). All of these stop or fail the
run and leave the weekly issue open. `stunted` applies only to a tab that
stayed visible: Chrome throttles a hidden tab and Facebook's feed does not
load in one. **The run is unattended Sundays 23:00-04:00: the PC must stay on and signed in (locking is fine; don't sign out or shut down), allow wake timers, and don't switch tabs in the export window.**
The launcher passes `--disable-backgrounding-occluded-windows`,
`--disable-renderer-backgrounding`, `--disable-background-timer-throttling`
and `--disable-features=CalculateNativeWinOcclusion` so a covered window keeps working, and the extension makes the run's tab the
active tab of its window (it never steals OS focus). While the tab is hidden
the extension pauses scrolling; scrolls that overlap hidden time count toward
neither the stunted check nor the scroll cap, and the group's wall budget
keeps running (heartbeats carry `hidden` and `hiddenMs`). A group whose tab is
hidden 10 min in a row, or that looks stunted with hidden time in the last
60 s, fails with reason `tab-hidden` — a per-group failure (the run continues
with the next group), explained in the run summary. **The export must start Chrome itself:** if
the profile's Chrome is already running (it holds `<profile>/lockfile`), a new
launch would hand the URL to that process and ignore the flags above, so the
run does not start Chrome, fails every group with reason `chrome-profile-open`
and says "close that Chrome window and rerun". A stale lockfile (not held) is
ignored. Group budgets: taylor-swifts-vault 75 min,
others 20 min; the scheduled task limit is 5 h. Comments are collected
privately, stored only under `%LOCALAPPDATA%\longlive-fb\comments\<week>\`,
never in the repo and never uploaded. Comment collection never blocks the
posts: a comment-coverage failure (`comments-collection-failed`,
`comments-count-drift`, `comments-coverage-missing`, collector error) leaves the
group `collected` (gate, ingest and upload proceed), the result carries
`commentsFailed: <code>` plus the counts, the run summary prints `comments:
FAILED (<code>) — posts uploaded; comments need a selector fix (run
knowledge:fb-export:capture)`, and the weekly issue still closes (it is about
posts). Comment-store failures (503 retry) are unchanged. `fb-export-ingest`
(script, not its own cron — invoked by the local export runner before upload)
and
`theory-resolve` (folds into the existing nightly `sync:content` job as
its final step — `scripts/community/theory-resolve.mjs`, matches
`fan_theory_candidate.predicts`/`predicted_date` against Vault moments by
date + shared symbol, writes `docs/audits/theory-resolutions.md` as a
precedent-CANDIDATE report a human turns into an actual `egg_ledger` seed
entry — it never auto-writes `egg_ledger` itself) are the other two pieces
of workflow-level machinery this plan adds; they don't get their own row
here because they aren't independently-triggered things per this file's
counting rule (see the header) — `fb-export-ingest` is documented under
P1-3, `theory-resolve` under P2-3. E5's merch-lane widening (P2-7) reuses
`merch-fanmade.yml`'s existing cron and needs no new row either.

**`/api/community/ack`** (`apps/web/app/api/community/ack/route.ts`, card
P1-5, **shipped**) isn't a scheduled routine either — it's the click target
of `community-mailer.yml`'s one-click "Posted"/"Skip" links (P1-6,
**shipped**), so it went live ahead of the mailer that calls it, same as
`engagement_lead`/`community_post_ledger` landing in P0-1 ahead of either
desk that reads them. GET, HMAC-signed (`COMMUNITY_ACK_SECRET`, a
generated secret — set it as a Vercel project env var, never
`NEXT_PUBLIC_*`), idempotent (a repeat click or an email client's
link-prefetch is a silent no-op). Marks `engagement_lead.status`
(`posted` or the P1-5-only `skipped_by_founder`), appends the
`community_post_ledger` row E2 dedupes against, and — link-free Reddit
posts only — bumps the `reddit_non_promo` etiquette counter §6.5's link
gate reads (`supabase/migrations/20260918000000_community_ack.sql`;
mirrored for humans in `social/calendar.md`'s Ledger table, kept in sync by
Tree's weekly run, not this route).

### Dependabot update schedules (2) — config, not workflows

`updates:` entries scheduled by GitHub itself, counted apart from the 37
workflow files.

| Schedule | Cadence | Docs |
|---|---|---|
| [`.github/dependabot.yml`](../.github/dependabot.yml) → **npm** | weekly Mon 05:00 America/Los_Angeles | [`agents/paul-blart.md`](agents/paul-blart.md) — grouped dev + production patch/minor bumps, max 5 open PRs; Playwright bumps arrive alone (pinned to the parity container); Expo / React Native / React / native modules are `ignore`d for version updates (they change the mobile native fingerprint, so bumps are a by-hand, owner-approved store build); security updates ride their own immediate lane |
| [`.github/dependabot.yml`](../.github/dependabot.yml) → **github-actions** | weekly Mon (no explicit time) | [`agents/paul-blart.md`](agents/paul-blart.md) — one grouped PR for all Action version bumps |

---

## Tier 2 — Historical Claude desk routines (0 enabled)

Cost/benefit optimization analysis (2026-08-31, Fable):
**[`TIER2-OPTIMIZATION.md`](TIER2-OPTIMIZATION.md)** — per-routine assessment
of all 24 triggers with 19 ranked recommendations (T-1…T-19), split into
pre-approved-reversible agent actions and founder-gated spend decisions.

Cadence registry and retired trigger IDs: **[`agents/runners.md`](agents/runners.md)**.
The old trigger table and prompts remain useful historical records, but do not
describe active Claude dashboard work. Active migrated callers are
`routine-*.yml` GitHub Actions workflows; [`scripts/check-routine-workflows.mjs`](../scripts/check-routine-workflows.mjs)
runs in CI as `npm run check:routines` to enforce their routine invariants.

### Content lanes

| Routine | Cadence (UTC) | Model | Charter | Prompt file |
|---|---|---|---|---|
| The Vault Run (orchestrator, all six lanes) | daily, home clock from 16:07 (cron is the backup) | Opus 4.8 | [`agents/vault-run-plan.md`](agents/vault-run-plan.md) | [`vault-run.md`](agents/runner-prompts/vault-run.md) + [`vault-lanes/`](agents/runner-prompts/vault-lanes/) |
| Content Shift | daily 17:00 | Opus 4.8 | [`agents/content-shift.md`](agents/content-shift.md) | [`content-shift-run.md`](agents/runner-prompts/content-shift-run.md) |
| Answerer | daily 13:50 | Opus 4.8 | *none* | [`answerer.md`](agents/runner-prompts/answerer.md) |
| Photo Enrichment worker | daily 06:21 | Sonnet 5 | *none* | [`photo-enrichment-worker.md`](agents/runner-prompts/photo-enrichment-worker.md) |
| Rumor Desk | 14:47 on **odd days of the month** (`47 14 */2 * *`) | Opus 4.8 | *none* | [`rumor-desk.md`](agents/runner-prompts/rumor-desk.md) |
| Cross-Link builder | Mon+Thu 09:51 | Sonnet 5 | *none* | [`cross-link-builder.md`](agents/runner-prompts/cross-link-builder.md) |
| Stylist | Sun 16:33 | Sonnet 5 | *none* | [`stylist.md`](agents/runner-prompts/stylist.md) |
| News Triage | daily 15:40, dispatched by the home clock (`scripts/ops/clock-table.json`, no cron) | Opus 4.8 (T-3 trial: Sonnet 5, pending account access — `docs/agents/runners.md` § News Triage) | *none* | [`news-triage.md`](agents/runner-prompts/news-triage.md) |
| Lex depth | **disabled** (warm spare) | Opus 4.8 | *none* | [`lex-depth.md`](agents/runner-prompts/lex-depth.md) |
| **PAUSED** Community Answerer — engagement drafts (P1-4, `routine-community-answerer.yml`) | daily 14:46 (after `community-scan.yml`, P1-2) | Sonnet 5 (§8-Q4) | [`community-answerer.md`](agents/community-answerer.md) | [`community-answerer.md`](agents/runner-prompts/community-answerer.md) |
| **PAUSED** Awareness reply drafter — image replies (`community-draft-replies.yml`, P1-10; no longer an agentic routine) | every 3 hours, 22 min after each awareness scan (minute 41); `scripts/community/draft-replies.mjs` makes one single-shot call per lead (<=6 a run) through the subscription wrapper at P3 (limit-gate pause), thread text transient and never stored | Sonnet 5.5 | [`community-answerer.md`](agents/community-answerer.md) (hard rails) | [`awareness-answerer.md`](agents/runner-prompts/awareness-answerer.md) |

⚠️ **The six standalone lanes above run *in addition to* the Vault Run built
to replace them** — Phase 4 never landed, so Rumor Desk content lands daily
(standalone on odd days of the month, Vault lane on even) rather than on its
designed every-other-day cadence. See
[REC-2](automation/review-2026-08-31.md#rec-2).

### Quality and integrity desks — active GitHub Actions callers

| Desk | Caller workflow | Cadence (UTC) | Model | Charter / input |
|---|---|---|---|---|
| Karen — weekly judgment slice | [`routine-karen-nightly.yml`](../.github/workflows/routine-karen-nightly.yml) | Sun 09:00 | Sonnet 5 | [`scripts/content-engine/README.md`](../scripts/content-engine/README.md); `cie-scan.yml` findings |
| Nils — site walk | [`routine-nils-walk.yml`](../.github/workflows/routine-nils-walk.yml) | Mon+Fri 14:00 | Opus 4.8 | [`agents/nils.md`](agents/nils.md); live site |
| Laura — a11y walk | [`routine-laura-a11y-walk.yml`](../.github/workflows/routine-laura-a11y-walk.yml) | Tue+Fri 18:20 | Sonnet 5 | [`agents/laura.md`](agents/laura.md); `a11y.yml` artifacts |
| Paul Blart — security patrol | [`routine-paul-blart.yml`](../.github/workflows/routine-paul-blart.yml) | Mon 22:20 | Opus 4.8 | [`agents/paul-blart.md`](agents/paul-blart.md); `dependabot-alerts-snapshot.yml` + `codeql.yml` |
| Routine Auditor — fleet invariants | **Retired** | Replaced by CI on every PR and push | none | `npm run check:routines` (`scripts/check-routine-workflows.mjs`) checks the `routine-*.yml` fleet deterministically |

### Ticket operations and build

| Routine | Cadence (UTC) | Model | Charter |
|---|---|---|---|
| Kevin — S1 Karen-ticket solver | Sun 11:17 | Opus 4.8 | [`kevin.md`](kevin.md) |
| Kevin — S2 user-feedback digest | daily 15:13 | Sonnet 5 | [`kevin.md`](kevin.md) |
| Kevin — S3 eng triage | daily 15:43 | Sonnet 5 | [`kevin.md`](kevin.md) |
| Kevin — S3 comment radar | 01:23 + 13:23 | Haiku 4.5 | [`kevin.md`](kevin.md) |
| Austin — build runs | daily 21:00 | Opus 4.8 (2-week trial 2026-08-31→2026-09-14; was Fable 5) | [`agents/austin.md`](agents/austin.md) |
| ops-fixer — fixes routed bot/automation problems and lands its own PR (dispatch-only, one run per routed issue, max 80 turns) | on dispatch by Marjorie | Opus 5 (`claude-opus-5`) | [`agents/ops-fixer.md`](agents/ops-fixer.md) |

### Founder-facing and social planning

| Routine | Cadence (UTC) | Model | Charter |
|---|---|---|---|
| Marjorie — 6 AM Founders' Brief | daily 12:00 | Opus 4.8 | [`agents/marjorie.md`](agents/marjorie.md) |
| Marjorie — 8 PM Evening Delta | daily 03:00 (comment-only since 2026-08-23) | Fable 5 | [`agents/marjorie.md`](agents/marjorie.md) § Delivery |
| Marjorie — weekly growth review | Sun 20:13 | Opus (`claude-opus-5-5`; older docs said Fable) | [`agents/marjorie.md`](agents/marjorie.md) § Amendment 2026-09-30, 2026-12-17 |
| Fable — Thursday learning loop | Thu 14:07, home clock from 2026-12-31 (cron is the backup) | Fable (`claude-fable-5-2`, switchable to `claude-fable-5`) | [`decisions.md`](decisions.md) 2026-12-17 |
| Tree — weekly social plan | Mon 10:00, home clock Mon/Tue from 10:00 (cron is the backup) | **Opus 5** | [`agents/tree.md`](agents/tree.md) |
| Growth — daily draft | daily 11:00, dispatched by the home clock (`scripts/ops/clock-table.json`, no cron, #7359) | Opus 4.8 | [`agents/growth.md`](agents/growth.md) |

### One-off / not part of the standing fleet

| Routine | Cadence (UTC) | Model | Docs |
|---|---|---|---|
| swift2 Getty purge — GitHub GC watch | 03:00 + 15:00 | Sonnet 5 | one table row in [`agents/runners.md`](agents/runners.md) — self-retiring one-shot, created 2026-08-15 |

### Specified but never created

| Routine | State | Docs |
|---|---|---|
| Karen Deep — agent review | ⚠️ **APPROVED (D3=A, 2026-08-31), NOT CREATED** — spend question resolved; only the account-access mechanic remains | [`agents/runners.md`](agents/runners.md) § "Karen Deep — trigger config to create" + [`karen-deep-review.md`](agents/runner-prompts/karen-deep-review.md) |
| Notification quality — weekly desk | ⚠️ **APPROVED (D6=A, 2026-08-31), NOT CREATED** — sequence after REC-1's dispatch heartbeat lands ([REC-1](automation/review-2026-08-31.md#rec-1) not yet landed) | [`agents/runners.md`](agents/runners.md) § "Notification-quality desk — trigger config to create" + [`agents/notification-quality.md`](agents/notification-quality.md) + [`notification-quality-run.md`](agents/runner-prompts/notification-quality-run.md) |
| Theory Miner — weekly Opus merge/promote pass | ✅ **LANDED (P2-3)** — shipped as [`theory-promote.yml`](../.github/workflows/theory-promote.yml), a weekly (Sunday 09:45 UTC) deterministic merge/promote pass, NOT an Opus call — see `apps/worker/src/extract/theory-promote.ts`'s header for the documented scope decision (reuses the existing name-similarity + symbol-overlap dedupe rule from `theory-match.ts` instead of a second LLM). Reads `fan_theory_candidate` rows, merges near-duplicates, promotes clusters with `mention_count >= 3` (and not `debunked_by_fans`) into `live_theory` (origin='fan', persistent=true). The resolution matcher (`predicts`/`predicted_date` -> Vault moments -> `docs/audits/theory-resolutions.md` precedent-candidate report) folds into the nightly `sync:content` job as its final step, per this row's original note — it never auto-writes `egg_ledger` (human-reviewed PR like any Vault change, same as every other precedent row in this repo). | [`docs/proposals/2026-09-06-community-engine-plan.md`](proposals/2026-09-06-community-engine-plan.md) §3.3 + `agents/runners.md` § "Theory Miner weekly merge — trigger config to create" (added when P2-3 lands) |

---

## Tier 3 — Product runtime cron (1)

| Job | Where | Cadence | What it does |
|---|---|---|---|
| `/api/notifications/dispatch` | [`apps/web/vercel.json`](../apps/web/vercel.json) `crons` | **every 15 min** | fan-out + governor + digest merge + cooldown pass + FCM/web-push send + delivery logging. Entry point: [`apps/web/app/api/notifications/dispatch/route.ts`](../apps/web/app/api/notifications/dispatch/route.ts) |

Specs: [`NOTIFICATIONS_SPEC.md`](../NOTIFICATIONS_SPEC.md) §10 ·
[`NOTIFICATIONS_PLAN.md`](../NOTIFICATIONS_PLAN.md) · setup:
[`SETUP_NOTIFICATIONS.md`](../SETUP_NOTIFICATIONS.md). The only routine that
**delivers to a user's own device** on every run, and per
[`vision.md`](vision.md) notifications are the product's stated differentiator.
It has **no watchdog** — top recommendation of the 2026-08-31 review
([REC-1](automation/review-2026-08-31.md#rec-1)).

---

## Issue sweeper (backlog cleanup, Tier 1)

[`issue-sweeper.yml`](../.github/workflows/issue-sweeper.yml) runs daily 09:17
UTC (plus manual dispatch, `dry_run` defaults true) and runs
`scripts/ops/issue-sweeper.mjs --apply`. It **closes, never deletes**,
machine-filed issues that rules prove stale; no LLM. Founder-approved
2026-10-08. Rules live in `scripts/ops/lib/issue-sweeper-rules.mjs`:

1. **supersede-report**: genuine recurring reports only (label AND title
   pattern): Kevin Review Radar, Kevin Daily Review, Kevin Eng Triage,
   news-triage recall checks, Paul Blart security patrols. Keep the newest per
   kind. Real findings labelled `routine-audit`/`automation-review` are never touched.
2. **intake-ttl**: `intake` issues titled `intake:` with no activity for 14+
   days; skipped if also `bug`, `desk:*` or `marjorie-filed`.
3. **watchdog-recovered**: `watchdog-alert` whose workflow's latest completed
   run is green and newer than the alert.
4. **cie-duplicate**: `cie` + `cie:P1`/`cie:P2` duplicates by quoted page name;
   newest kept.

**Hard guard (before every rule):** author must be a bot (`app/*`, `[bot]`) or
`sffan15-sys`; not assigned; none of `founder-task`, `hold`, `founder-decision`,
`founder-assigned`, `needs-human-review`, `claimed`, `in-progress`,
`status-page`, `weekly-plan`; no open PR title/body mentions it as `#n` (any mention protects it).
Newest-of-kind is chosen across ALL open issues before the guard; `--apply`
only runs from `main`, and the sweeper aborts if a list hits its 1000 limit. Max 150
closes per run (`--max`). Dry run: `node scripts/ops/issue-sweeper.mjs`
writes `.scratch/issue-sweeper-plan.json`.

**To reopen:** every close comment names its rule; reopen the issue
(`gh issue reopen <n>`). The sweeper only looks at open issues, so a reopened
issue is evaluated again by the rules on the next run; add a guard label such as
`hold` if it should stay open.

## Adding a new routine — the checklist

1. **Which tier?** If it can be done deterministically it goes on Actions; put
   a routine on it only for the judgment half, on top of data an Action
   already produced.
2. **Add the row here** in the same PR.
3. **Tier 1:** write a header saying *why it exists*, what incident caused it,
   and what was rejected — that house style is why this audit was possible.
4. **Tier 2:** a charter in `docs/agents/`, a prompt file in
   `docs/agents/runner-prompts/`, and a row in `agents/runners.md`, in the PR
   that creates the trigger. Then run the
   [`routine-invariants.md`](agents/routine-invariants.md) checklist on it.
5. **New recurring spend is a founder decision**, not an agent one.
6. **Give it a retirement condition** — every undocumented routine the audit
   found outlived its reason because nobody wrote it down.
