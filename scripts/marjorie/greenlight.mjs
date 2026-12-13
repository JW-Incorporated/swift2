// Marjorie's greenlight, the plain-job half (#7505; rules and reasoning in
// lib/greenlight.mjs). No agent runs any of these.
//
//   grant     her review/brief workflow, after the agent: read the agent's
//             .scratch/out/greenlight.json as data, check every limit against
//             GitHub, write .scratch/greenlight/record.json (uploaded as an artifact)
//   announce  same job, after the upload: post the pointer comment on each ticket
//   list      before triage and before a build: write .scratch/marjorie-greenlit.json,
//             the only list either agent may use. Any failure gives an empty list.
//   guard     after a build: re-check each Austin PR against its ticket; turn off
//             auto-merge and label it `hold` when the ticket is not approved, was
//             vetoed or edited, or the diff left the fence
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import {
  ARTIFACT,
  diffProblems,
  ownerApproved,
  parseGreenlight,
  readRequest,
  renderGreenlight,
  runProblems,
  ticketHash,
  ticketProblems,
  verifyGreenlight,
  vetoProblems,
} from './lib/greenlight.mjs';

const REQUEST = '.scratch/out/greenlight.json';
const RECORD = '.scratch/greenlight/record.json';
const LIST = '.scratch/marjorie-greenlit.json';

const defaultGh = (args) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000, maxBuffer: 32 * 1024 * 1024 });
const short = (err) => String(err?.message ?? err).split('\n')[0].slice(0, 200);

