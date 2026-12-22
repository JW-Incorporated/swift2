// automerge-keepup — the STRUCTURAL fix for the recurring stranded-PR problem
// (t_21a0cd6f, follow-up to t_dcb1f2c0's root-cause writeup).
//
// THE ROOT CAUSE THIS EXISTS FOR. t_dcb1f2c0 found that 6 of 7 stranded PRs on
// 2026-09-06 failed `build` for the SAME reason: they were opened against an
// older `main`, then main moved (OS-014, or any of the ~2-5-minute bot merges
// that land constantly), and the PR's own CI kept checking stale assumptions.
// `git merge main` into each fixed all 6 with ZERO conflicts — proving this
// was pure staleness, not a real content collision. `watchdog.yml`'s "PRs
// stuck" step only ever detects this 24h+ later and does not fix anything —
// by the time a founder or agent notices, the PR may need re-merging several
// times more as main keeps moving (documented in t_dcb1f2c0's writeup: #3794
// needed re-syncing THREE times chasing a 2-5-minute merge cadence).
//
// THE FIX: a scheduled job that keeps every eligible content-lane PR's branch
// fresh against `main`, continuously, before it ever goes stale enough to
// strand. This is pure maintenance (`git merge origin/main`, no content
// change) — never a content decision — so it is safe to run unattended at
// high frequency and it eliminates the failure class instead of alerting on
// it faster.
//
// SAFETY MODEL — deliberately as narrow as auto-merge-content.yml itself:
//   - Reuses the EXACT SAME branch/author gate (automerge-branch-author-gate.mjs)
//     that decides whether a PR is even eligible for unattended auto-merge.
//     A PR this job is willing to silently keep green is, definitionally,
//     already a PR GitHub's native auto-merge is willing to land unattended —
//     this job does not expand who/what may merge, it only keeps eligible
//     branches from going stale before they get the chance to.
//   - ALSO refreshes a PR (any branch name) that a known identity has already
//     armed for auto-merge — refreshing only merges main in; landing it is
//     still gated by the required checks.
//   - Skips PARKED_LABELS (hold, cie:escalate, founder-decision) — same three
//     labels watchdog.yml and auto-merge-content.yml already treat as "a
//     human deliberately wants eyes on this", mirrored here for the same
//     reason check-automerge-allowlist.mjs's "mirrors X; keep in step"
//     contract already documents for its own deny-prefix logic.
//   - Only ever merges `main` INTO a branch (fast-forwarding the branch to
//     include upstream changes) — never the reverse, never squashes, never
//     rewrites history. A conflict is left entirely alone: this job does
//     merge conflict resolution to no one; it reports and moves on.
//   - Bounded per run (`maxCount`) so a large stale backlog cannot turn one
//     scheduled tick into an unbounded number of pushes/CI runs — same
//     Actions-minutes discipline watchdog.yml's stuck-PR re-run budget
//     documents for itself.
//
// Usage (from the workflow, which owns the actual `git`/`gh` calls):
//   node scripts/automerge-keepup.mjs --prs-json /tmp/prs.json [--max 8]
//   node scripts/automerge-keepup.mjs --overlap --pr <n> --files <paths file> --live <"number\tpath" file>
//        --held <"number\tseconds" file> --now <epoch seconds> --behind-minutes <n>
//     prints "#N <path>" when this PR waits a pass: an older PR that is about to land changes a file
//     it changes too, and it has not waited in the last 45 minutes (the --held file remembers)
//   node scripts/automerge-keepup.mjs --build-failed --checks <check-runs JSON file>
//     prints "failed" when the newest `build` check failed, else "ok"
// prs-json is the JSON array from:
//   gh pr list --state open --json number,headRefName,baseRefName,isDraft,\
//     mergeStateStatus,labels,createdAt,author,autoMergeRequest --limit 100
// Prints one JSON array of { number, headRefName } candidates to refresh,
// oldest-open first, to stdout. Exit 0 always (an empty array is a normal,
// good outcome, not a failure) unless the input itself is unreadable/invalid
// (exit 2 — the check itself is broken, not "nothing to do").

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { evaluateBranchAuthorGate, isKnownContentAuthor } from './automerge-branch-author-gate.mjs';
import { runMain } from './lib/cli.mjs';

