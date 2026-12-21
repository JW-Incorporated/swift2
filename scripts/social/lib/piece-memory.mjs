// What was made, shown or turned down before, read from what exists anyway, so that no planner keeps a list
// of its own on main (docs/social/reel-planner.md, "Never the same twice"):
//   1. the items in social/{queue,posted,failed};
//   2. the draft PRs, open, merged or closed: the branch names the piece, and its head still holds the item;
//   3. the artifacts of the last runs, for a piece that has no PR yet;
//   4. the series reels that wait in social/scheduled/ for their draft (readScheduledItems).
// A closed draft is remembered too: a piece the owner turned down does not come back.
// Whatever cannot be read throws. A planner that guesses would repeat itself.
// Shared by the reel planner and the planner of stories and carousels. Node's own modules only, so a
// workflow can ask before it installs anything.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { DRAFT_LABEL } from './draft-prs.mjs';

export const DRAFT_PREFIX = 'tree/draft/';
/** The most GitHub's search gives at once, newest first. A full page is followed by the one before it. */
const PAGE = 1000;
const DAY_MS = 86_400_000;
/** The most runs read back, page by page. Each one costs a question of its own, and GitHub answers 1,000 an hour. */
const RUNS_PAGE = 100;
export const MOST_RUNS = 500;
/** One page more than they fill, for runs that start meanwhile. */
const MOST_PAGES = MOST_RUNS / RUNS_PAGE + 1;

export const runGh = (args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });

/** `{ queue, posted, failed }`, each a list of `{ file, data }`. An unreadable file throws. */
export function readItems(root) {
  return Object.fromEntries(['queue', 'posted', 'failed'].map((name) => {
    const dir = path.join(root, 'social', name);
    const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')) : [];
    return [name, files.map((f) => ({ file: path.join(dir, f), data: JSON.parse(readFileSync(path.join(dir, f), 'utf8')) }))];
  }));
}

/**
 * The series reels that wait in social/scheduled/ for their draft (series-drafts.mjs), as `{ file, data }`. They hold
 * their day and their week already, so that a planner leaves them free. An unreadable one is left out: it is red there.
 */
export function readScheduledItems(root) {
  const dir = path.join(root, 'social', 'scheduled');
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')) : [];
  return files.flatMap((f) => {
    try {
      const data = JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
      const sound = data?.mediaKind === 'reel' && typeof data.reelId === 'string' && typeof data.scheduledAt === 'string' && !Number.isNaN(Date.parse(data.scheduledAt)) && (data.sources === undefined || Array.isArray(data.sources));
      return sound ? [{ file: path.join(dir, f), data }] : [];
    } catch {
      return [];
    }
  });
}

/** Every draft PR there was: `{ number, ref, state, date }`, `state` OPEN, MERGED or CLOSED. */
export function draftBranches(gh = runGh) {
  const all = new Map();
  for (let until = null; ;) {
    const page = JSON.parse(gh(['pr', 'list', '--state', 'all', '--label', DRAFT_LABEL, '--limit', String(PAGE), '--json', 'number,headRefName,state,createdAt', ...(until ? ['--search', `created:<=${until} sort:created-desc`] : [])]));
    if (!Array.isArray(page)) throw new Error('GitHub gave no list of draft PRs');
    const known = all.size;
    for (const pr of page) all.set(pr.number, pr);
    if (page.length < PAGE) break;
    if (all.size === known) throw new Error('GitHub gave the same draft PRs twice, so older ones are missing');
    until = page.reduce((oldest, { createdAt }) => (createdAt < oldest ? createdAt : oldest), page[0].createdAt);
  }
  return [...all.values()].map(({ number, headRefName, state, createdAt }) => ({ number, ref: headRefName, state, date: createdAt.slice(0, 10) }));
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
 * The artifacts a workflow's runs of the last days left, newest run first: `{ name, date }`.
 * `prefix` is the start of the names that count. Only runs of this repo's main are believed: a workflow on a branch can
 * name its artifacts as it likes. A run that does not say where it ran is not believed either.
 * `running` takes the runs that have not ended as well, for whoever counts instead of remembering.
 * Throws when there are more than MOST_RUNS, or when GitHub does not give all of them: a missing one could mean a repeat.
 */
export function madeByRuns({ workflow, prefix, repo, days = 14, now = Date.now(), running = false, gh = runGh }) {
  const since = new Date(now - days * DAY_MS).toISOString().slice(0, 10);
  const runs = new Map();
  for (let page = 1, count = null; ; page += 1) {
    if (page > MOST_PAGES) throw new Error(`GitHub gave the same runs of ${workflow} again and again, so some are missing`);
    const answer = JSON.parse(gh(['api', `repos/${repo}/actions/workflows/${workflow}/runs?branch=main&per_page=${RUNS_PAGE}&page=${page}&created=${encodeURIComponent(`>=${since}`)}`]));
    if (!Array.isArray(answer.workflow_runs) || !Number.isInteger(answer.total_count)) throw new Error(`GitHub gave no list of the runs of ${workflow}`);
    // The first answer counts. A run that starts meanwhile pushes the others down a page; it has made nothing yet.
    count ??= answer.total_count;
    if (count > MOST_RUNS) throw new Error(`${workflow} ran ${count} times on main in ${days} days, and only ${MOST_RUNS} are read back: look for what starts it so often`);
    for (const run of answer.workflow_runs) runs.set(run.id, run);
    if (runs.size >= count) break;
    if (answer.workflow_runs.length < RUNS_PAGE) throw new Error(`GitHub gave no full list of the runs of ${workflow}`);
  }
  const onMain = (run) => run.head_branch === 'main' && run.head_repository?.full_name?.toLowerCase() === repo.toLowerCase();
  // A run in which every job was skipped holds nothing, so it is not asked.
  return [...runs.values()].filter((run) => (running || run.status === 'completed') && run.conclusion !== 'skipped' && onMain(run)).flatMap(({ id, created_at: at }) => {
    const { artifacts } = JSON.parse(gh(['api', `repos/${repo}/actions/runs/${id}/artifacts?per_page=100`]));
    return artifacts.filter(({ name }) => name.startsWith(prefix)).map(({ name }) => ({ name, date: at.slice(0, 10) }));
  });
}
