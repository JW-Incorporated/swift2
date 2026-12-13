// Marjorie's greenlight on her own build tickets, pure rules (#7505,
// docs/decisions.md 2026-12-12). Each returns a list of problems; empty = yes.
//
// The comment alone proves nothing: it counts only if it was posted while the
// plain `greenlight` job of her own run was running, and every rule about the
// ticket is checked again each time the comment is read.
import { createHash } from 'node:crypto';
import { isOpenBuildTicket } from './build-approval.mjs';
import { checkBuildTicket, isAustinAllowedPath, OWNER_ONLY_NONE } from './build-ticket.mjs';
import { sectionBody } from './build-ticket-structure.mjs';

export const JOB = 'greenlight';
const RUNS = ['routine-marjorie-weekly-review.yml', 'routine-marjorie-brief.yml'].map((f) => `.github/workflows/${f}`);
const OWNERS = ['sffan15-sys', 'wjduvall-cmd'];
const STOP_LABELS = ['hold', 'founder-decision', 'deferred'];
// docs/agents/austin.md, Scope item 5.
const MAX_FILES = 5;
const MAX_LINES = 150;
const LEAD = 'Marjorie greenlit this ticket for the build desk (#7505). Any comment from the owner stops it.';
const COMMENT = new RegExp(`^${LEAD.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\n<!-- marjorie-approved: run=(\\d+) sha=([0-9a-f]{64}) -->$`);

export const labelsOf = (item) => (item.labels ?? []).map((l) => l.name ?? l);
const byActionsBot = (c) => c.user?.type === 'Bot' && c.user.login === 'github-actions[bot]';
const ms = (value) => Date.parse(value ?? '');
const sha = (issue) => createHash('sha256').update(JSON.stringify([issue.title, issue.body])).digest('hex');

export const renderGreenlight = (runId, issue) => `${LEAD}\n<!-- marjorie-approved: run=${runId} sha=${sha(issue)} -->`;

/** The latest comment the Actions bot made that claims to be a greenlight. */
export const findGreenlight = (comments) => comments.filter((c) => byActionsBot(c) && c.body?.includes('marjorie-approved:')).at(-1);
const parse = (comment) => COMMENT.exec(String(comment?.body ?? '').replaceAll('\r\n', '\n').trimEnd()) ?? [];
export const runIdOf = (comment) => parse(comment)[1];

/** `none`, `approved` (their last word is "Plan approved") or `commented`. */
export function ownerSays(comments) {
  const last = comments.filter((c) => OWNERS.includes(c.user?.login)).sort((a, b) => ms(a.created_at ?? a.submitted_at) - ms(b.created_at ?? b.submitted_at)).at(-1);
  if (!last) return 'none';
  return /^\s*plan approved\b/i.test(last.body ?? '') ? 'approved' : 'commented';
}

export function ticketProblems(issue, run) {
  const problems = [];
  const body = issue.body ?? '';
  if (!isOpenBuildTicket(issue)) problems.push('not an open marjorie-filed build ticket');
  if (issue.user?.type !== 'Bot' || issue.user.login !== 'claude[bot]') problems.push('not filed by the routine account');
  if (!RUNS.includes(run.path) || run.head_branch !== 'main' || !['schedule', 'workflow_dispatch'].includes(run.event)) problems.push('the run is not her weekly review or brief on main');
  if (!(ms(issue.created_at) >= ms(run.created_at))) problems.push('not filed by that run');
  const held = labelsOf(issue).filter((l) => STOP_LABELS.includes(l));
  if (held.length) problems.push(`labelled ${held.join(', ')}`);
  const checked = checkBuildTicket(body); // also refuses `large`
  if (!checked.ok) problems.push(`not a build-ticket helper ticket (${checked.errors[0]})`);
  if (/<!-- marjorie-build: size=\w+ source=issue -->/.test(body)) problems.push('it came from a site submission, not from her own review');
  const ownerOnly = body.match(/^Owner-only parts: .*$/gm) ?? [];
  if (ownerOnly.length !== 1 || ownerOnly[0].trim() !== OWNER_ONLY_NONE) problems.push('not marked free of spending, new accounts and data deletion');
  const paths = [...sectionBody(body, '**Where**', ['**Size**']).matchAll(/^- `([^`]+)`\s*$/gm)].map((m) => m[1]);
  const lines = Number(/estimated-lines=(\d+)/.exec(sectionBody(body, '**Size**', ['**Acceptance criteria**']))?.[1] ?? 0);
  return [...problems, ...fenceProblems(paths, lines)];
}

// #7505 approved apps/web and packages only; the desk's own bounds also allow docs.
const isInside = (p) => isAustinAllowedPath(p) && /^(?:apps\/web|packages)\//.test(p);

function fenceProblems(paths, lines) {
  const problems = [];
  const outside = paths.filter((p) => !isInside(p));
  if (outside.length) problems.push(`outside the build desk's scope: ${outside.slice(0, 5).join(', ')}`);
  if (paths.length > MAX_FILES || lines > MAX_LINES) problems.push(`${paths.length} files and ${lines} lines is over the desk's ${MAX_FILES}-file, ${MAX_LINES}-line limit`);
  return problems;
}

/** Is this ticket's greenlight real, and does it still stand? */
export function greenlightProblems({ issue, comments, run, jobs }) {
  const comment = findGreenlight(comments);
  const [, runId, approved] = parse(comment);
  if (!runId || comment.created_at !== comment.updated_at) return ['no greenlight from her workflow'];
  const at = ms(comment.created_at);
  const problems = ticketProblems(issue, run);
  if (String(run.id) !== runId || !jobs.some((j) => j.name === JOB && ms(j.started_at) <= at && at <= ms(j.completed_at))) problems.push('the comment was not posted by her greenlight job');
  if (sha(issue) !== approved) problems.push('the ticket was edited after the greenlight');
  if (ownerSays(comments) !== 'none') problems.push('the owner has commented, so follow the owner');
  return problems;
}

/** `files` as REST `pulls/<n>/files` returns them. */
export function diffProblems(files) {
  if (!files.length) return ['no changed files could be read'];
  const problems = fenceProblems([...new Set(files.map((f) => f.filename))], files.reduce((n, f) => n + f.additions + f.deletions, 0));
  const movedFrom = files.map((f) => f.previous_filename).filter((p) => p && !isInside(p));
  if (movedFrom.length) problems.push(`moves files from outside the build desk's scope: ${movedFrom.slice(0, 5).join(', ')}`);
  const isTest = (p) => /\.(?:test|spec)\.\w+$/.test(p ?? '');
  if (files.some((f) => (f.status === 'removed' && isTest(f.filename)) || (isTest(f.previous_filename) && !isTest(f.filename)))) problems.push('deletes a test');
  return problems;
}

/** The tickets a PR says it builds. */
export function linkedIssues(pr) {
  const found = [...(pr.body ?? '').matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+(?:JW-Incorporated\/swift2)?#(\d+)\b/gi)].map((m) => m[1]);
  return [...new Set([/^austin\/issue-(\d+)/.exec(pr.head?.ref ?? '')?.[1], ...found].filter(Boolean).map(Number))];
}

export const isAustinPr = (pr) => /^austin\//.test(pr.head?.ref ?? '') || labelsOf(pr).includes('austin-built') || /^\s*Tier-2: Austin\b/m.test(pr.body ?? '');
