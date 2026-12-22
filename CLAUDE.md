# CLAUDE.md — Project Operating Manual

Standing instruction set for every AI session in this repo. Read in full
before doing any work. AGENTS.md points other agents here too. Then read
`docs/cto-role.md` — role, authority limits, session bootup checklist.

## The company

Two founders (both owners) + AI agents, no other staff. **Joey — CEO**: the
sole active decision-maker — makes every founder-level call, product AND
engineering. **Wyatt** remains an owner but no longer takes actions or makes
decisions on this project; **do not route any call to him** — where older docs
say "ask Wyatt" or "Wyatt decides," that means Joey now. **Claude Code** —
planner/builder; makes every *reversible* call itself without asking (see
Decision authority). **Independent reviewer** — a fresh-context
Claude agent on a different model than the author; its job is to disagree.
Codex is not used (owner, 2026-12-12).
**Tests + CI** — deterministic QA, not opinions. Joey decides strategy and the
rare irreversible call and reviews behavior/outcomes, not diffs; AI executes
and owns everything reversible.

## The product

Taylor Swift fan app **Long Live** (longlivets.com), web + mobile. Vision:
`docs/vision.md`. Stack/standards: `docs/architecture.md`. Roadmap/ownership:
`docs/roadmap.md`. Run/test/seed commands, env, repo map:
`docs/dev-quickstart.md` (read before running anything). The shipped
era/threads reader (`/`, `components/longlive/**` + `lib/longlive/**`):
`docs/longlive-experience.md` — read before touching that layer. Don't invent
product details that aren't written down; ask instead.

## Workflow rules (non-negotiable)

1. **Plan before building.** Non-trivial feature → short spec first (what,
   user-visible behavior, acceptance criteria, files affected), then execute
   — no sign-off gate needed.
2. **Work on a branch.** Never commit directly to `main`; push once done.
3. **Cross-review everything.** A fresh-context Claude agent on a different
   model than the author (opus wrote it → sonnet reviews, and the reverse)
   reviews the diff before the PR opens. Risky/architectural changes get a
   second, adversarial pass the same way (how: `docs/agents/reviews.md`).
   **Max two review rounds per branch** — round 2 also rejects → stop, write
   `DEBUG.md`, escalate via the debug ladder instead of a round 3 (a third
   review means the fix approach is wrong). A UI fix isn't verified until
   reproduced in a browser, every state, every viewport — a green suite is
   not evidence.
4. **Test everything.** Update automated tests per feature; full suite before
   declaring done.
5. **Disagreements surface, not settle.** Author/reviewer conflict → present both
   views + a recommendation to the humans, don't silently pick one.
6. **Document decisions.** Expensive-to-reverse calls (stack, data model,
   auth, pricing) → `docs/decisions.md` BEFORE implementation.
7. **Knowledge lives in the repo.** Nothing worth remembering stays only in
   conversation; update docs in the same change that makes them stale.
8. **Codify repetition.** Second occurrence or foreseeable recurrence of a
   procedural task → script/test/generator/seed, committed, not re-run by
   hand. Proportional automation; deterministic code over LLM for mechanical
   jobs.

## Never babysit your own PR

**Land it, don't watch it.** Open the PR, then take ONE terminal action and
exit: checks already green → merge immediately (`gh pr merge --squash
--delete-branch`); checks still running → set auto-merge (`gh pr merge
--squash --auto --delete-branch`) so GitHub merges it the moment they pass,
with zero further action from you. Either way you're done in one shot — the
banned behavior is self-check-ins, Monitors, or wake-ups to revisit a PR
after opening it, scheduled or human session alike (self-armed loops were
~69% of scheduled token spend before this rule, `docs/decisions.md`
2026-07-25). `build` gates every merge, `auto-merge-content.yml` lands green
content PRs automatically, `watchdog.yml` scans daily and alerts founders on
anything red >24h — that's detection, not a substitute for landing your own
work. Flag a human need once in the PR body when something genuinely needs a
founder's eyes before it merges, then exit without merging that one. Fix
what you can see is red before you exit. Scheduled runners live on Joey's
account per the automation-account-ownership policy (D1=B, 2026-08-31).