/**
 * `gh pr list --json author` renders the Claude GitHub App as `app/claude`;
 * the gate's lists hold `claude[bot]` (what `pull_request.user.login` returns
 * in auto-merge-content.yml). Normalise here, never in the gate.
 */
export function normalizeAuthorLogin(login) {
  return login === 'app/claude' ? 'claude[bot]' : login;
}

// Mirrors watchdog.yml's PARKED_LABELS and auto-merge-content.yml's own
// `hold`/`cie:escalate` handling — a PR deliberately held for a founder is
// not stale-and-forgotten, it is parked, and this job must not touch it.
export const PARKED_LABELS = ['hold', 'cie:escalate', 'founder-decision'];

/**
 * Is this PR (already fetched as a gh --json record) eligible for an
 * unattended `git merge origin/main` refresh?
 *
 * Pure so it is unit-testable without gh or a network. `pr` is one element
 * of `gh pr list --json number,headRefName,baseRefName,isDraft,
 * mergeStateStatus,labels,author,autoMergeRequest`.
 *
 * Eligible via EITHER the content-lane branch/author gate, OR auto-merge being
 * armed on the PR by a known identity (any branch name). tree/draft/* and
 * `social-draft`-labelled PRs are excluded on both.
 */
export function isRefreshCandidate(pr) {
  if (pr.isDraft) return false;
  if (pr.baseRefName !== 'main') return false;
  // BEHIND is the obvious case, but GitHub's mergeStateStatus is a single
  // value with a precedence order: a PR that is BOTH stale-behind-main AND
  // has failing/pending required status checks reports as BLOCKED, never
  // BEHIND — and the two stranded PRs t_159a1105 found (#3892, #3821) are
  // exactly that: their `build` check failed for a real content reason, so
  // GitHub reported BLOCKED even though `git merge main` still applied
  // cleanly. Restricting to BEHIND meant this job silently could never see
  // them: a PR whose CI fails even once instantly becomes permanently
  // invisible to the one workflow whose whole job is keeping it fresh. The
  // workflow's own dry-run-merge-then-abort-on-conflict step (not this
  // function) is what actually protects against a genuine conflict, so it's
  // safe to widen this filter to BLOCKED too — DIRTY (real conflict) and
  // CLEAN (nothing to do) are still excluded below.
  if (pr.mergeStateStatus !== 'BEHIND' && pr.mergeStateStatus !== 'BLOCKED') return false;
  const labelNames = (pr.labels || []).map((l) => (typeof l === 'string' ? l : l.name));
  if (labelNames.some((l) => PARKED_LABELS.includes(l))) return false;
  // Tree drafts are landed solely by social-tree-approve.yml, which reads the
  // PR head while the judge and the stamp are still writing to it; a keepup
  // merge commit there moves the head mid-approval. Never on either path.
  if (String(pr.headRefName || '').startsWith('tree/draft/')) return false;
  if (labelNames.includes('social-draft')) return false;
  const author = normalizeAuthorLogin(pr.author?.login);
  if (evaluateBranchAuthorGate({ branch: pr.headRefName, author }).ok) return true;
  // Second path: a code PR a trusted identity has ALREADY armed for auto-merge.
  // Refreshing grants nothing (merging stays gated by `build` + `parity-gate`);
  // it only stops one inherited red run from stranding it.
  return Boolean(pr.autoMergeRequest) && isKnownContentAuthor(author);
}

/**
 * Select which open PRs to refresh this run, oldest-open first (a PR that
 * has been stale longest is the most likely to have drifted furthest and the
 * most likely to be the one a human eventually has to chase by hand — same
 * "oldest first" priority watchdog.yml's stuck-PR step already uses),
 * bounded to `maxCount`.
 */
