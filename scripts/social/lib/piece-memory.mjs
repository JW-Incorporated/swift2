// What was made, shown or turned down before, read from what exists anyway, so that no planner keeps a list
// of its own on main (docs/social/reel-planner.md, "Never the same twice"):
//   1. the items in social/{queue,posted,failed};
//   2. the draft PRs, open, merged or closed: the branch names the piece, and its head still holds the item;
//   3. the artifacts of the last runs, for a piece that has no PR yet.
// A closed draft is remembered too: a piece the owner turned down does not come back.
// Whatever cannot be read throws. A planner that guesses would repeat itself.
// Shared by the reel planner and the planner of stories and carousels. Node's own modules only, so a
// workflow can ask before it installs anything.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { DRAFT_LABEL } from './draft-prs.mjs';

export const DRAFT_PREFIX = 'tree/draft/';
/** Over a year of drafts. A full page means some are missing, and then nothing may be planned. */
const MAX_PRS = 1000;
const DAY_MS = 86_400_000;

export const runGh = (args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });

/** `{ queue, posted, failed }`, each a list of `{ file, data }`. An unreadable file throws. */
export function readItems(root) {
  return Object.fromEntries(['queue', 'posted', 'failed'].map((name) => {
    const dir = path.join(root, 'social', name);
    const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')) : [];
    return [name, files.map((f) => ({ file: path.join(dir, f), data: JSON.parse(readFileSync(path.join(dir, f), 'utf8')) }))];
  }));
}

/** Every draft PR there was: `{ number, ref, state, date }`, `state` OPEN, MERGED or CLOSED. */
export function draftBranches(gh = runGh) {
  const prs = JSON.parse(gh(['pr', 'list', '--state', 'all', '--label', DRAFT_LABEL, '--limit', String(MAX_PRS), '--json', 'number,headRefName,state,createdAt']));
  if (!Array.isArray(prs)) throw new Error('GitHub gave no list of draft PRs');
  if (prs.length >= MAX_PRS) throw new Error('too many draft PRs to read them all');
  return prs.map(({ number, headRefName, state, createdAt }) => ({ number, ref: headRefName, state, date: createdAt.slice(0, 10) }));
}

/** The queue item `id` as a draft PR holds it, also when the PR is closed and its branch is gone. Null when it was taken out of the PR. */
export function draftItem({ number, id, repo, gh = runGh }) {
  try {
    const { content } = JSON.parse(gh(['api', `repos/${repo}/contents/social/queue/${id}.json?ref=refs/pull/${number}/head`]));
    return JSON.parse(Buffer.from(content, 'base64').toString('utf8'));
  } catch (err) {
    if (/HTTP 404/.test(`${err.stderr ?? ''} ${err.message}`)) return null;
    throw err;
  }
}

/**
 * The artifacts a workflow's runs of the last days left, newest run first: `{ name, date }`, whatever the run's
 * end, because a run can fail after it handed its piece over. `prefix` is the start of the names that count.
 */
export function madeByRuns({ workflow, prefix, repo, days = 14, now = Date.now(), gh = runGh }) {
  const since = new Date(now - days * DAY_MS).toISOString().slice(0, 10);
  const { total_count: count, workflow_runs: runs } = JSON.parse(gh(['api', `repos/${repo}/actions/workflows/${workflow}/runs?per_page=100&created=${encodeURIComponent(`>=${since}`)}`]));
  if (!Array.isArray(runs) || count > runs.length) throw new Error(`GitHub gave no full list of the runs of ${workflow}`);
  return runs.filter(({ status }) => status === 'completed').flatMap(({ id, created_at: at }) => {
    const { artifacts } = JSON.parse(gh(['api', `repos/${repo}/actions/runs/${id}/artifacts?per_page=100`]));
    return artifacts.filter(({ name }) => name.startsWith(prefix)).map(({ name }) => ({ name, date: at.slice(0, 10) }));
  });
}
