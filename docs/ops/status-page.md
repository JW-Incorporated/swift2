# Long Live status page — operations

Bots v2 W4 (`docs/plans/bots-v2/PLAN.md`, C1 and C6). The owner's daily
update is one permanent, pinned GitHub issue labeled `status-page`, titled
`📋 Long Live — Status`, not a Discord message. Its body is rewritten by
`scripts/marjorie/status-page.mjs` — deterministic, no LLM — so it is always
the same shape and costs no model tokens.

## What the page shows

| Section | Source |
|---|---|
| Needs you | Every open `HUMAN-ACTIONS.md` item: number, title, one-line why, link to the entry (the detailed instructions). `[DECIDE]` items add how-to-decide lines, the options, and `decide #N <choice>`; others show `done #N`. |
| Strategy | The `## Summary` (<= 6 bullets) of `docs/strategy/growth-strategy.md` on main, when that file last changed (commit date), a link to the whole file, and how to steer it. Absent file = no section. |
| For fans (7 days) | What a visitor would notice: merged content PRs (with an era link when the changed seed maps to one), social posts that went live (`social/posted/`, with links), user-facing features and fixes (merged PRs touching `apps/web/**` or `packages/experience/**`, not tests/docs/CI; a `feat`/`fix` title scoped to web/app when the file list is unavailable), app updates (`apps/mobile/**`), and fan feedback (`user-feedback` issues from the site's Feedback button: count + latest three). Plus Marjorie's plain-language recap between `<!-- fan-recap:start -->` markers, written by the morning brief (`status-note.mjs write-recap`). Logic: `lib/status-fans.mjs`. |
| Behind the scenes (7 days) | The merged-PR list, collapsed in a `<details>` block, minus what is shown under For fans. Housekeeping is dropped by `NOISE_RULES` in `scripts/marjorie/lib/status-shipped.mjs` (dependabot, growth snapshots, cie scans, social ledger/poster fold-backs, Tree drafts, output sampling, human-action bookkeeping, chase filings, merch automation). One test per rule — change the list there, not here. |
| Next up | Newest open `weekly-plan` issue (absent is fine): the `### To grow`, `### To make content better` and `### Other` sub-sections of its `## Next up` (read until the next `##`); a plan without sub-sections falls back to the flat bullets. Plus open non-draft PRs (cap 8). |
| Growth | Latest `social/metrics/YYYY-MM-DD.json` followers vs the snapshot nearest seven days earlier, and site usage: 7-day visitors and pageviews vs the week before, top 5 pages and referrers (Vercel Web Analytics via `lib/growth-traffic.mjs`, cached daily in the issue body by `status-traffic.mjs` — the only step holding `VERCEL_TOKEN`). |
| Tree | Posts in `social/posted/` published in the last 7 days; open `social-draft` PRs awaiting approval. |
| Marjorie's note | Her ≤12-line judgment, written by the morning brief routine. Kept across re-renders. |

## Pipeline health (the first section)

`## 🚦 Pipeline health` answers "is the automated pipeline running well?" with one
line: 🟢 all clear, 🟡 worth a look, or 🔴 needs attention, then only the checks that
are not green, then every check inside a collapsed block. It checks outcomes, not
whether a workflow ran. Logic: `scripts/ops/pipeline-health/` (`assertions.mjs` one
pure function per check, `thresholds.mjs` every number, `collect.mjs` the only I/O,
`verdict.mjs` roll-up + cache + page lines). The page and logs carry counts, ages,
PR/issue numbers and platform names only, never headlines, captions, URLs or usernames.

| Check | What it measures | Yellow / red |
|---|---|---|
| N1 | Age of the newest item on the live news feed (`updatedAt`), with the stories the worker checked in 48h and the important ones it did not publish | over 60h with 3+ important stories not published, or no new item for 7 days / empty feed, or over 60h with fewer than 5 checked. Worker numbers unreadable: over 30h / over 60h |
| N2 | Every visible live item passes the publish gate (image included) | never / any failure |
| N3 | Share of the current era's curated moments with a video (seed file) | under 30% / under 15% |
| N3L | Live items from the last 14 days with a video | shown only, never counted |
| N4 | News worker cycles (stats file, see below): newest cycle age and `ok` over the last 6 | newest over 2h (hourly dispatch late), 1–2 of 6 not ok, or `realErrors` in 3+ of 6 / newest over 5h or 3+ of 6 not ok |
| N5 | Sources polled in the newest cycle against the median of the earlier ones | under 70% of a median of 5+, `sourceWarnings` in 3+ of the last 6, or any source with no success in over 48h (`deadSources`, named with its days down), or a feed or a whole group that answers without publishing (below) / 0 polled in the newest 2 cycles, or no source in a key group (Google News, YouTube, press feeds) has worked for 24h, in 2 cycles in a row; under 6 cycles green, "baseline still filling" |
| N6 | Info: last 24h new stories, published, merged, released, held story-cycles, top 3 hold reasons | 20+ new stories and nothing published, merged or released in 48h, or a writer/significance budget exhausted in 3+ of the last 24 cycles / never |
| S1 | Each of the last 3 complete UTC days has an Instagram and an X post (ledger branch + main) | 1 platform-day missing / 2+ missing, or yesterday missing both |
| S2 | Each platform has a queue item carrying an `approval` due in the next 48h | either has none / never |
| S3 | `social/failed` records from the last 72h | 1+ / 3+ |
| S4 | `SOCIAL_FREEZE`, `CONTENT_AUTOMERGE_FREEZE`, `ROUTINES_PAUSED` set (repo variables) | any set (named) / never |
| V1 | Age of the newest merged `vault/*` PR | over 36h / over 60h |
| P1 | Non-draft PRs with auto-merge armed, by arm time (skips `hold`, `cie:escalate`, `founder-decision`) | oldest over 6h / over 24h |
| W1 | Workflows that cannot start (see below) | exactly one startup failure with nothing started since, or every failing event started again and the latest failure is under 24h old / 2+ startup failures in 7 days and at least one failing event with nothing started after its own latest failure |
| A1 | Open `watchdog-alert` issues that nobody is waiting on the owner for, by age (see below) | any over 48h / any over 5 days |
| A1H | Info only, never counted: how many alerts wait on the owner, as HA numbers | never |
| H1 | The cached verdict itself is stale (checked by the renderer) | never / over 26h, or never computed |

Roll-up: red if any red; yellow if any yellow or unknown; info never counts. The same
check `unknown` on two runs in a row becomes red, and a yellow that has lasted 7 days
becomes red, so a standing warning cannot become wallpaper. Every threshold is a named
constant in `thresholds.mjs`.

How it runs: the `render` job's "Cache the pipeline verdict" step (before the
render, `continue-on-error`, 3 minutes max, no secret; the job's `actions: read` permission is
for W1's run listing) runs `pipeline-health.mjs --apply`,
which stores the verdict in a hidden `<!-- status-health {...} -->` marker in this issue's
body, the same way the traffic numbers are cached. It recomputes at most every 6 hours while
green and on every hourly run while not green. The renderer only reads the cache, so a dead
compute step shows up as red (H1) instead of a stale green.

**W1 and its limits.** W1 lists runs of any workflow (any event, any branch) that ended
`startup_failure` in the last 7 days, so a once-a-day workflow still collects two failures and a
blocked one stays red through quiet days. Each failing event is judged on its own: it is still
broken until a run on that same event starts after that event's latest failure, so neither a
scheduled run nor a recovered `push` clears a dead `pull_request_target`. A workflow has recovered
only when every failing event has; one that recovered more than 24h ago is not listed, so a passing
blip cannot sit yellow long enough to roll up to red. A list cut at the page or lookup cap is never
green. It only sees runs that were attempted: a workflow nobody triggers shows nothing. Lines name
the file, count, the still-broken event(s) and the ages of the first and latest failure; if a
lookup fails that workflow says "start check unavailable" and counts as broken at 2+ failures.

**Silent feeds (N5).** The worker calls a feed silent when its newest item is older than 3 times the
longest gap between its own listed items, and at least 10 days old (2 for the Google News search), or
when it lists no items (`silentSources`, `apps/worker/src/pipeline/source-silence.ts`). N5 turns yellow
when that holds for the newest 3 cycles, and only for the first 6 days. After that the feed is still
named in the line but no longer colours it, so a channel that closed or is out of season cannot keep
the page yellow. A whole group with nothing new (`groupsWithoutNews`) has no such limit: N5 stays yellow
and the 7-day rule turns it red.

**N1: quiet or broken.** An old newest item is normal when the worker checks stories and none is
important enough; only then does the line say "quiet". Checked = `skipped + v2Held + dedupeMerged +
dedupeDiscarded`. Important but not published = `tierCounts` 1 and 2 plus `significanceDeferred`, from one hour
after the newest item; a deferred story counts again on each retry. Worker runs that fail but finish their cycle are N4's job, not N1's (decision 2026-12-12).

**N4–N6 and the stats file.** They read `docs/content-ops/news-cycle-stats.json` on the
`news-digest` branch (the worker's rolling 7 days of counts-only cycle stats, oldest first)
through the contents API; logic in `assertions-news-cycles.mjs`. A missing or unparsable file,
or one with no readable cycle, makes all three unknown; a cycle with an unparsable `at` is
ignored. N6 counts held story-cycles (a held story is re-seen every hour), and its hold reasons
are cut to `[a-z0-9_:]`, top 3 only.

The worker has two starters: the clock dispatches it hourly (`scripts/ops/clock-table.json`) and
a cron backup in `news-worker.yml` runs it every 4 hours. N4 goes yellow past 2h ("hourly
dispatch is late": the clock is not arriving, the backup may still be) and red past 5h (beyond the
backup's 4h gap plus start delay: the worker is not running at all). A worker run that dies
before it writes statistics leaves no cycle at all, so only N4's staleness catches it.
`newStories` counts each story once, in the cycle its `news_story` row is created
(`apps/worker/src/pipeline/run-cycle.ts`), so the 20-story quiet threshold is in distinct
stories, not story-cycles. A merge into an existing item updates a visible card, so the quiet
rule counts `extracted + dedupeMerged + mergeReleased` as output. "The last 24 cycles" for the
budget flags is a day at the hourly cadence, but four days if only the cron backup runs. A yellow
N6 that lasts 7 days rolls up to red like any other yellow.

**A1 and the owner.** An open alert counts as *waiting on the owner* when an open entry in
`HUMAN-ACTIONS.md` mentions the alert's issue number (for example `watchdog #6624` in
HA #150). Those alerts are already tracked, so they do not turn A1 red; A1H lists them
("2 alerts wait on the owner: HA #144, HA #150"). A1's thresholds apply only to the rest. The
alert below is excluded from A1 by its exact title. If `HUMAN-ACTIONS.md` cannot be read, every
alert counts and A1H says so. An entry that does not name the alert's number (it must appear in
the entry text) does not match.

**The alert.** The `watchdog` workflow's hourly "Pipeline health alert" step
(`scripts/ops/pipeline-health-alert.mjs`, through `scripts/watchdog/upsert-alert.sh`, same
environment and permissions as the held-alert backstop beside it, `continue-on-error`) keeps
ONE `watchdog-alert` issue titled `Pipeline health is red`:

- **Opens** when the cached verdict was red on two computations in a row (`overallRedStreak`
  in the cache), or the cache is stale (over 26h: a dead compute step is red at once).
- **Re-raises** (a comment) only when the set of red check ids changes. The issue body and each
  re-raise carry a `Red check ids:` line, which is what the next run compares against.
- **Closes** on the first computation that is not red ("cleared: all checks are green or
  yellow as of ..."). The body lists the red lines as the page shows them (counts, ages,
  numbers, platform and workflow names only) and the status issue number.
- Marjorie's alert router does not know the title: the Discord line on open stays loud (unknown
  titles are founder-facing) and her ops routine takes no action on it.
- **Turn it off**: delete the "Pipeline health alert" step from `.github/workflows/watchdog.yml`
  and close the issue by hand.

- **Preview**: `node scripts/ops/pipeline-health.mjs --dry-run` (the default) prints the
  verdict from the public feed, git and `gh`, writing nothing. Never run `--apply` by hand.
- **Force a recompute now**: dispatch `marjorie-status` with `health_force` ticked.
- **Turn it off**: delete the "Cache the pipeline verdict" step from
  `.github/workflows/marjorie-status.yml`; the section then goes red
  ("the cached verdict is ... old") after 26 hours. To remove the section too, drop the `renderHealthLines`
  line in `scripts/marjorie/lib/status-render.mjs`.

## When it updates

`.github/workflows/marjorie-status.yml`, job `render`: every hour (`7 * * * *`),
on a push to `main` touching `HUMAN-ACTIONS.md` or `social/**`, and on
`workflow_dispatch`. A close PR merged by auto-merge (PAT) triggers the push run; the
hourly run is the backstop if a merge ever lands without one. The brief's `deliver` job
also re-renders (and pings) right after Marjorie writes her note.
A source that cannot be read (a GitHub endpoint, a file) is named in a
warning line on the page instead of being shown as empty.

### The change ping

One short Discord line in `#marjorie` whenever the page materially changed,
and nothing when it did not: `📋 Status updated — +1 needs you · 2 closed · 3 shipped · 1 post live · strategy updated — <link>`
(no link previews, no mentions). `render --notify` (`lib/status-ping.mjs`) hashes the meaningful parts
(waiting and closing items, shipped PRs, live posts, feedback, the plan, the strategy summary, the
fan recap and the note — never the timestamp, growth numbers or the in-flight PR list) against a hidden
`<!-- status-ping {...} -->` baseline in the issue body: same hash, no ping. At most one ping an hour,
unless a Needs-you item was added; held changes pile into the next ping. The baseline moves only when the
line was delivered, so a Discord failure is retried by the next render (the brief's run also falls back to
email, as before). Only `render` and the brief's `deliver` job post (the `ops` environment holds the
webhook); a reply-triggered re-render never posts or moves the baseline.
Preview without writing anything: `node scripts/marjorie/status-page.mjs --dry-run`
(live read-only `gh` data).

