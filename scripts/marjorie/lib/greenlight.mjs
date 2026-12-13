// Marjorie's greenlight, pure rules (owner decision #7505, docs/decisions.md
// 2026-12-12). She may approve her own build tickets inside fixed limits. Every
// rule here is checked from facts the GitHub API returns, and anything missing
// or unexpected means "not greenlit".
//
// What makes a greenlight real is NOT the comment. A comment is a pointer to a
// workflow run; the proof is the record that run's plain job uploaded as an
// artifact, which holds a hash of the ticket as it was approved. Text on the
// public repo can copy the comment, but cannot put an artifact into her run.
import { createHash } from 'node:crypto';
import { checkBuildTicket, isAustinAllowedPath } from './build-ticket.mjs';
import { isOpenBuildTicket, parseApprovalComment } from './build-approval.mjs';
import { sectionBody } from './build-ticket-structure.mjs';

export const GREENLIGHT_RUNS = Object.freeze([
  '.github/workflows/routine-marjorie-weekly-review.yml',
  '.github/workflows/routine-marjorie-brief.yml',
]);
export const ARTIFACT = 'marjorie-greenlight-record';
export const MAX_PER_RUN = 6;
export const HOLD_LABELS = Object.freeze(['hold', 'deferred', 'founder-decision', 'needs-human-review', 'security', 'wontfix', 'spam']);
export const WRITE_ROLES = new Set(['admin', 'maintain', 'write']);
export const CONFIRMATIONS = Object.freeze(['no_spending', 'no_new_account', 'no_data_deletion', 'no_secrets', 'revertible']);
export const MAX_FILES = 5;
export const MAX_LINES = 150;

// Deliberately broad: a false hit only means the owner approves that ticket.
const EXCLUDED = [
  ['spending', /\b(?:spend(?:s|ing)?|purchas\w*|billing|invoices?|credit card|paid (?:plan|tier|api|service|account|ads?)|subscribe to|upgrade (?:the |our )?plan)\b|[$€£]\s?\d/i],
  ['new account', /\b(?:sign(?:ing)? up (?:for|with|to)|(?:new|create|creates|creating|open|register|registering) (?:an? |the )?(?:\w+ ){0,2}(?:account|developer app)s?)\b/i],
  ['data deletion', /\b(?:delet\w*|drop(?:s|ping)?|purg\w*|wip(?:e|es|ing)|truncat\w*|eras\w*|remov\w*)\b[^.\n]{0,40}\b(?:data|rows?|records?|tables?|columns?|databases?|users?|accounts?|submissions?|buckets?|backups?)\b/i],
  ['secrets', /\b(?:secrets?|credentials?|passwords?|api[ -]?keys?|(?:access|auth|bearer|refresh) tokens?|private keys?|service[ _-]role|oauth)\b|(?:^|[^\w])\.env\b/i],
  ['database change', /\b(?:migrations?|supabase|database schema|schema change)\b/i],
];

const MARKER = /^<!-- marjorie-approved: run=([1-9]\d{5,19}) -->$/;
const LEAD = 'Marjorie greenlit this ticket for the build desk under #7505. A comment from the owner stops it.';

const labelsOf = (item) => (item?.labels || []).map((l) => (typeof l === 'string' ? l : l?.name)).filter(Boolean);
const at = (value) => {
  const n = Date.parse(value ?? '');
  return Number.isFinite(n) ? n : NaN;
};

export function ticketHash(issue) {
  return createHash('sha256').update(JSON.stringify([String(issue?.title ?? ''), String(issue?.body ?? '')])).digest('hex');
}

export function renderGreenlight(runId) {
  const body = `${LEAD}\n<!-- marjorie-approved: run=${runId} -->`;
  if (!MARKER.test(body.split('\n')[1])) throw new Error('greenlight needs a workflow run id');
  return body;
}

/** The run a real greenlight comment points at, or null. The text is exact, the
 * author is the Actions bot (REST identity), and an edited comment never counts. */
export function parseGreenlight(comment) {
  const user = comment?.user;
  if (user?.type !== 'Bot' || user?.login !== 'github-actions[bot]') return null;
  if (!comment.created_at || comment.created_at !== comment.updated_at) return null;
  const lines = String(comment.body ?? '').replace(/\r\n/g, '\n').trimEnd().split('\n');
  if (lines.length !== 2 || lines[0] !== LEAD) return null;
  return MARKER.exec(lines[1])?.[1] ?? null;
}

export function isFencedPath(value) {
  return /^(?:apps\/web|packages)\//.test(String(value ?? '')) && isAustinAllowedPath(value);
}