export function selectRefreshCandidates(prs, { maxCount = 8 } = {}) {
  return (prs || [])
    .filter(isRefreshCandidate)
    .slice()
    .sort((a, b) => Date.parse(a.createdAt || 0) - Date.parse(b.createdAt || 0))
    .slice(0, maxCount)
    .map((pr) => ({ number: pr.number, headRefName: pr.headRefName }));
}

/**
 * Two things, one number. How long an older PR counts as "about to land" after
 * its head commit was made (its CI run plus the auto-merge that follows), and
 * how long a PR that was held once may not be held again.
 */
export const OVERLAP_HOLD_MINUTES = 45;

/**
 * Two PRs that change the same file must not be re-checked against the same
 * `main` at the same moment: each goes green without the other's change, both
 * auto-merge, and the result was never tested. On 2026-12-22 one tick refreshed
 * #7981 and #7982 two seconds apart; each added `allowed_bots:` to one `with:`
 * map, both went green and merged 51s apart, and `main` held the key twice.
 *
 * `files`: paths this PR changes. `live`: [{ number, path }] for every OLDER
 * candidate that is about to land (see buildFailed for which are not).
 * Returns the first shared { number, path }, or null. The held PR is refreshed
 * on a later tick, after the older one merged (its change is then in the merge
 * and CI sees both) or went quiet.
 */
export function overlapHold(files, live) {
  const mine = new Set((files || []).filter(Boolean));
  return (live || []).find((entry) => mine.has(entry.path)) ?? null;
}

const FAILED_CONCLUSIONS = ['failure', 'timed_out', 'startup_failure'];

/**
 * True when the newest `build` check of a commit failed. Such a PR is not
 * about to land, it is red on its own account, so it holds nobody: an armed PR
 * that stays red is refreshed every time main moves, and without this rule it
 * would hold every younger PR that shares a file with it (MAP.md, the decision
 * log) on every pass, for as long as it stays open. A build that is running,
 * green, cancelled or not there yet is not a failure.
 * `checkRuns`: `check_runs` of GET /repos/{repo}/commits/{sha}/check-runs.
 */
export function buildFailed(checkRuns) {
  const builds = (checkRuns || []).filter((check) => check?.name === 'build');
  if (!builds.length) return false;
  const newest = builds.reduce((a, b) => (String(b.started_at ?? '') > String(a.started_at ?? '') ? b : a));
  return FAILED_CONCLUSIONS.includes(newest.conclusion);
}

/**
 * Whether this PR waits one pass, and the memory of who waited when.
 * A PR is held at most ONCE per OVERLAP_HOLD_MINUTES: `held` ({ [number]:
 * epoch seconds of its last hold }) is kept between passes by the workflow, and
 * a PR found in it is refreshed now, whatever it shares. `behindMinutes` (age
 * of the oldest commit on main the PR lacks) is the same promise without the
 * memory: a PR that has been behind main that long is never held, so a lost
 * memory file cannot make anything wait forever.
 * Returns { hold: { number, path } | null, held: the memory to keep }.
 */
export function holdDecision({ pr, files, live, held = {}, nowSeconds, behindMinutes = 0 }) {
  const windowSeconds = OVERLAP_HOLD_MINUTES * 60;
  const kept = Object.fromEntries(Object.entries(held).filter(([, at]) => nowSeconds - at < windowSeconds));
  const shared = overlapHold(files, live);
  if (!shared || kept[pr] !== undefined || behindMinutes >= OVERLAP_HOLD_MINUTES) return { hold: null, held: kept };
  return { hold: shared, held: { ...kept, [pr]: nowSeconds } };
}

/** `<number>\t<epoch seconds>` lines <-> { [number]: seconds }. */
export function parseHeld(text) {
  return Object.fromEntries(String(text ?? '').split('\n').map((line) => line.split('\t')).filter(([n, at]) => /^\d+$/.test(n ?? '') && /^\d+$/.test(at ?? '')).map(([n, at]) => [n, Number(at)]));
}
export const formatHeld = (held) => Object.entries(held).map(([n, at]) => `${n}\t${at}\n`).join('');

