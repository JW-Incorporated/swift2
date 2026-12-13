// Marjorie's greenlight, the plain-job half (#7505; rules and reasoning in
// lib/greenlight.mjs). No agent runs any of these.
//
//   grant     her review/brief workflow, after the agent: read the agent's
//             .scratch/out/greenlight.json as data, check every limit against
//             GitHub, write .scratch/greenlight/record.json (uploaded as an artifact)
//   announce  same job, after the upload: post the pointer comment on each ticket
//   list      before triage and before a build: write .scratch/marjorie-greenlit.json,
//             the only list either agent may use, with the approved text. Any
//             failure gives an empty list.
//   guard     after a build: check each Austin PR, and hold it (label, no
//             auto-merge) when it may not land (lib/greenlight-prs.mjs)
//   land      in the daily brief: the same check, then merge the PRs that pass
//             and are green, pinned to the commit that was checked
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { client } from './lib/greenlight-client.mjs';
import { sweep } from './lib/greenlight-prs.mjs';
import { checkTicket, plain, readRequest, renderGreenlight, runProblems, ticketHash, ticketProblems, vetoProblems } from './lib/greenlight.mjs';

export { client };

const REQUEST = '.scratch/out/greenlight.json';
const RECORD = '.scratch/greenlight/record.json';
const LIST = '.scratch/marjorie-greenlit.json';

const short = (err) => plain(String(err?.message ?? err)).slice(0, 200);

function write(file, value) {
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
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
        const verdict = checkTicket(api, issue, api.comments(issue.number));
        if (verdict.ok) greenlit.push({ issue: issue.number, title: issue.title, body: issue.body, sha256: ticketHash(issue) });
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

export const guard = (opts) => sweep({ ...opts, merge: false });
export const land = (opts) => sweep({ ...opts, merge: true });

export function main(argv = process.argv.slice(2), env = process.env) {
  const repo = env.GITHUB_REPOSITORY;
  const runId = env.GITHUB_RUN_ID;
  if (!repo || !runId) throw new Error('GITHUB_REPOSITORY and GITHUB_RUN_ID are required');
  const api = client({ repo });
  if (argv[0] === 'grant') return grant({ api, runId });
  if (argv[0] === 'announce') return announce({ api, runId });
  if (argv[0] === 'list') return list({ api });
  if (argv[0] === 'guard') return guard({ api, since: api.run(runId).created_at });
  if (argv[0] === 'land') {
    const since = new Date(Date.now() - 26 * 3_600_000).toISOString(); // a day, and a late start
    const frozen = env.FREEZE && !['false', '0'].includes(env.FREEZE);
    if (frozen) console.log('greenlight: merges are frozen, so this run only checks.');
    return (frozen ? guard : land)({ api, since });
  }
  throw new Error('usage: greenlight.mjs grant|announce|list|guard|land');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) runMain(() => main(), { name: 'greenlight' });
