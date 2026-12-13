// GitHub reads for the greenlight jobs. Every method throws when GitHub cannot
// answer, and every caller treats that as "not allowed".
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ARTIFACT } from './greenlight.mjs';

const run = (args, env = process.env) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000, maxBuffer: 64 * 1024 * 1024, env });
// Only the merge itself uses the stronger token, so main's workflows still start after it.
const runMerge = (args) => {
  if (!process.env.MERGE_TOKEN) throw new Error('MERGE_TOKEN is not set');
  return run(args, { ...process.env, GH_TOKEN: process.env.MERGE_TOKEN });
};

export function client({ repo, gh = (args) => run(args), mergeGh = runMerge }) {
  const get = (p) => JSON.parse(gh(['api', `repos/${repo}/${p}`]));
  const all = (p) => JSON.parse(gh(['api', '--paginate', '--slurp', `repos/${repo}/${p}`])).flat();
  const roleCache = {};
  const cache = {};
  const once = (key, read) => (key in cache ? cache[key] : (cache[key] = read()));
  return {
    repo,
    gh,
    mergeGh,
    all,
    issue: (n) => get(`issues/${n}`),
    comments: (n) => all(`issues/${n}/comments?per_page=100`),
    events: (n) => all(`issues/${n}/events?per_page=100`),
    pull: (n) => get(`pulls/${n}`),
    files: (n) => all(`pulls/${n}/files?per_page=100`),
    thread: (n) => ({ thread: all(`issues/${n}/comments?per_page=100`), reviews: all(`pulls/${n}/reviews?per_page=100`), inline: all(`pulls/${n}/comments?per_page=100`) }),
    checks: (sha) => get(`commits/${sha}/check-runs?per_page=100`).check_runs,
    /** The run, plus whether its commit is really on the main branch. A tag named
     * `main` gives the same `head_branch`, so the name alone proves nothing. */
    run(id) {
      return once(`run ${id}`, () => {
        const found = get(`actions/runs/${id}`);
        const main = get('git/ref/heads/main').object.sha;
        return { ...found, on_main: ['ahead', 'identical'].includes(get(`compare/${found.head_sha}...${main}?per_page=1`).status) };
      });
    },
    /** Reads files as they are at one commit, by blob, so a symlink is seen as one. */
    head(sha) {
      const tree = once(`tree ${sha}`, () => get(`git/trees/${sha}?recursive=1`));
      if (tree.truncated !== false) throw new Error('the file list is too long to check');
      return (file) => {
        const found = tree.tree.find((t) => t.path === file);
        if (!found) return undefined;
        return { mode: found.mode, source: found.type === 'blob' ? Buffer.from(get(`git/blobs/${found.sha}`).content, 'base64').toString('utf8') : '' };
      };
    },
    /** Login to repo role for every person in `items` (comments, events). */
    roles(items) {
      for (const login of new Set(items.map((c) => c?.user ?? c?.actor).filter((u) => u?.type !== 'Bot').map((u) => u?.login ?? ''))) {
        if (!/^[A-Za-z0-9-]+$/.test(login) || login in roleCache) continue;
        try {
          const found = get(`collaborators/${login}/permission`);
          roleCache[login] = found.role_name || found.permission;
        } catch {
          // left unknown, which holds the ticket
        }
      }
      return roleCache;
    },
    record(runId) {
      return once(`record ${runId}`, () => {
        const dir = mkdtempSync(path.join(tmpdir(), 'greenlight-'));
        gh(['run', 'download', String(runId), '--repo', repo, '--name', ARTIFACT, '--dir', dir]);
        return JSON.parse(readFileSync(path.join(dir, 'record.json'), 'utf8'));
      });
    },
  };
}