## Replying

Comment on the status issue. Only the owner's own account (`sffan15-sys`, with
`OWNER`/`MEMBER`/`COLLABORATOR` association) is ever acted on; this repo is public and every
other comment, and every bot comment, is ignored — the workflow's `if` and
`status-reply.mjs` both check.

- Four commands, each legal on ANY open item (task or decision):
  `done #N [note]`, `skip #N <why>` (closes as `skip`, which is final),
  `close #N <why>` (withdraws it, e.g. "wrong question, not a founder call"), and
  `decide #N <anything>`. If a decision lists options (a `Decide:` step line) and the
  answer starts with one, that option is recorded (extra words kept as detail);
  any other answer is recorded verbatim, never refused. Only a bare `decide #N`
  is answered with a question.
- Every close lands through ONE rolling PR, `Close HA #A, #B — owner replied on
  the status page`, on the bot-owned branch `status-page/ha-closes`
  (`lib/status-closes.mjs`). The pending closes live in the PR body as hidden
  `<!-- ha-close {...} -->` records; the branch is always rebuilt from the tip of
  `main` plus that list (header count recomputed from the file), then force-pushed
  with a lease — the only force-push anywhere, never `main` or a human's branch.
  Auto-merge uses `SOCIAL_POSTER_PAT` so required checks run. Two replies a minute
  apart therefore cannot conflict. The `heal` job (hourly, and on a push to
  `main` touching `HUMAN-ACTIONS.md` or `social/**`) rebuilds the branch whenever main has moved under it, drops a close
  someone else already made, and closes the PR if nothing is left.
