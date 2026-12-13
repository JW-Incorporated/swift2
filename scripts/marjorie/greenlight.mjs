// Marjorie's greenlight (#7505): the commands. Rules: lib/greenlight.mjs.
//
//   grant       plain job in her weekly review and brief. Reads the ticket numbers
//               the agent saved in .scratch/out/greenlight.json ({"v":1,"issues":[n]})
//               as data, checks each against GitHub and posts the greenlight.
//   verify <n>  read-only, run by Kevin's triage and Austin. Exit 0 = greenlit.
//   check       plain job after an Austin run. Holds an open PR for a greenlit
//               ticket that left the fence, that the owner objected to, or that
//               cannot be checked. It never merges.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { diffProblems, findGreenlight, greenlightProblems, isAustinPr, labelsOf, linkedIssues, ownerSays, renderGreenlight, runIdOf, ticketProblems } from './lib/greenlight.mjs';

const REQUEST = '.scratch/out/greenlight.json';
const MAX_PER_RUN = 6; // the weekly review's own filing cap
const NOTE = 'Held by the greenlight check (#7505): ';

// File names and errors end up in logs and comments: one line, no mentions.
const plain = (value) => String(value).replace(/[\p{Cc}\p{Cf}\u2028\u2029`]+/gu, ' ').replaceAll('@', '(at)').slice(0, 600);
const defaultGh = (args) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000, maxBuffer: 64 * 1024 * 1024 });

export function client({ repo, gh = defaultGh }) {
  const read = (args) => {
    for (let tries = 3; ; tries -= 1) {
      try {
        return JSON.parse(gh(['api', ...args]));
      } catch (err) {
        if (tries === 1) throw err;
      }
    }
  };
  const get = (p) => read([`repos/${repo}/${p}`]);
  const all = (p) => read(['--paginate', '--slurp', `repos/${repo}/${p}${p.includes('?') ? '&' : '?'}per_page=100`]).flat();
  return {
    gh,
    repo,
    get,
    all,
    comments: (n) => all(`issues/${n}/comments`),
    verify(issue, comments) {
      const runId = runIdOf(findGreenlight(comments));
      if (!runId) return ['no greenlight from her workflow'];
      return greenlightProblems({ issue, comments, run: get(`actions/runs/${runId}`), jobs: all(`actions/runs/${runId}/jobs?filter=all`).flatMap((page) => page.jobs) });
    },
  };
}

function readRequest(file) {
  try {
    const { v, issues } = JSON.parse(readFileSync(file, 'utf8'));
    if (v === 1 && Array.isArray(issues) && issues.length <= MAX_PER_RUN && issues.every((n) => Number.isInteger(n) && n > 0)) return [...new Set(issues)];
  } catch {
    // reported below
  }
  return null;
}

export function grant({ api, runId, paused, file = REQUEST, log = console.log }) {
  if (paused === 'true') return log('greenlight: routines are paused, nothing greenlit.');
  if (!existsSync(file)) return log('greenlight: nothing asked for.');
  const issues = readRequest(file);
  if (!issues) return log('::warning::greenlight: the request file is not valid, nothing greenlit.');
  let failed = 0;
  for (const n of issues) {
    try {
      const issue = api.get(`issues/${n}`);
      const comments = api.comments(n);
      const problems = ticketProblems(issue, api.get(`actions/runs/${runId}`));
      if (ownerSays(comments) !== 'none') problems.push('the owner has commented');
      if (findGreenlight(comments)) problems.push('already greenlit');
      if (!problems.length) api.gh(['issue', 'comment', String(n), '--repo', api.repo, '--body', renderGreenlight(runId, issue)]);
      log(problems.length ? `::warning::greenlight: #${n} waits for the owner: ${plain(problems.join('; '))}` : `greenlight: #${n} greenlit.`);
    } catch (err) {
      failed = 1;
      log(`::error::greenlight: #${n} failed: ${plain(err.message)}`);
    }
  }
  return failed;
}