function write(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

/** Read side. Every method throws when GitHub cannot answer. */
export function client({ repo, gh = defaultGh }) {
  const get = (p) => JSON.parse(gh(['api', `repos/${repo}/${p}`]));
  const all = (p) => JSON.parse(gh(['api', '--paginate', '--slurp', `repos/${repo}/${p}`])).flat();
  const roleCache = {};
  const records = {};
  return {
    repo,
    gh,
    all,
    issue: (n) => get(`issues/${n}`),
    comments: (n) => all(`issues/${n}/comments?per_page=100`),
    run: (id) => get(`actions/runs/${id}`),
    roles(comments) {
      for (const login of new Set(comments.filter((c) => c?.user?.type !== 'Bot').map((c) => c?.user?.login ?? ''))) {
        if (!/^[A-Za-z0-9-]+$/.test(login) || login in roleCache) continue;
        try {
          const found = get(`collaborators/${login}/permission`);
          roleCache[login] = found.role_name || found.permission;
        } catch {
          // left unknown: vetoProblems treats it as a hold
        }
      }
      return roleCache;
    },
    record(runId) {
      if (!(runId in records)) {
        const dir = mkdtempSync(path.join(tmpdir(), 'greenlight-'));
        gh(['run', 'download', String(runId), '--repo', repo, '--name', ARTIFACT, '--dir', dir]);
        records[runId] = JSON.parse(readFileSync(path.join(dir, 'record.json'), 'utf8'));
      }
      return records[runId];
    },
  };
}

export function check(api, issue, comments, opts = {}) {
  const runId = comments.map(parseGreenlight).filter(Boolean).at(-1);
  if (!runId) return { ok: false, problems: ['no greenlight'] };
  return verifyGreenlight({ issue, comments, run: api.run(runId), record: api.record(runId), roles: api.roles(comments), repo: api.repo, ...opts });
}

export function grant({ api, runId, now = new Date(), log = console.log }) {
  if (!existsSync(REQUEST)) {
    log('greenlight: no request this run.');
    return 0;
  }
  const { issues, problems } = readRequest(readFileSync(REQUEST, 'utf8'));
  for (const p of problems) log(`::warning::greenlight refused: ${p}`);
  const grantedAt = now.toISOString();
  const tickets = [];
  for (const n of issues) {
    let why;
    try {
      const issue = api.issue(n);
      const comments = api.comments(n);
      why = [...ticketProblems(issue), ...runProblems(api.run(runId), issue, { repo: api.repo, until: grantedAt }), ...vetoProblems(comments, api.roles(comments))];
      if (!why.length) tickets.push({ issue: n, sha256: ticketHash(issue) });
    } catch (err) {
      why = [`lookup failed: ${short(err)}`];
    }
    log(why.length ? `::warning::greenlight refused for #${n}: ${why.join('; ')}` : `greenlight: #${n} is inside the limits.`);
  }
  if (tickets.length) write(RECORD, { v: 1, run: String(runId), granted_at: grantedAt, tickets });
  return 0;
}

export function announce({ api, runId, log = console.log }) {
  if (!existsSync(RECORD)) return 0;
  const record = JSON.parse(readFileSync(RECORD, 'utf8'));
  for (const { issue } of record.tickets) {
    api.gh(['issue', 'comment', String(issue), '--repo', api.repo, '--body', renderGreenlight(runId)]);
    log(`greenlight: posted on #${issue}.`);
  }
  return 0;
}

export function list({ api, log = console.log }) {
  const greenlit = [];
  let error;
  try {
    for (const issue of api.all('issues?labels=marjorie-filed,desk:build&state=open&per_page=100')) {
      try {
        const verdict = check(api, issue, api.comments(issue.number));
        if (verdict.ok) greenlit.push({ issue: issue.number, title: issue.title });
        else if (verdict.problems[0] !== 'no greenlight') log(`greenlight: #${issue.number} does not count: ${verdict.problems.join('; ')}`);
      } catch (err) {
        log(`::warning::greenlight: #${issue.number} does not count: ${short(err)}`);
      }
    }
  } catch (err) {
    error = short(err);
    log(`::warning::greenlight list is empty: ${error}`);
  }
  write(LIST, { v: 1, greenlit, ...(error ? { error } : {}) });
  log(`greenlight: ${greenlit.length} ticket(s) greenlit.`);
  return 0;
}

const isBuildPr = (pr, repo) => /^austin\//.test(pr.head?.ref ?? '') && pr.head?.repo?.full_name === repo;

export function linkedIssues(pr) {
  const refs = new Set();
  const branch = /^austin\/issue-(\d+)/.exec(pr.head?.ref ?? '');
  if (branch) refs.add(Number(branch[1]));
  for (const m of String(pr.body ?? '').matchAll(/\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?):?\s+#(\d+)\b/gi)) refs.add(Number(m[1]));
  return [...refs];
}

/** Why this PR may not land on its own, or [] when the greenlight rules do not object. */
export function prProblems(api, pr) {
  const problems = [];
  for (const n of linkedIssues(pr)) {
    const issue = api.issue(n);
    const names = (issue.labels || []).map((l) => l.name);
    if (!names.includes('marjorie-filed') || !names.includes('desk:build')) continue;
    const comments = api.comments(n);
    if (ownerApproved(comments, api.roles(comments))) continue;
    const greenlit = comments.some(parseGreenlight);
    if (!greenlit && !names.includes('enhancement')) continue; // pre-diagnosed small bugs need no approval
    const verdict = check(api, issue, comments, { ignoreClosed: Boolean(pr.merged_at) });
    problems.push(...verdict.problems.map((p) => `#${n}: ${p}`));
    if (greenlit) problems.push(...diffProblems(api.all(`pulls/${pr.number}/files?per_page=100`)));
  }
  return problems;
}

const NOTE = "Outside Marjorie's greenlight limits (#7505): ";
function alreadyNoted(api, number) {
  try {
    return api.comments(number).some((c) => c.user?.login === 'github-actions[bot]' && String(c.body).startsWith(NOTE));
  } catch {
    return false;
  }
}

export function guard({ api, since, log = console.log }) {
  const prs = api
    .all('pulls?state=open&per_page=100')
    .concat(JSON.parse(api.gh(['api', `repos/${api.repo}/pulls?state=closed&sort=updated&direction=desc&per_page=50`])).filter((pr) => pr.merged_at && pr.merged_at >= since))
    .filter((pr) => isBuildPr(pr, api.repo));
  let bad = 0;
  for (const pr of prs) {
    let problems;
    try {
      problems = prProblems(api, pr);
    } catch (err) {
      problems = [`could not be checked: ${short(err)}`];
    }
    if (!problems.length) continue;
    // Said once: if the owner lifted the hold after reading it, that is their call.
    if ((pr.labels || []).some((l) => l.name === 'hold') || alreadyNoted(api, pr.number)) continue;
    bad += 1;
    log(`::error::PR #${pr.number}: ${problems.join('; ')}`);
    const n = String(pr.number);
    const steps = pr.merged_at
      ? []
      : [
          ...(pr.auto_merge ? [['pr', 'merge', n, '--repo', api.repo, '--disable-auto']] : []),
          ['pr', 'edit', n, '--repo', api.repo, '--add-label', 'hold'],
        ];
    const note = pr.merged_at ? 'This merged before the check ran. Revert it unless the owner wants it.' : 'Auto-merge is off and the PR is on hold.';
    steps.push(['pr', 'comment', n, '--repo', api.repo, '--body', `${NOTE}${problems.join('; ')}. ${note}`]);
    for (const args of steps) {
      try {
        api.gh(args);
      } catch (err) {
        log(`::error::PR #${n}: ${args.slice(0, 2).join(' ')} failed: ${short(err)}`);
      }
    }
  }
  log(`greenlight guard: ${prs.length} build PR(s) checked, ${bad} held.`);
  return bad ? 1 : 0;
}

export function main(argv = process.argv.slice(2), env = process.env) {
  const repo = env.GITHUB_REPOSITORY;
  const runId = env.GITHUB_RUN_ID;
  if (!repo || !runId) throw new Error('GITHUB_REPOSITORY and GITHUB_RUN_ID are required');
  const api = client({ repo });
  if (argv[0] === 'grant') return grant({ api, runId });
  if (argv[0] === 'announce') return announce({ api, runId });
  if (argv[0] === 'list') return list({ api });
  if (argv[0] === 'guard') return guard({ api, since: api.run(runId).created_at });
  throw new Error('usage: greenlight.mjs grant|announce|list|guard');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) runMain(() => main(), { name: 'greenlight' });