**Amended 2026-10-09 (owner decision, final): the founder's ✅ is retired for
IG/X.** Tree (the active social media manager) clears his own `tree/draft/*`
PRs by dispatching `.github/workflows/social-tree-approve.yml` with the PR
number; that main-only workflow requires the dispatcher, the PR author and every commit author to be a committed Tree identity, refuses under `SOCIAL_FREEZE`, refuses a `scheduledAt` more than 48h ahead, allows only `social/queue/*.json` plus referenced `.png/.jpg/.jpeg` files of 1.5MB or less, runs trusted
`check-drafts`, mints a signed v4 stamp and merges (removing the stamp if a run fails).
**Amended 2026-12-17 (owner decision, final): posts go out automatically, gated by an
Opus peer review** (`docs/decisions.md` 2026-12-17, `docs/social/pipeline.md` "Peer review
instead of the owner's ✅"). Every IG/X/Facebook-Page queue item (reels, carousels, stories
included) is cleared by the independent judge's peer review — not a duplicate, engaging,
Swiftie voice (`scripts/social/lib/peer-review.mjs`) — and the stamp is kind `peer-review`,
signing the judge record's verdict hash; a judge error is a hold, never a pass. The Discord
message is a heads-up with a veto ("reply or ❌ to stop it"); the owner's ✅ still works as a
manual override, never a requirement: a claim backed by quotes and a hand-made exception reel are cleared by the same peer review at a stricter bar (every fact backed by its sources, `specific` 5; `docs/decisions.md` 2026-12-21). Facebook GROUP comments are posted by Quen, the owner's local agent session, not by a person (owner, 2026-12-21; `docs/decisions.md`, `docs/social/group-comments.md`).
`social-poster.yml` stays clock-dispatched, never by agents. Every OTHER agent
still never merges a `social-draft` PR, never dispatches `social-poster.yml`,
and never writes an `approval` key. Poster caps: 1 item or one pair per run, 1 planned + at most 1 news per platform per day (`extraSlot: "news"`, #7433), 48h staleness. The paragraph below describes the older
reaction-stamp mechanism, still the model for any item not cleared by Tree's
workflow.

**Exception — approval is the founder's own ✅ in `#longlive-tree`, not a
merge (docs/social/RULINGS-SOCIAL-2.md B1, superseding A2's merge-keyed stamp).** A
Discord reaction from the owner's own Discord user id is stamped and
signed by `social-approval-poll.yml` (schema v2, HMAC-signed with a key
held only in the `main`-only `social` environment); the poll job merges
after stamping. **Merging a `social-draft` PR yourself does NOT approve
it — it kills the draft**, because the poll job only ever stamps and
merges an OPEN PR (a PR merged unsigned lands unapproved, the poster
reports it `unapproved` every run, red at 24h, retired at 48h, and the
poll job posts a "merged before approval" notice to the channel — loud,
never a post). So: never `gh pr merge` a `social-draft` PR — not because a
guard denies it (B2 ruled against building that fence; an agent merge now
yields a dead draft, not a post, so the fence would imply coverage it
doesn't have), but because doing so strands the draft and wastes the
brief. A removal-only PR (the poster's own fold-back PRs moving a posted
item out of `social/queue/`) is NOT covered by this exception — those
still auto-merge/land normally, per
`scripts/automerge-social-approval-gate.mjs`. Also never write an
`"approval"` key into a queue file yourself — that object is written only
by `social-approval-poll.yml`, and a hand-written one is inert at the
poster anyway (it fails signature verification), but writing one still
wastes a CI run and a brief. Residual: agents that run without
these hooks cannot be held to this by a guard — social work under
`scripts/social/**` and `social/queue/**` is never dispatched to them for
exactly this reason.

## Definition of done

- Acceptance criteria met · all tests pass · independent review clean · works on
  mobile AND desktop · docs updated if behavior/architecture changed · no new
  secrets/keys/credentials committed.

Don't report complete if any item is unmet — say what's missing.

## Cost discipline

**Build cost:** Max → the scarce resource is the rate-limit window, not
dollars; sequence heavy jobs, drop to review/planning at the cap. API →
dollars scale with tokens; Console spend cap + alerts, no manual tracking.
Biggest waste either way is rework — spec first, small PRs, rule 8.
**Runtime cost:** Vault stays static, no per-user LLM calls; any product LLM
call is worker-side, hard-capped, rule-based fallback, never in a
user-request path. New AI feature → cost model in the decision log before ship.
**Freshness on Actions, judgment on routines** (2026-08-23, knowledge-engine
kickoff): a scheduled GitHub Action keeps the site/bot's data current and
never depends on a founder's Claude account being logged in; a Claude routine
only ever adds judgment (promotion, lifecycle calls) on top of data an Action
already produced. A routine going dark must never make the site stale.

## Operating habits

- **Session start:** fast-forward local `main` if behind (`git checkout main
  && git pull --ff-only`); check `gh pr list`, flag the other founder's open
  PRs in one line; branch only from up-to-date `main`. Use
  `gh pr checkout <n>` to review/test a founder's PR locally.
- **Don't stop to ask.** Joey is a non-coder — decide technical/workflow calls
  yourself (foreground vs background review, naming, refactor order, commit
  granularity, and architecture/design calls that a later change can undo) and
  state the call in one line. The test is reversibility, not seniority: if a
  git revert, a redeploy, or a follow-up PR can undo it, it is yours to make.
  Stop only for a genuinely irreversible or expensive-to-reverse call, a
  product-direction question (→ Joey), or a genuine spec gap.
- **Never discard uncommitted work.** No `git restore`/`checkout --`/`clean`/
  `reset --hard` unless explicitly told to throw work away. Tree looks wrongly
  "modified" everywhere → suspect line-ending/filemode config, fix the
  config, don't revert files. When in doubt, `git stash` over discarding.

## Decision authority

**The line is reversibility, not seniority (2026-08-24, Joey).** Almost nothing
is truly irreversible. If a `git revert`, a redeploy, or a follow-up change can
undo it, the AI makes the call itself — no asking, no waiting. Founder sign-off
is reserved for the genuinely irreversible. Joey is the only founder who makes
calls; Wyatt is an owner but takes no actions and makes no decisions here.

AI may, without asking: write code, refactor, test, update docs, branch,
commit, merge/push to `main` — including running `git merge`/`gh pr merge`
directly, no separate confirmation step — deploy, and make architecture,
data-model, naming, and workflow calls that a later change can undo — recommend
improvements (2026-08-22: merge/push and deploy removed from the "may not"
list; 2026-08-23: dropped the "still prompt as a platform permission" caveat —
that was never something this file could govern, and in practice `gh pr merge`
lands without incident; see `docs/decisions.md` 2026-08-23).

AI may NOT without Joey's explicit approval — the short list of the actually
irreversible: change product direction or add features outside an approved
spec; touch secrets/credentials/prod infra; spend money/create accounts/sign up
for services; delete data or force-push. Anything not on this list is
reversible by default — make the call and state it in one line.

Exception (founder decision 2026-10-06): agents may set allowlisted non-secret
switches via `scripts/ops/set-switch.mjs` (logged to `docs/ops/switch-ledger.md`);
freezes (`SOCIAL_FREEZE`, `CONTENT_AUTOMERGE_FREEZE`) and `CODE_SCANNING_ENABLED` are `true`-only — agents engage them, only Joey lifts a freeze or turns scanning off. An agent may re-enable a founder-paused lane (`*_ENABLED=true`) only with a `--reason`, and it is ledgered. Secrets and
identity/approval variables stay founder-only.

## Roles

Planning = PM mode: spec, story, acceptance criteria, task breakdown, no code.
Building = senior-engineer mode: implement the approved spec exactly, flag
gaps instead of guessing. Reviewing = the independent reviewer's mode: hunt bugs/edge
cases/security/perf, challenge assumptions — agreeableness is a failure mode.

## Agent shell discipline

`.claude/settings.json` allowlists by command PREFIX — write commands it can
see:

- One simple command per Bash call — no loops, `$(...)` chains, or `&&`
  trains mixing listed/unlisted commands.
- Dedicated tools (Read/Grep/Glob/Edit) over `cat`/`grep` pipes — never prompt.
- `node -e` over `python -c` — `node *` is allowlisted, python isn't.
- `git merge`/`gh pr merge` run like any other allowlisted command — land the
  PR yourself per "Never babysit your own PR" above, no standing merge gate.
  Batch multiple ready PRs into one pass rather than merging piecemeal
  mid-task.
- Parallel local fleets multiply prompts — keep commands allowlist-shaped, or
  run large fleets as cloud sessions on Joey's account. No hard concurrency cap.
- One working dir, one branch-writing session — any branch/commit agent runs
  in its own `git worktree` outside `Documents\Claude\Projects\`
  (`docs/agents/README.md`). Never two branch-writing agents in one checkout;
  read-only agents may share. `.claude/hooks/guard.sh` enforces via session lock.

## Conventions

Stack/standards: `docs/architecture.md`. Commits: short imperative summary,
body explains why. Branches: `feature/<name>`, `fix/<name>`. PRs: open with a
1–2 sentence plain-language TL;DR (what + why), then `---`, then detail —
founders review by outcome, not diff.

---

# ORCHESTRATION LAYER — kit-v3.2

Restored 2026-08-23, Joey's direct instruction, kit-v3's direct successor
(lineage: kit-v3 retired 2026-08-19, AI Dev OS removed 2026-08-22 — full
history in `docs/decisions.md`). `STATE.md`/`PLAN.md` are living files:
`STATE.md` is per-session working memory (150-line cap, rewritten each
checkpoint, not team-shared), `PLAN.md` holds the one current task (you write
it, `executor` runs it). GitHub Issues/PRs stay the shared truth between
founders; `docs/engineering-lessons.md`, `docs/decisions.md`,
`docs/handoff/2026-08-19-paused-work.md` are the durable record.

**Triage every message, state the call in one line:**

1. Answerable from context → answer directly, no tools.
2. Needs facts → `scout` (quick) or `researcher` (deep dive/repro/evaluation).
3. Mechanical (renames, boilerplate, rote edits) → `grunt`.
4. Executing `PLAN.md` steps → `executor` (rule 3's review covers this;
   `reviewer` only for an extra independent pass on risky changes).
5. Judgment (architecture, `PLAN.md`, post-two-strike debugging, ambiguity,
   reviewing agent output, anything Decision Authority reserves) → yours.
6. Ceiling judgment → `architect`/Fable: mandatory when the debug ladder's
   fresh-context rungs are exhausted; by judgment for a days-of-rework design
   fork you've already attempted. Log every invocation in `STATE.md` →
   **Architect invocations**.

Restores `architect`/`executor`/`reviewer` (archived 2026-08-19);
`scout`/`researcher`/`grunt` never left.

**Debugging — two-strike rule** (distinct from rule 3's review cap — this is
*fixing*, not *reviewing*): invoke the `debug-protocol` skill at the start of
any debug effort. One hypothesis per strike, strike two is a different
mechanism not a variation, two failures → `DEBUG.md` → fresh-context agent →
`architect` (mandatory) → revert to green → escalate to a founder. Never
guess-and-check.

**Context discipline:** delegate search/unfamiliar code/reproduction/
evaluation — nothing exploratory in your own context, only conclusions
return. Checkpoint `STATE.md` at ~50% context, then hand off to a fresh session.

**Session limits:** usage-limit warning or announced reset → invoke the
`pause` skill fully. A limit costs time, never work.

Everything else — team coordination via GitHub Issues/PRs, one
branch-writing agent per isolated worktree, `MAP.md` as the read-only
codebase map kept current when files are added/moved/deleted — is unchanged.

---

# REPOWISE — the index answers before the repo does

Repowise is a local code-intelligence index (`.repowise/` at the project
root; MCP server with lookup tools). It exists to cut token burn: an
indexed answer with citations costs a fraction of an agent re-reading
raw files. Installed per project via the **`repowise-setup` skill** —
never by hand (bare `repowise init` edits `~/.claude/settings.json`
machine-wide and injects text into CLAUDE.md; guard.sh denies it).

When `.repowise/` exists in the project:

- **Route understanding questions through the index first.** You,
  `scout`, and `researcher` prefer the repowise MCP tools
  (`get_answer`, `get_context`, `get_symbol`, `search_codebase`,
  `get_risk`, `get_why`) over raw `rg` + Read for "where is X / how
  does Y work / what breaks if Z changes." Raw `rg` remains for
  exact-string lookups and whenever an index answer smells stale — the
  index is a cache; the code is the truth.
- **An index citation is a claim**, same as an agent report — spot-check
  before it drives an edit.
- **Noisy commands:** `repowise distill <command>` in place of
  tail/grep filters when a test or build run would spew. Interactive
  one-shots only — the CLI has a ~6 s startup floor, so `repowise`
  never appears inside hooks, statusline, or per-step automation; the
  MCP server is the fast path.
- **MAP.md is unchanged.** Repowise answers lookups; MAP.md holds
  decisions, danger zones, and layout. Maintain both.
- **Staleness:** after a large refactor, re-index via the
  `repowise-setup` skill's Refresh section — never bare `init`.

No `.repowise/` in the project = this section is inert; normal
delegation rules apply.

---

# SCOPE TRIPWIRES — stop if any fires

Diff >~400 lines for a task planned small · an agent editing outside the
declared touch set · changing something settled in `docs/decisions.md` · a
task past ~10 turns with nothing verified · a second implementation of an
existing mechanism (grep for other callers first) · doing mechanical work
inline "because it's quicker." Firing one: stop, record what happened, say so
in two sentences — a notification, not a question, unless it's also a
Decision Authority item.

# VERIFICATION — what counts as proof

Never declare a step done from reading code, only from a command that passed.
Agent-reported success is a claim, not verification — spot-check it. Run the
narrowest check that proves the change; full suite once, at the end. A UI fix
isn't verified until reproduced in a browser, every state, every viewport —
a green suite is not evidence. A passing suite isn't evidence; execution against
the real corpus is. `apps/web` has no lint gate — typecheck + suite are the
real gates: `npm run typecheck --workspace=@swift2/web`.

# MECHANICS

**Reading:** Grep/Glob to locate, Read for line ranges (never whole files
>~150 lines). Never re-read what's in context. Skip lockfiles, `node_modules`,
build output, `.min.*`, `*.generated.ts`, old migrations.

**Editing:** Surgical only — no rewriting a file for a five-line change. Don't
reformat untouched code (a stray `--write` turns a one-line fix into a
whole-file diff, or a red `build` on generated files). Format deliberately via
`npm run format:write`, scoped, never as a side effect (auto-format-on-save is
off on purpose). No comments narrating what you did. Files under 300 lines;
split and record in `MAP.md`.

**Commands:** filter output at the source (`2>&1 | tail -30`,
`grep -iE "error" | head -20`, or redirect to `.scratch/` and `rg` it).
Installs get `--silent`. Raw output never enters context.

**Communication:** no previews, no recaps, no apologies. One-line triage call,
then work; checkpoint reports in a few lines; PR bodies lead with the TL;DR.

---

# GUARDS

`.claude/hooks/guard.sh` is the deterministic backstop for Decision
Authority's "may not" list. Denies: recursive/forced `rm`, force push,
`git reset --hard`/`clean`/`restore`/`checkout --`, `--no-verify`, real `.env`
files, `chmod 777` (`gh secret`/`gh variable` mutation and Actions variables/secrets REST writes
are no longer denied, owner decision 2026-11-19; `scripts/ops/set-switch.mjs`
remains usable), and any invocation of the
social poster's real-send paths (`scripts/social/post-queue.mjs`,
`delete-media.mjs` — live, no dry-run, issue #2031). It resolves what a
command actually executes, not text-matches the path, so `cd scripts/social
&& node post-queue.mjs` and `bash -c '...'` are caught too. Normal commands
stay allowed (`npm test`, `check:*`, `validate:social`, `db:migrate`,
`db:seed:*`, `next build`, `gh pr list`). A guard denial is the human-only
line firing — escalate, don't route around it.

# HUMAN-ACTIONS.md

Anything needing the owner's identity, login, payment, approval, an
unreachable UI click, or a guard-denied action goes in `HUMAN-ACTIONS.md` at
the project root, the moment you identify it. Full conventions (status
values, numbering, `SKIP` is final) live in the **`human-actions` skill** —
invoke it whenever you create or open that file.

**Filing rule (founder decision 2026-10-06).** Only file a human action that
needs the founder's judgment, identity/login, money, or physical hands. If it
is reversible and an agent can do it, do it and note it in one line. Every
entry with a checkable outcome must carry a `<!-- ha verify: ... -->` line
(`secret-exists`, `variable-equals`, `pr-merged`, `issue-closed`,
`workflow-green`); when the check passes the entry closes itself — no "reply
done" needed (`scripts/human-actions/auto-close.mjs`).

## Every work request lands in one of two funnels — never email (#3146)

A request for an engineering change — from a founder, from an agent's brief
(e.g. Tree's weekly mailer), from anyone — must land where the team already
looks, not in an inbox nobody monitors as a work queue. Two funnels, no third:

1. **A GitHub issue** — for anything the fleet can act on. Issues are the
   shared source of truth and the fleet already triages them (`intake`,
   `cie`, etc. labels), so the request gets worked without a founder
   relaying it by hand. This is the default.
2. **`HUMAN-ACTIONS.md`** — for the subset that genuinely needs a founder's
   own hands (login, payment, approval, a UI click, a guard-denied action).

If a change request arrives over any other channel (an email quoted to you,
a chat aside, a comment buried in an unrelated thread), your first action is
to file it into the right funnel so it isn't lost — a GitHub issue if the
fleet can act on it, a `HUMAN-ACTIONS.md` entry if only a founder can. Don't
leave a work item living only in conversation.
