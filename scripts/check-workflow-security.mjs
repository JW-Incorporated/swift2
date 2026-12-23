// Security rules for .github/workflows/*.yml and the local composite actions. Offline, no LLM.
//
// WHY (security sweep 2026-12-23). This repo is PUBLIC, its workflows hold posting tokens and PATs, and the
// repository default gives a workflow token write access. The sweep found two holes that a rule would have caught:
// social-approval-notify.yml ran its secret-holding job for a fork's pull request (no same-repo test), and
// auto-merge-content.yml's guard job ran a pull request's own script. Each rule below is one way a public repo
// loses its secrets or its main branch; a finding fails `build` (the vitest run of check-workflow-security.test.ts).
//
// RULES
//  permissions    Every workflow declares top-level `permissions:` (never `write-all`): without it the token can
//                 write everything.
//  pin            A third-party action is pinned to a full commit SHA. A tag can be moved to new code that then
//                 runs with our secrets. `actions/*` and `github/*` are GitHub's own; ALLOW_UNPINNED lists the rest.
//  injection      No attacker-written text (a PR title, body or branch name, an issue or comment body, a commit
//                 message) is pasted into a `run:` script by `${{ }}`. Pass it through `env:` instead.
//  trigger        Only the workflows in PRIVILEGED_TRIGGERS may use a trigger that an outsider can fire while the
//                 workflow holds secrets (pull_request_target, workflow_run, issue_comment, issues). Adding one
//                 means reading this file first.
//  head-checkout  A pull_request_target or workflow_run workflow never checks out the PR's head.
//  fork-gate      Under pull_request_target, a job that holds a secret or a write token says, in its own `if:`,
//                 that the PR's head is in this repository, or is listed in FORK_GATED_ELSEWHERE with the place
//                 that refuses a fork.
//
// node scripts/check-workflow-security.mjs   (exit 1 with one line per finding)

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { runMain } from './lib/cli.mjs';
import { isMain } from './lib/is-main.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Owners whose actions may be used by tag: GitHub's own. */
export const TRUSTED_ACTION_OWNERS = ['actions', 'github'];
/** A third-party action deliberately left on a tag: `owner/repo` -> why. */
export const ALLOW_UNPINNED = {
  'anthropics/claude-code-action':
    'the agent runner of every routine; it ships with the Claude Code release it runs, and a stale pin stops the routines. Pinning it is an owner decision (security sweep 2026-12-23).',
};
/** The only workflows that may use each outsider-fireable trigger. */
export const PRIVILEGED_TRIGGERS = {
  pull_request_target: ['auto-merge-content.yml', 'social-approval-notify.yml', 'social-draft-judge.yml'],
  workflow_run: ['bot-failure-triage.yml', 'community-awareness-deliver.yml', 'community-mailer.yml', 'mobile-parity.yml', 'social-approval-poll.yml', 'social-format-planner.yml'],
  issue_comment: ['marjorie-status.yml'],
  issues: ['unowned-sweep.yml'],
};
/** `workflow.yml:job` -> where a fork is refused, for a pull_request_target job that cannot say it in its `if:`. */
export const FORK_GATED_ELSEWHERE = {
  'auto-merge-content.yml:enable':
    'must also run for a declined PR (it disarms auto-merge), so the test is in its script: HEAD_REPO must equal REPO (repo_ok) before any allowlist is read or anything is armed.',
  'social-draft-judge.yml:judge': 'needs resolve.ok, and scripts/social/judge-target.mjs resolveTarget answers cross-repo for a fork.',
  'social-draft-judge.yml:rescue': 'needs the judge job, which never runs for a fork (see judge).',
};
export const SAME_REPO_TEST = 'github.event.pull_request.head.repo.full_name == github.repository';