/** Limits on the ticket itself. */
export function ticketProblems(issue) {
  const problems = [];
  if (!issue || issue.pull_request) return ['not an issue'];
  if (!isOpenBuildTicket(issue)) problems.push('not an open marjorie-filed + desk:build ticket');
  if (issue.user?.type !== 'Bot' || issue.user?.login !== 'claude[bot]') problems.push('not filed by the routine account');
  const held = labelsOf(issue).filter((l) => HOLD_LABELS.includes(l));
  if (held.length) problems.push(`held by label ${held.join(', ')}`);
  const body = String(issue.body ?? '');
  const checked = checkBuildTicket(body);
  if (!checked.ok) problems.push(`not a valid build ticket (${checked.errors[0]})`);
  const marker = /^<!-- marjorie-build: size=(\w+) source=(\S+) -->\r?$/m.exec(body);
  if (!['small', 'medium'].includes(marker?.[1])) problems.push('not sized small or medium');
  // `review` only: tickets from site submissions or alerts carry other people's text.
  if (marker?.[2] !== 'review') problems.push('not from her own review or brief');
  const paths = [...sectionBody(body, '**Where**', ['**Size**']).matchAll(/^- `([^`]+)`\s*$/gm)].map((m) => m[1]);
  const outside = paths.filter((p) => !isFencedPath(p));
  if (!paths.length || outside.length) problems.push(`outside apps/web and packages: ${outside.join(', ') || 'no files named'}`);
  const text = `${issue.title ?? ''}\n${body}`;
  for (const [name, re] of EXCLUDED) if (re.test(text)) problems.push(`mentions ${name}`);
  return problems;
}

/** The run must be her review or brief on main, and must have filed the ticket. */
export function runProblems(run, issue, { repo, until }) {
  if (!run) return ['run not found'];
  const problems = [];
  if (!GREENLIGHT_RUNS.includes(String(run.path ?? '').split('@')[0])) problems.push('run is not her review or brief');
  if (run.head_branch !== 'main' || run.repository?.full_name !== repo || run.head_repository?.full_name !== repo) problems.push('run is not from main of this repo');
  if (!['schedule', 'workflow_dispatch'].includes(run.event)) problems.push('run has an unexpected trigger');
  const [start, filed, end] = [at(run.created_at), at(issue?.created_at), at(until)];
  if (!(start <= filed && filed <= end)) problems.push('ticket was not filed during that run');
  return problems;
}

/** A comment by anyone with write access stops the greenlight, whatever it says.
 * `roles` maps login to repo role; an unknown role counts as a hold. Comments by
 * strangers neither approve nor stop anything. */
export function vetoProblems(comments, roles) {
  for (const c of comments) {
    if (c?.user?.type === 'Bot') continue;
    const role = roles[c?.user?.login ?? ''];
    if (role === undefined) return ['could not check who commented'];
    if (WRITE_ROLES.has(role)) return ['the owner commented, so it is the owner\'s call'];
  }
  return [];
}

/** Agent output: one strict entry per ticket, every confirmation literally true. */
export function readRequest(raw) {
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { issues: [], problems: ['request is not valid JSON'] };
  }
  if (parsed?.v !== 1 || !Array.isArray(parsed.tickets)) return { issues: [], problems: ['unsupported request'] };
  if (parsed.tickets.length > MAX_PER_RUN) return { issues: [], problems: [`more than ${MAX_PER_RUN} tickets`] };
  const issues = new Set();
  const problems = [];
  for (const t of parsed.tickets) {
    if (!Number.isInteger(t?.issue) || t.issue < 1) problems.push('entry without an issue number');
    else if (!CONFIRMATIONS.every((key) => t[key] === true)) problems.push(`#${t.issue}: a limit is not confirmed`);
    else issues.add(t.issue);
  }
  return { issues: [...issues], problems };
}

export function readRecord(record, { runId, number }) {
  if (record?.v !== 1 || String(record.run) !== String(runId) || !Array.isArray(record.tickets) || !record.granted_at) return null;
  const hits = record.tickets.filter((t) => t?.issue === number && /^[0-9a-f]{64}$/.test(t?.sha256 ?? ''));
  return hits.length === 1 ? { sha256: hits[0].sha256, grantedAt: record.granted_at } : null;
}

/** Full check, run at triage, before a build and after it. */
export function verifyGreenlight({ issue, comments, run, record, roles, repo, ignoreClosed = false }) {
  const runId = comments.map(parseGreenlight).filter(Boolean).at(-1);
  if (!runId) return { ok: false, problems: ['no greenlight'] };
  if (String(run?.id) !== runId) return { ok: false, problems: ['run not found'] };
  const entry = readRecord(record, { runId, number: issue?.number });
  if (!entry) return { ok: false, problems: ['her run has no record for this ticket'] };
  const problems = [];
  if (entry.sha256 !== ticketHash(issue)) problems.push('the ticket was edited after the greenlight');
  problems.push(
    ...ticketProblems(ignoreClosed ? { ...issue, state: 'open' } : issue),
    ...runProblems(run, issue, { repo, until: entry.grantedAt }),
    ...vetoProblems(comments, roles),
  );
  return { ok: problems.length === 0, problems };
}

/** Latest comment by someone with write access says yes, or the Discord relay does
 * and nobody with write access has commented since. */
export function ownerApproved(comments, roles) {
  const last = comments.filter((c) => parseApprovalComment(c) || (c?.user?.type !== 'Bot' && WRITE_ROLES.has(roles[c?.user?.login ?? '']))).at(-1);
  return Boolean(last && (parseApprovalComment(last) || /^\s*plan approved\b/i.test(String(last.body ?? ''))));
}

/** Files as REST `pulls/<n>/files` returns them. */
export function diffProblems(files) {
  const problems = [];
  const names = files.flatMap((f) => [f.filename, f.previous_filename].filter(Boolean));
  const outside = [...new Set(names.filter((p) => !isFencedPath(p)))];
  if (!names.length) problems.push('no changed files could be read');
  if (outside.length) problems.push(`changes files outside apps/web and packages: ${outside.slice(0, 5).join(', ')}`);
  const lines = files.reduce((sum, f) => sum + (f.additions || 0) + (f.deletions || 0), 0);
  if (files.length > MAX_FILES || lines > MAX_LINES) problems.push(`${files.length} files and ${lines} lines is over the ${MAX_FILES}-file, ${MAX_LINES}-line limit`);
  return problems;
}