export function verify({ api, number, log = console.log }) {
  const problems = api.verify(api.get(`issues/${number}`), api.comments(number));
  log(`#${number}: ${problems.length ? `not greenlit: ${plain(problems.join('; '))}` : 'greenlit by Marjorie'}`);
  return problems.length ? 1 : 0;
}

/** Why this PR must wait, or [] when it is fine or is not for a greenlit ticket. */
function prProblems(api, pr) {
  return linkedIssues(pr).flatMap((n) => {
    const comments = api.comments(n);
    if (!findGreenlight(comments)) return [];
    const onPr = [...api.comments(pr.number), ...api.all(`pulls/${pr.number}/reviews`).filter((r) => r.state !== 'APPROVED')];
    const owner = ownerSays([...comments, ...onPr]);
    if (owner === 'approved') return []; // the owner's own go: an ordinary PR again
    const problems = [...api.verify(api.get(`issues/${n}`), comments), ...diffProblems(api.all(`pulls/${pr.number}/files`))];
    if (owner === 'commented' && ownerSays(comments) === 'none') problems.push('the owner has commented on this PR');
    return problems;
  });
}

function hold(api, pr, problems, log) {
  const n = String(pr.number);
  const at = `repos/${api.repo}`;
  let failed = 0;
  const step = (name, act) => {
    try {
      return act();
    } catch (err) {
      failed = 1;
      log(`::error::greenlight: PR #${n}: ${name} failed: ${plain(err.message)}`);
      return undefined;
    }
  };
  const armed = () => Boolean(api.get(`pulls/${n}`).auto_merge);
  let closed = false;
  if (step('reading auto-merge', armed) !== false) {
    step('turning auto-merge off', () => api.gh(['pr', 'merge', n, '--repo', api.repo, '--disable-auto']));
    // `hold` alone does not stop an armed merge; closing does, and can be undone.
    if (step('reading auto-merge', armed)) closed = step('closing', () => api.gh(['api', '-X', 'PATCH', `${at}/pulls/${n}`, '-f', 'state=closed'])) !== undefined;
  }
  if (!labelsOf(pr).includes('hold')) step('labelling', () => api.gh(['api', '-X', 'POST', `${at}/issues/${n}/labels`, '-f', 'labels[]=hold']));
  step('commenting', () => {
    if (api.comments(n).some((c) => c.user?.login === 'github-actions[bot]' && c.body.startsWith(NOTE))) return;
    const end = closed ? 'Auto-merge could not be turned off, so the PR is closed. Reopen it to continue.' : 'It will not merge by itself.';
    api.gh(['pr', 'comment', n, '--repo', api.repo, '--body', `${NOTE}${plain(problems.join('; '))}. ${end} The owner can still merge it.`]);
  });
  return failed;
}

export function check({ api, log = console.log }) {
  let failed = 0;
  for (const pr of api.all('pulls?state=open').filter(isAustinPr)) {
    let problems;
    try {
      problems = prProblems(api, pr);
    } catch (err) {
      problems = [`it could not be checked (${plain(err.message)})`];
    }
    log(`${problems.length ? '::warning::' : ''}greenlight: PR #${pr.number}: ${problems.length ? `held: ${plain(problems.join('; '))}` : 'left alone.'}`);
    if (problems.length) failed = hold(api, pr, problems, log) || failed;
  }
  return failed;
}

export function main([command, number] = process.argv.slice(2), env = process.env) {
  const api = client({ repo: env.GITHUB_REPOSITORY || 'JW-Incorporated/swift2' });
  if (command === 'grant' && env.GITHUB_RUN_ID) return grant({ api, runId: env.GITHUB_RUN_ID, paused: env.ROUTINES_PAUSED });
  if (command === 'verify' && /^\d+$/.test(number ?? '')) return verify({ api, number });
  if (command === 'check') return check({ api });
  throw new Error('usage: greenlight.mjs grant | verify <issue> | check');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) runMain(() => main(), { name: 'greenlight' });
