// The Vault Run's recent runs on main, newest first, shared by the duplicate-run
// guard (run-guard.mjs) and the cadence watchdog
// (../watchdog/routine-vault-run-check.mjs).
//
// A run the guard turned into a no-op still concludes `success`, so a run list
// alone cannot tell "the vault was worked today" from "the late cron found it
// already done". The publish job can: it is skipped only when the guard said no
// (or failed, and then the run is red). `noop` carries that.
import { gh as defaultGh } from '../lib/gh.mjs';

export const WORKFLOW = 'routine-vault-run.yml';

/** True for a green run whose publish job never started: the guard skipped the day. */
export function isNoop(run, jobs) {
  if (run.conclusion !== 'success') return false;
  return jobs.some((job) => job.name === 'publish' && job.conclusion === 'skipped');
}

/** @returns {Promise<Array<{id: number, createdAt: string, event: string, conclusion: string, url: string, noop: boolean}>>} */
export async function loadRuns({ repo, limit = 12, gh = defaultGh } = {}) {
  const repoArgs = repo ? ['--repo', repo] : [];
  const { stdout } = await gh([
    'run', 'list', ...repoArgs, '--workflow', WORKFLOW, '--branch', 'main',
    '--json', 'databaseId,conclusion,createdAt,event,url', '--limit', String(limit),
  ]);
  const runs = [];
  for (const raw of JSON.parse(stdout || '[]')) {
    const run = { id: raw.databaseId, createdAt: raw.createdAt, event: raw.event, conclusion: raw.conclusion ?? '', url: raw.url, noop: false };
    if (run.conclusion === 'success') {
      const jobs = await gh(['run', 'view', String(run.id), ...repoArgs, '--json', 'jobs']);
      run.noop = isNoop(run, JSON.parse(jobs.stdout || '{}').jobs ?? []);
    }
    runs.push(run);
  }
  return runs.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}
