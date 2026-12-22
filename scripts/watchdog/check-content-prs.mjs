// Which content updates are open and not landing? Read-only, no AI.
//
// A content PR is meant to land by itself within minutes. One that is still open after 12 hours with a merge
// conflict or a red or missing `build` is stuck: its stories are not on the site and nothing retries it. The older
// "PRs stuck" step in watchdog.yml missed exactly this in December 2026: a conflicting PR shows no failing check, so
// it was invisible, and a PR its own lane had labelled `founder-decision` was skipped as parked (#7857 and #7886 sat
// for four days). So this check reads the conflict state itself, and no label silences it.
//
// Usage: node scripts/watchdog/check-content-prs.mjs --alert-body <file> [--prs-json <file>]
// Env:   GH_TOKEN and REPO (or GITHUB_REPOSITORY), unless --prs-json gives the list.
// Exit:  0 = nothing stuck (caller closes the alert), 1 = stuck PRs (caller opens it),
//        2 = the check itself broke (caller leaves that alert alone and opens one about the check).
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { runMain } from '../lib/cli.mjs';
import { isMain } from '../lib/is-main.mjs';

const HOUR_MS = 3_600_000;
/** A content PR may be open this long before it counts as stuck. */
export const STUCK_AFTER_HOURS = 12;
/** The label auto-merge-content.yml puts on a PR it cleared to land unattended. */
export const CONTENT_LABEL = 'automerge:content';
/** The daily Vault Run's branches: content even when the gate declined to arm them. */
const CONTENT_BRANCH = /^vault\//;
const RED = new Set(['FAILURE', 'CANCELLED', 'TIMED_OUT', 'ACTION_REQUIRED', 'STARTUP_FAILURE', 'ERROR']);
export const PR_FIELDS = 'number,headRefName,baseRefName,isDraft,createdAt,updatedAt,labels,mergeable,mergeStateStatus,autoMergeRequest,statusCheckRollup';

const labelsOf = (pr) => (pr.labels ?? []).map((l) => (typeof l === 'string' ? l : l.name));

/**
 * Is this one of the PRs that should land without anyone? Social drafts wait for their own approval and are not.
 * A GitHub draft counts: the Vault Run opens its PR as a draft for a few minutes, and turns a PR it could not repair
 * back into one, which also takes it out of auto-merge and out of every other stuck-PR check.
 */
export function isContentPr(pr) {
  if (pr.baseRefName !== 'main') return false;
  const labels = labelsOf(pr);
  const branch = String(pr.headRefName ?? '');
  if (labels.includes('social-draft') || branch.startsWith('tree/draft/')) return false;
  return labels.includes(CONTENT_LABEL) || CONTENT_BRANCH.test(branch);
}

/** The newest `build` result on the PR: 'red', 'green', 'running' or 'missing'. */
export function buildState(pr) {
  const builds = (pr.statusCheckRollup ?? [])
    .filter((c) => (c.name ?? c.context) === 'build')
    .sort((a, b) => Date.parse(b.completedAt ?? b.startedAt ?? 0) - Date.parse(a.completedAt ?? a.startedAt ?? 0));
  if (!builds.length) return 'missing';
  const result = String(builds[0].conclusion || builds[0].state || '').toUpperCase();
  if (RED.has(result)) return 'red';
  return result === 'SUCCESS' ? 'green' : 'running';
}

/** Labels that keep auto-merge-content.yml from arming a PR (its own `blocker` list, and automerge-keepup's PARKED_LABELS). */
export const PARKING_LABELS = ['hold', 'cie:escalate', 'founder-decision'];

