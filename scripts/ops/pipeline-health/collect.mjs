// Thin I/O, one function per input. Each returns exactly the shape its
// assertion reads; collectAll() turns a throw into null so one dead source
// makes only its own checks `unknown` and never stops the others.
/* global AbortSignal */ // Node 17.3+ built-in, same convention as feed-quality-check.mjs
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { entriesWithVerify } from '../../human-actions/auto-close.mjs';
import { SLUG_TO_ERA_ID } from '../../lib/longlive-sync-shared.mjs';
import { filesOfEra } from '../../lib/story-files.mjs';
import { HUMAN_ACTIONS_PATH } from '../../marjorie/human-actions.mjs';
import { isStoryItem } from '../../social/lib/story-item.mjs';
import { CURRENT_ERA_ID, SITE_ORIGIN } from '../../watchdog/feed-quality-check.mjs';
import * as T from './thresholds.mjs';

const LEDGER_BRANCH = 'social-ledger';
const LEDGER_REF = `refs/remotes/origin/${LEDGER_BRANCH}`;
const FETCH_TIMEOUT_MS = 30_000;

function git(root, args, input) {
  const r = spawnSync('git', args, { cwd: root, input, maxBuffer: 256 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`git ${args[0]} exited ${r.status}`);
  return r.stdout;
}

/** Parses `git cat-file --batch` output into a Map<sha, Buffer>. */
export function parseCatFile(buf) {
  const out = new Map();
  let pos = 0;
  while (pos < buf.length) {
    const nl = buf.indexOf(0x0a, pos);
    if (nl < 0) break;
    const [sha, type, size] = buf.toString('utf8', pos, nl).split(' ');
    if (type !== 'blob') { pos = nl + 1; continue; }
    const start = nl + 1;
    out.set(sha, buf.subarray(start, start + Number(size)));
    pos = start + Number(size) + 1;
  }
  return out;
}

/** One file's parse, never throwing: an unreadable record is flagged (and later counted), not fatal. */
export function parseRecord(file, text) {
  try {
    const json = JSON.parse(text);
    return json && typeof json === 'object' ? { file, json } : { file, bad: true };
  } catch {
    return { file, bad: true };
  }
}

function readLedger(root) {
  const shallow = git(root, ['rev-parse', '--is-shallow-repository']).toString().trim() === 'true';
  git(root, ['fetch', '--quiet', ...(shallow ? ['--depth=1'] : []), 'origin', `+refs/heads/${LEDGER_BRANCH}:${LEDGER_REF}`]);
  const files = git(root, ['ls-tree', '-r', LEDGER_REF, '--', 'social/posted', 'social/failed']).toString()
    .split('\n').map((l) => /^\d+ blob ([0-9a-f]+)\t(.+\.json)$/.exec(l)).filter(Boolean).map((m) => ({ sha: m[1], file: m[2] }));
  if (!files.length) return [];
  const blobs = parseCatFile(git(root, ['cat-file', '--batch'], `${[...new Set(files.map((f) => f.sha))].join('\n')}\n`));
  return files.map(({ sha, file }) => parseRecord(file, blobs.get(sha)?.toString('utf8')));
}

function readDirJson(root, dir) {
  const full = path.join(root, dir);
  let names;
  try {
    names = readdirSync(full);
  } catch (e) {
    if (e?.code === 'ENOENT') return [];
    throw e;
  }
  return names.filter((f) => f.endsWith('.json')).map((f) => parseRecord(`${dir}/${f}`, readFileSync(path.join(full, f), 'utf8')));
}

/** Union of the ledger branch and main, keyed by file path. Reads only; nothing is checked out. */
export function unionSocial(ledgerFiles, mainFiles) {
  const byFile = new Map();
  for (const r of [...ledgerFiles, ...mainFiles]) if (!r.bad || !byFile.has(r.file)) byFile.set(r.file, r);
  const posted = [];
  const failed = [];
  let skipped = 0;
  for (const [file, r] of byFile) {
    if (r.bad) { skipped += 1; continue; }
    const j = r.json;
    if (file.startsWith('social/posted/')) { if (!isStoryItem(j)) posted.push({ platform: j.platform, postedAt: j.postedAt }); } // a 24-hour story is not the daily post
    else if (file.startsWith('social/failed/')) failed.push({ platform: j.platform, ts: j.lastAttemptAt ?? j.scheduledAt });
  }
  return { posted, failed, skipped };
}

const jsonOf = async (gh, args) => JSON.parse((await gh(args)).stdout || '[]');
const runsOf = (out) => {
  if (!Array.isArray(out?.workflow_runs)) throw new Error('runs response has no workflow_runs');
  return out.workflow_runs;
};
const fileOf = (p) => String(p ?? '').split('@')[0].split('/').pop();

/**
 * Startup failures in the last W1_WINDOW_H hours (any event, any branch), grouped per workflow and
 * per event, with each failing event's own newest run that did start. One call per page, plus one per
 * failing event of each affected workflow. Paging stops at W1_MAX_PAGES (`capped`); start lookups stop
 * at W1_MAX_LOOKUPS workflows (`lookupsCapped`). A lookup that fails or is skipped sets `startUnknown`
 * for that workflow only.
 */
async function newestStart(gh, repo, id, event) {
  const recent = runsOf(await jsonOf(gh, ['api', `repos/${repo}/actions/workflows/${id}/runs?event=${encodeURIComponent(event)}&per_page=${T.W1_RECENT_RUNS}`]));
  return recent.find((r) => r?.conclusion !== 'startup_failure')?.created_at ?? null;
}

const widen = (span, at) => {
  if (Date.parse(at) < Date.parse(span.firstAt)) span.firstAt = at;
  if (Date.parse(at) > Date.parse(span.lastAt)) span.lastAt = at;
};

export async function startupFailures(gh, repo, now) {
  const since = new Date(now - T.W1_WINDOW_H * 3_600_000).toISOString().replace(/\.\d+Z$/, 'Z');
  const runs = [];
  let capped = false;
  for (let page = 1; page <= T.W1_MAX_PAGES; page += 1) {
    const rows = runsOf(await jsonOf(gh, ['api', `repos/${repo}/actions/runs?status=startup_failure&created=%3E%3D${since}&per_page=${T.W1_PAGE_SIZE}&page=${page}`]));
    runs.push(...rows.filter((r) => r?.conclusion === 'startup_failure'));
    if (rows.length < T.W1_PAGE_SIZE) break;
    if (page === T.W1_MAX_PAGES) capped = true;
  }
  const byId = new Map();
  for (const r of runs) {
    const w = byId.get(r.workflow_id) ?? { id: r.workflow_id, file: fileOf(r.path), failures: 0, events: new Map(), firstAt: r.created_at, lastAt: r.created_at };
    const event = String(r.event);
    const e = w.events.get(event) ?? { event, failures: 0, firstAt: r.created_at, lastAt: r.created_at, lastStartedAt: null };
    w.failures += 1;
    e.failures += 1;
    widen(w, r.created_at);
    widen(e, r.created_at);
    w.events.set(event, e);
    byId.set(r.workflow_id, w);
  }
  const workflows = [];
  const ordered = [...byId.values()].sort((a, b) => b.failures - a.failures);
  for (const [i, w] of ordered.entries()) {
    const events = [...w.events.values()].sort((a, b) => a.event.localeCompare(b.event));
    let startUnknown = i >= T.W1_MAX_LOOKUPS;
    if (!startUnknown) {
      try {
        for (const e of events) e.lastStartedAt = await newestStart(gh, repo, w.id, e.event);
      } catch {
        startUnknown = true;
        for (const e of events) e.lastStartedAt = null;
      }
    }
    workflows.push({ id: w.id, file: w.file, failures: w.failures, firstAt: w.firstAt, lastAt: w.lastAt, events, startUnknown });
  }
  return { capped, lookupsCapped: ordered.length > T.W1_MAX_LOOKUPS, total: runs.length, workflows };
}

/** The news worker's rolling cycle-stats file from the news-digest branch. A 404, missing content or bad JSON throws. */
export async function newsCycleStats(gh, repo) {
  const out = JSON.parse((await gh(['api', `repos/${repo}/contents/${T.N4_STATS_PATH}?ref=${T.N4_STATS_BRANCH}`])).stdout || '{}');
  if (typeof out?.content !== 'string' || !out.content) throw new Error('stats file has no content');
  const doc = JSON.parse(Buffer.from(out.content, 'base64').toString('utf8'));
  if (!Array.isArray(doc?.cycles)) throw new Error('stats file has no cycles');
  return { cycles: doc.cycles };
}

export function makeCollectors({ fetchImpl = fetch, gh, env = process.env, root, repo }) {
  return {
    feed: async () => {
      const res = await fetchImpl(`${SITE_ORIGIN}/vault/live/${CURRENT_ERA_ID}`, { headers: { 'Cache-Control': 'no-cache' }, signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (!res.ok) throw new Error(`feed HTTP ${res.status}`);
      const body = await res.json();
      return { items: Array.isArray(body?.items) ? body.items : null };
    },
    era: async () => {
      const slug = Object.entries(SLUG_TO_ERA_ID).find(([, id]) => id === CURRENT_ERA_ID)?.[0] ?? CURRENT_ERA_ID;
      const load = async (dir) => (await import(pathToFileURL(path.join(root, 'supabase/seed', dir, `${slug}.mjs`)).href)).default;
      const seen = new Set();
      const videoRecords = ((await load('videos')).videos ?? []).filter((v) => {
        const key = String(v?.slug ?? '').trim();
        if (!key || !String(v?.title ?? '').trim() || !Array.isArray(v.sources) || !v.sources.length || seen.has(key)) return false;
        seen.add(key);
        return true;
      }).map((v) => ({ slug: v.slug }));
      // The era's stories lie in its era file and in story files beside it (scripts/lib/story-files.mjs).
      const contentDir = path.join(root, 'supabase/seed/content');
      const stories = [];
      for (const file of filesOfEra(contentDir, slug)) stories.push(...((await import(pathToFileURL(path.join(contentDir, file)).href)).default?.items ?? []));
      const moments = stories.map((it) => {
        const v = it?.video ?? it?.moment?.video;
        return { id: it.slug, video: v?.youtubeId && v?.title ? { youtubeId: v.youtubeId, title: v.title } : undefined };
      });
      return { moments, videoRecords };
    },
    social: async () => unionSocial(readLedger(root), [...readDirJson(root, 'social/posted'), ...readDirJson(root, 'social/failed')]),
    queue: async () => {
      const files = readDirJson(root, 'social/queue');
      return {
        skipped: files.filter((f) => f.bad).length,
        items: files.filter((f) => !f.bad).map(({ json }) => ({
          platform: json.platform, scheduledAt: json.scheduledAt, approved: Boolean(json.approval && typeof json.approval === 'object'),
        })),
      };
    },
    switches: async () => Object.fromEntries(T.S4_SWITCHES.map((k) => [k, env[k] ?? ''])),
    vaultPrs: async () => jsonOf(gh, ['pr', 'list', '--repo', repo, '--state', 'merged', '--search', 'head:vault/', '--limit', '20', '--json', 'number,headRefName,mergedAt'])
      .then((rows) => rows.filter((r) => String(r.headRefName).startsWith('vault/'))),
    openPrs: async () => (await jsonOf(gh, ['pr', 'list', '--repo', repo, '--state', 'open', '--limit', '200', '--json', 'number,isDraft,labels,autoMergeRequest']))
      .map((p) => ({ number: p.number, isDraft: p.isDraft, labels: (p.labels ?? []).map((l) => l.name), autoMergeRequest: p.autoMergeRequest })),
    workflowRuns: async () => startupFailures(gh, repo, Date.now()),
    newsCycles: async () => newsCycleStats(gh, repo),
    alerts: async () => jsonOf(gh, ['issue', 'list', '--repo', repo, '--state', 'open', '--label', T.A1_LABEL, '--limit', '100', '--json', 'number,createdAt,title']),
    humanActions: async () => entriesWithVerify(readFileSync(path.join(root, HUMAN_ACTIONS_PATH), 'utf8'))
      .map((e) => ({ number: e.number, text: [e.title, ...e.block].join('\n') })),
  };
}

const scrub = (e) => String(e?.message ?? e).replace(/https?:\/\/\S+/g, '<url>').split('\n')[0].slice(0, 100);

/** Runs every collector; a throw becomes null (and one log line) for that input only. */
export async function collectAll(collectors, log = () => {}) {
  const out = {};
  await Promise.all(Object.entries(collectors).map(async ([name, fn]) => {
    try {
      out[name] = await fn();
    } catch (e) {
      log(`pipeline-health: collector ${name} failed (${scrub(e)})`);
      out[name] = null;
    }
  }));
  return out;
}
