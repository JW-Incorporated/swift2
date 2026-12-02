// Daily pipeline-health verdict for the status page (docs/ops/status-page.md).
//
//   node scripts/ops/pipeline-health.mjs [--dry-run]   compute and print; writes nothing (default)
//   node scripts/ops/pipeline-health.mjs --apply       workflow only: cache the verdict in the status issue body
//   ... --force                                        recompute even when a green cache is under 6h old
//
// Reads the public feed, git (the social-ledger branch is fetched, never checked out)
// and `gh`. No database, no secret. The only write is the status issue's hidden marker.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { gh as ghRun, ghApi } from '../lib/gh.mjs';
import { DEFAULT_REPO } from '../marjorie/status-page.mjs';
import { findStatusIssue, updateBody } from '../marjorie/lib/status-issue.mjs';
import { runAssertions } from './pipeline-health/assertions.mjs';
import { collectAll, makeCollectors } from './pipeline-health/collect.mjs';
import { readHealth, renderHealthLines, replaceHealth, rollup } from './pipeline-health/verdict.mjs';
import { RECOMPUTE_GREEN_H } from './pipeline-health/thresholds.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export async function main(argv = process.argv.slice(2), {
  env = process.env, api = ghApi, gh = ghRun, now = Date.now(), log = console.log, root = ROOT, collectors,
} = {}) {
  const apply = argv.includes('--apply');
  const force = argv.includes('--force');
  const repo = env.GITHUB_REPOSITORY || DEFAULT_REPO;
  let issue = null;
  try {
    issue = await findStatusIssue(api, repo);
  } catch {
    log('pipeline-health: could not read the status issue; computing without a previous verdict');
  }
  const prev = readHealth(issue?.body);
  if (apply && !issue) {
    log('pipeline-health: no status-page issue to cache into');
    return 0;
  }
  if (apply && !force && prev?.level === 'green' && now - Date.parse(prev.asOf) < RECOMPUTE_GREEN_H * 3_600_000) {
    log(`pipeline-health: green verdict from ${prev.asOf} is fresh; not recomputing`);
    return 0;
  }
  const inputs = await collectAll(collectors ?? makeCollectors({ gh, env, root, repo }), log);
  const cache = rollup(runAssertions(inputs, now), prev, now);
  if (!apply) {
    log(renderHealthLines(cache, now).join('\n'));
    return 0;
  }
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const current = (await findStatusIssue(api, repo)) || issue;
    await updateBody({ gh, repo, number: current.number, body: replaceHealth(current.body, cache) });
    if (readHealth((await findStatusIssue(api, repo))?.body)?.asOf === cache.asOf) {
      log(`pipeline-health: cached ${cache.level} verdict (${cache.results.filter((r) => r.level !== 'green' && r.level !== 'info').length} not green) on #${current.number}`);
      return 0;
    }
  }
  log('pipeline-health: the cache did not stick (a concurrent render overwrote it); the next run retries');
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runMain(() => main(), { name: 'pipeline-health' });
}
