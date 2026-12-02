// One alert for the pipeline-health verdict (docs/ops/status-page.md). Hourly, from watchdog.yml.
//
//   node scripts/ops/pipeline-health-alert.mjs
//
// Reads the verdict cached in the status issue body and keeps ONE `watchdog-alert` issue titled
// "Pipeline health is red" in step with it, through scripts/watchdog/upsert-alert.sh:
//   open      the verdict was red on two computations in a row, or the cache is stale (a dead compute step)
//   re-raise  already open and the SET of red check ids changed (a comment, never hourly noise)
//   close     the verdict is no longer red
// The set of ids last announced is the "Red check ids:" line on the alert issue itself. The body carries
// counts, ages, issue/PR numbers, platform and workflow names only: the repo is public.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { ghApi } from '../lib/gh.mjs';
import { DEFAULT_REPO } from '../marjorie/status-page.mjs';
import { listIssuesByLabels } from '../marjorie/lib/issues-rest.mjs';
import { findStatusIssue } from '../marjorie/lib/status-issue.mjs';
import { h1 } from './pipeline-health/assertions.mjs';
import { readHealth, redLine, redRows } from './pipeline-health/verdict.mjs';
import { A1_LABEL, HEALTH_ALERT_RED_STREAK, HEALTH_ALERT_TITLE } from './pipeline-health/thresholds.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const IDS_LINE = /^Red check ids: ([A-Z0-9, ]*)$/gm;
const stamp = (now) => `${new Date(now).toISOString().slice(0, 16).replace('T', ' ')} UTC`;

export const redIds = (cache, now) => redRows(cache, now).map((r) => r.id).filter((id) => /^[A-Z0-9]+$/.test(id)).sort();

/** The ids last announced on the alert issue (its body, then comments in order), or null when no such line exists. */
export function announcedIds(texts) {
  let last = null;
  for (const t of texts ?? []) for (const m of String(t ?? '').replace(/\r/g, '').matchAll(IDS_LINE)) last = m[1].split(',').map((s) => s.trim()).filter(Boolean);
  return last;
}

export function renderBody({ cache, now, statusNumber, ids, changed }) {
  return [
    changed ? `The set of red checks changed as of ${stamp(now)}.` : `Pipeline health is red as of ${stamp(now)}.`,
    '', ...redRows(cache, now).map(redLine), '',
    `Status page: #${statusNumber}`,
    `Red check ids: ${ids.join(', ')}`,
  ].join('\n');
}

/**
 * Pure. `existing` is null or { number, texts: [issue body, ...comment bodies] }.
 * Returns { action: 'none' | 'open' | 'reraise' | 'close', ids, body }.
 */
export function decideAlert({ cache, now, existing, statusNumber }) {
  const stale = h1(cache, now).level === 'red';
  const red = stale || cache?.level === 'red';
  if (!red) {
    return existing
      ? { action: 'close', ids: [], body: `cleared: all checks are green or yellow as of ${stamp(now)}` }
      : { action: 'none', ids: [], body: '' };
  }
  const streak = Number.isInteger(cache?.overallRedStreak) ? cache.overallRedStreak : 0;
  if (!stale && streak < HEALTH_ALERT_RED_STREAK) return { action: 'none', ids: [], body: '' };
  const ids = redIds(cache, now);
  if (!existing) return { action: 'open', ids, body: renderBody({ cache, now, statusNumber, ids, changed: false }) };
  const before = announcedIds(existing.texts);
  if (before && before.join(',') === ids.join(',')) return { action: 'none', ids, body: '' };
  return { action: 'reraise', ids, body: renderBody({ cache, now, statusNumber, ids, changed: true }) };
}

async function findExisting(api, repo) {
  const rows = await listIssuesByLabels(api, { repo, labels: [A1_LABEL], state: 'open', limit: 100 });
  const hit = rows.find((r) => r.title === HEALTH_ALERT_TITLE);
  if (!hit) return null;
  const comments = (await api(`/repos/${repo}/issues/${hit.number}/comments?per_page=100`)) || [];
  return { number: hit.number, texts: [hit.body, ...comments.map((c) => c.body)] };
}

function runUpsert(action, title, file, { env, root }) {
  const r = spawnSync('bash', [path.join(root, 'scripts', 'watchdog', 'upsert-alert.sh'), action, title, file], { cwd: root, env, stdio: 'inherit' });
  return r.status ?? 1;
}

export async function main({ env = process.env, api = ghApi, upsert = runUpsert, now = Date.now(), log = console.log, root = ROOT } = {}) {
  if (!env.GH_TOKEN) {
    log('pipeline-health-alert: no GH_TOKEN; nothing done');
    return 0;
  }
  const repo = env.GITHUB_REPOSITORY || env.REPO || DEFAULT_REPO;
  let issue;
  let existing;
  try {
    issue = await findStatusIssue(api, repo);
    existing = await findExisting(api, repo);
  } catch {
    log('pipeline-health-alert: could not read the status issue or the open alerts; nothing done this run');
    return 0;
  }
  if (!issue) {
    log('pipeline-health-alert: no status-page issue; nothing done');
    return 0;
  }
  const d = decideAlert({ cache: readHealth(issue.body), now, existing, statusNumber: issue.number });
  if (d.action === 'none') {
    log('pipeline-health-alert: no change');
    return 0;
  }
  const dir = mkdtempSync(path.join(tmpdir(), 'health-alert-'));
  try {
    const file = path.join(dir, 'body.md');
    writeFileSync(file, `${d.body}\n`);
    const status = upsert(d.action === 'close' ? 'close' : 'open', HEALTH_ALERT_TITLE, file, { env, root });
    log(`pipeline-health-alert: ${d.action} ${status === 0 ? 'done' : `failed (exit ${status})`}`);
    return status === 0 ? 0 : 1;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runMain(() => main(), { name: 'pipeline-health-alert' });
}