/** Why this PR cannot land, as short phrases; `[]` when nothing stops it. */
export function blockers(pr, nowMs) {
  const why = [];
  if (pr.isDraft) why.push('still a draft, so nothing will merge it');
  // A content PR lands only through auto-merge. Parked or unarmed, it stays open however green it is: the Vault Run
  // parks a PR it could not repair and then never looks at a parked PR again (vault-run.md STEP 0).
  const parked = labelsOf(pr).filter((label) => PARKING_LABELS.includes(label));
  if (parked.length) why.push(`parked with ${parked.map((label) => `\`${label}\``).join(', ')}, so auto-merge is off`);
  else if (!pr.isDraft && !pr.autoMergeRequest) why.push('auto-merge is off');
  const conflict = pr.mergeable === 'CONFLICTING' || pr.mergeStateStatus === 'DIRTY';
  if (conflict) why.push('conflicts with main');
  const build = buildState(pr);
  if (build === 'red') why.push('`build` is red');
  // GitHub runs no checks on a PR that conflicts, so a missing build says nothing new there. And a commit pushed in
  // the last hour may simply not have its checks yet.
  else if (build === 'missing' && !conflict && nowMs - Date.parse(pr.updatedAt ?? pr.createdAt) >= HOUR_MS) why.push('no `build` check ran on its last commit');
  return why;
}

/** Content PRs open longer than the limit that cannot land, oldest first. */
export function stuckContentPrs(prs, nowMs, afterHours = STUCK_AFTER_HOURS) {
  return (prs ?? [])
    .filter(isContentPr)
    .map((pr) => ({
      number: pr.number,
      branch: pr.headRefName,
      hours: Math.floor((nowMs - Date.parse(pr.createdAt)) / HOUR_MS),
      why: blockers(pr, nowMs),
      armed: Boolean(pr.autoMergeRequest),
      labels: labelsOf(pr).filter((l) => l !== CONTENT_LABEL),
    }))
    .filter((pr) => pr.hours >= afterHours && pr.why.length)
    .sort((a, b) => b.hours - a.hours);
}

const age = (hours) => (hours >= 48 ? `${Math.floor(hours / 24)} days` : `${hours} hours`);

/** The alert text for a list from `stuckContentPrs`. */
export function alertBody(stuck, afterHours = STUCK_AFTER_HOURS) {
  const lines = stuck.map(
    (pr) => `- #${pr.number} (\`${pr.branch}\`, open ${age(pr.hours)}): ${pr.why.join(', ')}. Auto-merge ${pr.armed ? 'on' : 'off'}${pr.labels.length ? `, labels: ${pr.labels.join(', ')}` : ''}.`,
  );
  return [
    `@sffan15-sys — ${stuck.length} content update(s) have been open more than ${afterHours} hours and cannot land. The stories in them are not on the site, and no run comes back for them.`,
    '',
    ...lines,
    '',
    'To get it fixed, open the Swift2 project in Claude Code and paste: "Repair the stuck content PRs named in the watchdog alert \'Watchdog: content update(s) stuck for 12 hours\', following docs/agents/content-stuck-prs.md. Keep both sides of every conflict."',
    '',
    'This alert closes itself once every content PR has landed or is closed.',
  ].join('\n');
}

/** `nowMs`: the time the ages are counted to; a caller (a test) may hand it one. */
export function main({ nowMs = Date.now() } = {}) {
  const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
  const finish = (code, text) => { console.log(text); if (arg('--alert-body')) writeFileSync(arg('--alert-body'), `${text}\n`); return code; };
  try {
    const repo = process.env.REPO ?? process.env.GITHUB_REPOSITORY;
    const prs = JSON.parse(
      arg('--prs-json')
        ? readFileSync(arg('--prs-json'), 'utf8')
        : execFileSync('gh', ['pr', 'list', '--repo', repo, '--state', 'open', '--limit', '200', '--json', PR_FIELDS], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }),
    );
    if (!Array.isArray(prs)) throw new Error('the PR list is not an array');
    const stuck = stuckContentPrs(prs, nowMs);
    return stuck.length ? finish(1, alertBody(stuck)) : finish(0, `No content PR has been stuck for more than ${STUCK_AFTER_HOURS} hours.`);
  } catch (err) {
    console.error(`check-content-prs could not run: ${err.message}`);
    return 2;
  }
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'check-content-prs' });