/** `${{ }}` contexts whose text an outsider writes. */
const UNTRUSTED_EXPR = [
  /github\.event\.(pull_request|issue|discussion)\.(title|body)\b/,
  /github\.event\.pull_request\.head\.(ref|label)\b/,
  /github\.event\.pull_request\.head\.repo\.(default_branch|description|homepage)\b/,
  /github\.event\.(comment|review|review_comment|discussion_comment)\.body\b/,
  /github\.event\.(head_commit|commits)\b[^}]*\b(message|name|email)\b/,
  /github\.event\.workflow_run\.(head_branch|display_title|head_commit)\b/,
  /github\.event\.pages\b/,
  /github\.head_ref\b/,
];
const HEAD_REF_RE = /github\.event\.pull_request\.head\.|github\.head_ref|github\.event\.workflow_run\.head_|refs\/pull\//;
const HEAD_FETCH_RE = /\bgh\s+pr\s+checkout\b|refs\/pull\/[^\s"']*\/(head|merge)/;
const SHA_RE = /^[0-9a-f]{40}$/;

const expressions = (text) => [...String(text ?? '').matchAll(/\$\{\{([\s\S]*?)\}\}/g)].map((m) => m[1].trim());
const triggersOf = (doc) => {
  const on = doc?.on ?? doc?.[true]; // a bare `on:` key parses as boolean true in YAML 1.1 readers
  if (typeof on === 'string') return [on];
  return Array.isArray(on) ? on : Object.keys(on ?? {});
};
const writes = (perms) => perms === 'write-all' || (perms && typeof perms === 'object' && Object.values(perms).includes('write'));

/** False only when the job's `if:` names the events it runs for and pull_request_target is not one of them. */
export function mayRunOnPrTarget(jobIf) {
  const text = String(jobIf ?? '');
  if (text.includes('pull_request_target') || /github\.event_name\s*!=/.test(text)) return true;
  return !/github\.event_name\s*==\s*'[a-z_]+'/.test(text);
}

function usesFindings(uses, where) {
  if (typeof uses !== 'string' || uses.startsWith('./') || uses.startsWith('docker://')) return [];
  const [name, ref = ''] = uses.split('@');
  const [owner, repo] = name.split('/');
  if (TRUSTED_ACTION_OWNERS.includes(owner) || ALLOW_UNPINNED[`${owner}/${repo}`] || SHA_RE.test(ref)) return [];
  return [`pin: ${where} uses ${uses}; pin a third-party action to a full commit SHA (keep the tag as a comment)`];
}

/** Findings for one parsed workflow. `file` is its base name. */
export function workflowFindings(file, doc) {
  const out = [];
  const triggers = triggersOf(doc);
  if (doc?.permissions === undefined) out.push(`permissions: ${file} has no top-level permissions block (the repository default gives the token write access)`);
  if (doc?.permissions === 'write-all') out.push(`permissions: ${file} asks for write-all`);
  for (const [trigger, allowed] of Object.entries(PRIVILEGED_TRIGGERS)) {
    if (triggers.includes(trigger) && !allowed.includes(file)) {
      out.push(`trigger: ${file} uses ${trigger}, which an outsider can fire; read scripts/check-workflow-security.mjs, then add it to PRIVILEGED_TRIGGERS`);
    }
  }
  const privileged = triggers.includes('pull_request_target') || triggers.includes('workflow_run');
  for (const [id, job] of Object.entries(doc?.jobs ?? {})) {
    const where = `${file}:${id}`;
    out.push(...usesFindings(job?.uses, where));
    for (const step of job?.steps ?? []) {
      out.push(...usesFindings(step?.uses, where));
      for (const expr of expressions(step?.run)) {
        if (UNTRUSTED_EXPR.some((re) => re.test(expr))) out.push(`injection: ${where} pastes \${{ ${expr} }} into a run script; pass it through env`);
      }
      if (!privileged) continue;
      if (typeof step?.uses === 'string' && HEAD_REF_RE.test(String(step?.with?.ref ?? ''))) out.push(`head-checkout: ${where} checks out the PR head (${step.with.ref}) in a privileged workflow`);
      if (HEAD_FETCH_RE.test(String(step?.run ?? ''))) out.push(`head-checkout: ${where} fetches or checks out a PR head in a run script of a privileged workflow`);
    }
    if (!triggers.includes('pull_request_target') || !mayRunOnPrTarget(job?.if)) continue;
    const holdsSecret = expressions(JSON.stringify(job)).some((e) => /\bsecrets\./.test(e) && !/^secrets\.GITHUB_TOKEN$/.test(e));
    const canWrite = writes(job?.permissions ?? doc?.permissions);
    if (!holdsSecret && !canWrite) continue;
    if (String(job?.if ?? '').includes(SAME_REPO_TEST) || FORK_GATED_ELSEWHERE[where]) continue;
    out.push(`fork-gate: ${where} runs under pull_request_target with ${holdsSecret ? 'a secret' : 'a write token'} and no same-repo test; add \`${SAME_REPO_TEST}\` to its if:`);
  }
  return out;
}

/** Findings for a composite action: the pin and injection rules for its steps. */
export function actionFindings(name, doc) {
  const out = [];
  for (const step of doc?.runs?.steps ?? []) {
    out.push(...usesFindings(step?.uses, name));
    for (const expr of expressions(step?.run)) {
      if (UNTRUSTED_EXPR.some((re) => re.test(expr))) out.push(`injection: ${name} pastes \${{ ${expr} }} into a run script; pass it through env`);
    }
  }
  return out;
}

/** Every finding in the repository at `root`, plus allowlist entries that name nothing (stale ones hide nothing). */
export function repoFindings(root = ROOT) {
  const out = [];
  const dir = join(root, '.github', 'workflows');
  const files = readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)).sort();
  const docs = new Map(files.map((f) => [f, parse(readFileSync(join(dir, f), 'utf8'))]));
  for (const [file, doc] of docs) out.push(...workflowFindings(file, doc));
  const actions = join(root, '.github', 'actions');
  for (const name of existsSync(actions) ? readdirSync(actions).sort() : []) {
    const file = join(actions, name, 'action.yml');
    if (existsSync(file)) out.push(...actionFindings(`.github/actions/${name}`, parse(readFileSync(file, 'utf8'))));
  }
  for (const [trigger, allowed] of Object.entries(PRIVILEGED_TRIGGERS)) {
    for (const file of allowed) {
      if (!triggersOf(docs.get(file)).includes(trigger)) out.push(`stale: PRIVILEGED_TRIGGERS.${trigger} lists ${file}, which does not use it`);
    }
  }
  for (const key of Object.keys(FORK_GATED_ELSEWHERE)) {
    const [file, id] = key.split(':');
    if (!docs.get(file)?.jobs?.[id]) out.push(`stale: FORK_GATED_ELSEWHERE lists ${key}, which does not exist`);
  }
  return out;
}

function main() {
  const findings = repoFindings();
  if (findings.length === 0) {
    console.log('check-workflow-security: workflows and composite actions are clean.');
    return 0;
  }
  console.error(`check-workflow-security: ${findings.length} finding(s)`);
  for (const f of findings) console.error(`  - ${f}`);
  return 1;
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'check-workflow-security' });