/** `<number>\t<path>` lines, as the workflow appends them. */
export function parseLive(text) {
  return String(text ?? '').split('\n').filter((line) => line.includes('\t')).map((line) => {
    const i = line.indexOf('\t');
    return { number: Number(line.slice(0, i)), path: line.slice(i + 1) };
  });
}

function parseArg(argv, name) {
  const i = argv.indexOf(name);
  return i === -1 ? undefined : argv[i + 1];
}

function cliMain() {
  const argv = process.argv.slice(2);
  if (argv.includes('--hold-minutes')) {
    console.log(OVERLAP_HOLD_MINUTES);
    return 0;
  }
  if (argv.includes('--build-failed')) {
    // Prints "failed" when the newest `build` check in the given check-runs JSON failed, else "ok".
    console.log(buildFailed(JSON.parse(readFileSync(parseArg(argv, '--checks'), 'utf8')).check_runs) ? 'failed' : 'ok');
    return 0;
  }
  if (argv.includes('--overlap')) {
    // Prints "#N <path>" when this PR waits a pass for an older live PR that changes one of its
    // files, and writes that down in the --held file; prints nothing otherwise.
    const heldFile = parseArg(argv, '--held');
    const { hold, held } = holdDecision({
      pr: parseArg(argv, '--pr'),
      files: readFileSync(parseArg(argv, '--files'), 'utf8').split('\n'),
      live: parseLive(readFileSync(parseArg(argv, '--live'), 'utf8')),
      held: heldFile && existsSync(heldFile) ? parseHeld(readFileSync(heldFile, 'utf8')) : {},
      nowSeconds: Number(parseArg(argv, '--now')),
      behindMinutes: Number(parseArg(argv, '--behind-minutes') ?? 0),
    });
    if (heldFile) writeFileSync(heldFile, formatHeld(held));
    if (hold) console.log(`#${hold.number} ${hold.path}`);
    return 0;
  }
  const prsPath = parseArg(argv, '--prs-json');
  // NOTE on --max: this bounds how many PRs we SCAN, not how many actually
  // get refreshed — the workflow enforces its own separate REFRESH_BUDGET
  // and only counts an actual push against it. Widening eligibility to
  // BLOCKED (see isRefreshCandidate) means some scanned candidates turn
  // out to already contain all of main (GitHub reports BLOCKED for a
  // failing/missing check alone, not only staleness); the workflow skips
  // those via a cheap ancestry check before ever attempting a merge, so a
  // low fixed scan cap here would let a run's oldest no-op candidates
  // permanently exclude newer genuinely-behind PRs from ever being seen
  // (codex review finding on t_159a1105/PR#3973) — default is intentionally
  // large (effectively "scan everything gh pr list returned").
  const maxCount = Number(parseArg(argv, '--max')) || 100;
  if (!prsPath) {
    console.error('usage: automerge-keepup.mjs --prs-json <path> [--max N]');
    return 2;
  }
  let prs;
  try {
    prs = JSON.parse(readFileSync(prsPath, 'utf8'));
    if (!Array.isArray(prs)) throw new Error('not an array');
  } catch (err) {
    console.error(`automerge-keepup: could not read/parse ${prsPath}: ${err.message ?? err}`);
    return 2;
  }
  const candidates = selectRefreshCandidates(prs, { maxCount });
  console.log(JSON.stringify(candidates));
  console.error(
    `automerge-keepup: ${prs.length} open PR(s) seen, ${candidates.length} selected to scan (cap ${maxCount}); workflow applies its own push budget on top.`,
  );
  return 0;
}

const invokedDirectly =
  process.argv[1] && process.argv[1].split('\\').join('/').endsWith('scripts/automerge-keepup.mjs');
if (invokedDirectly) {
  runMain(cliMain, { name: 'automerge-keepup' });
}