- The page reflects a reply at once: the reply job re-renders right after the PR
  opens, and an answered item leaves Needs you for a small
  `✅ Closing — merging now` line (your answer + the PR) until the PR merges, then
  the line disappears. The ack comment carries the PR link.
- A reply for an item a close PR already carries (rolling, chat routine, or older
  per-item PR) is answered with a pointer to it; the first answer stands.
- An `#N` that is not open gets "isn't open" and nothing happens.
- **Closing is all it does.** A decision such as `assign` or `defer` is
  recorded, not executed; Marjorie reads the ledger and acts on it.
- Any other owner comment goes to Marjorie right away. The `reply` job answers with
  a `👀 Passed to Marjorie` comment and dispatches `routine-marjorie-status-reply.yml`
  (dispatch-only, the Discord chat routine's twin: `scripts/marjorie/status-relay.mjs`
  re-reads the comment from GitHub and passes it to the agent only if it is the
  owner's own comment on a status-page issue; prompt
  `docs/agents/runner-prompts/marjorie-status-reply.md`). She acts inside the chat
  routine's authority list and answers with one comment on the issue. Her reply is a
  bot comment, so nothing loops. If the dispatch fails the bot says so and the
  next morning brief still reads the comment.
- A `decide` answer whose first word is `skip` or `defer` also closes as `skip`.
- Only one reply job runs at a time (shared concurrency group); `heal` has its own
  lane and races it safely (force-with-lease; the loser rebuilds).

## The daily brief

`routine-marjorie-brief.yml` still runs at 12:00 UTC on Opus, but it no longer
opens a `Founders' Brief` issue. The agent writes the note with
`node scripts/marjorie/status-note.mjs write --body-file <path>` and the fan-view recap with
`status-note.mjs write-recap --body-file <path>` (3-5 plain bullets, no jargon); the `deliver`
job then re-renders the page, files the note's `- For Tree:` ask (unchanged
L1 behavior), and renders once more with `--notify`, which posts the shared change line
above if the page changed (the brief's new note counts). It no longer posts its own daily
line. `<!-- marjorie-ping date=… -->` is still stamped (date only, no Discord message id):
`brief-guard.mjs` reads it to keep a day from delivering twice, and the watchdog's
"brief exists" check reads the note's date (`status-note.mjs today`). Replies in `#marjorie` — including replies to the change ping — are handled by Marjorie's chat routine
(`bot-chat-poll` → `routine-marjorie-chat`), the owner's steering channel. The old `reply-poll.mjs` relay of
ping-thread replies onto this issue is retired (docs/decisions.md, 2026-10-01); `chat-inbox` skips only
approval/community `ref:` posts, so a reply to the ping is picked up as chat.
Re-pointed at the status issue: `chat-post.mjs`'s turn log lands there; dispatch-chase reads held markers from the
page body. `stamp-held` (run by `deliver`) shows the chase's held items on the page in
a "Held" section and records the hidden `marjorie-held` markers beside them, outside
Marjorie's sanitized note, so the brief never re-announces an item. Left alone:
`marjorie-brief-delivery-recovery.yml` still works on legacy `founders-brief` issues.

### Cleanup after this ships

As of 2026-09-30 there are 36 open `founders-brief` issues (#3357 through
#4630) — the old briefs were never auto-closed. Once the first status-page
ping has landed, close them in one pass with a note pointing at the status
issue (`gh issue list --label founders-brief --state open --json number`, then
`gh issue close <n> --comment "Superseded by the status page."` for each).
Closing #4630 also ends the reply poller's and chat turn log's work, which is
intended.

## Link previews

Every Marjorie webhook post and the `[chat failed]` bot notice carry
`flags: 4` (SUPPRESS_EMBEDS) in code (`scripts/marjorie/lib/discord.mjs`,
`lib/chat-delivery.mjs`) — not channel permissions, which would also remove
deliberate image embeds. Tree and community senders are other workstreams.

## First run and pinning

The first `--apply` creates the issue (label `status-page`) and tries to pin
it with the GraphQL `pinIssue` mutation using the workflow token. If GitHub
refuses, the issue still exists and updates; pin it once by hand (issue page →
Pin issue). The label is also in `scripts/marjorie/bootstrap-labels.mjs` and is
exempt from the work-ownership sweep (`EXEMPT` in `scripts/check-work-ownership.mjs`,
`LEDGER_LABELS` in `scripts/ops/unowned-sweep.mjs`) — it is a publication, not a task.

## Known limits

- A note write and a render can race; `status-note.mjs` re-reads and retries
  once, and fails loudly if the write still did not stick.
- The page body is capped at 60,000 characters (GitHub's limit is 65,536); the
  Shipped list is trimmed first.
- Journal comments from the brief land on the status issue inside a collapsed
  `<details>` block, one a day.

## Bursts and decisions (Bots v2 W7)

- **No owner comment is dropped.** The `reply` job's concurrency group keeps one pending run,
  so three comments in a burst used to lose the middle one. The job now sweeps the thread
  (`scripts/marjorie/lib/status-sweep.mjs`): it handles every owner comment after the newest
  `<!-- status-ack: ID -->` the workflow wrote, oldest first, and each reply carries its own
  ack marker. Re-running it finds nothing left to do. A stranger's comment is never handled
  and a marker from anyone but the workflow is never trusted. If the thread cannot be listed,
  only the triggering comment is handled.
- **A decision reaches its tickets.** On `decide #N <choice>` the job comments the decision,
  with a link to the owner's comment, on every issue or PR the item names
  (`scripts/marjorie/lib/decision-propagate.mjs`), once each (`<!-- decision-propagated: HA-N
  -->`). Marjorie's next brief moves the tickets the decision settles.
