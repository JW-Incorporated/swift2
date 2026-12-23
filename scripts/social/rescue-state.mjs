#!/usr/bin/env node
// What social-draft-judge.yml asks before it mends a draft that is ALREADY held (docs/decisions.md 2026-12-23).
// A held draft's head commit is the judge's own, and the judge never judges on top of its own commit (#6890). The one
// new exception: a queue file there holds a signed, held verdict that a rewrite can still answer (lib/rescue-plan.mjs
// needsRescue). Then the run rewrites first and judges only what it changed; the held words are never judged again.
//
//   node scripts/social/rescue-state.mjs needs <file.json> [file.json ...]
//       prints needs-rescue=true|false. Env RESCUE_ENABLED (vars.SOCIAL_RESCUE_ENABLED): exactly "false" is off.
//   node scripts/social/rescue-state.mjs reasons --pr N --repo OWNER/NAME --out <reasons.json>
//       The judge's written reasons are never committed, so a later run has to read them back from the comment the
//       judge workflow left on the PR. Writes { "<basename>": { reasons: { <dimension>: "<why>" } } }, the shape of
//       judge-drafts.mjs --reasons-out. Only comments of github-actions[bot] count: this repo is public and anybody
//       may comment. What is read is still a model's words, so the rewriter gets it as data, never as an instruction.
// Read-only: the files and comments are data, nothing from the PR is run.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { runMain } from '../lib/cli.mjs';
import { isMain } from '../lib/is-main.mjs';
import { JUDGE_DIMENSIONS } from './lib/judge-rubric.mjs';
import { needsRescue } from './lib/rescue-plan.mjs';

export const JUDGE_COMMENT_AUTHOR = 'github-actions[bot]';
const REASON_MAX = 1200;
const SPLIT = new RegExp(` \\| (?=(?:${JUDGE_DIMENSIONS.join('|')}): )`);

/** Is the pick-up of held drafts on? Off only when the variable is exactly "false", like the rescue job. */
export const rescueOn = (env = process.env) => env.RESCUE_ENABLED !== 'false';

/**
 * The judge's reason for each dimension it scored under the bar, by queue file, from the bodies of the judge
 * workflow's comments (oldest first). A later pass replaces an earlier one for the files it scored; "already judged"
 * lines leave the earlier reasons standing. Reads the `- below 4 — dim: why | dim: why` line judge-drafts.mjs writes.
 */
export function reasonsFromComments(bodies) {
  const files = {};
  for (const body of bodies) {
    let file = null;
    for (const line of String(body ?? '').split('\n')) {
      const head = /^- `([^`]+\.json)`: (.*)$/.exec(line);
      if (head) {
        // Only a line with scores is a verdict: "already judged" and the rewrite pass's own lines are not.
        file = new RegExp(`^${JUDGE_DIMENSIONS[0]} \\d\\b`).test(head[2]) ? head[1] : null;
        if (file) files[file] = { reasons: {} };
        continue;
      }
      const below = file && /^\s+- below 4 — (.*)$/.exec(line);
      if (!below) continue;
      for (const part of below[1].split(SPLIT)) {
        const m = /^(\w+): (.*)$/s.exec(part);
        if (m && JUDGE_DIMENSIONS.includes(m[1])) files[file].reasons[m[1]] = m[2].trim().slice(0, REASON_MAX);
      }
    }
  }
  return files;
}

/** The bodies of the judge workflow's own comments on a PR, oldest first. */
export function judgeComments({ repo, pr, gh = (args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, timeout: 60_000 }) }) {
  const out = [];
  for (let page = 1; page <= 5; page += 1) {
    const batch = JSON.parse(gh(['api', `repos/${repo}/issues/${pr}/comments?per_page=100&page=${page}`]));
    if (!Array.isArray(batch)) throw new Error(`GitHub gave no list of comments for PR #${pr}`);
    out.push(...batch.filter((c) => c?.user?.login === JUDGE_COMMENT_AUTHOR && /^## Independent social judge /m.test(String(c.body ?? ''))).map((c) => String(c.body)));
    if (batch.length < 100) break;
  }
  return out;
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { pr: { type: 'string' }, repo: { type: 'string' }, out: { type: 'string' } } });
  const [mode, ...files] = positionals;
  if (mode === 'needs') {
    const held = rescueOn() && files.map((f) => JSON.parse(readFileSync(f, 'utf8'))).some((item) => needsRescue(item));
    console.log(`needs-rescue=${held}`);
    return 0;
  }
  if (mode === 'reasons' && /^[1-9][0-9]*$/.test(values.pr ?? '') && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(values.repo ?? '') && values.out) {
    const found = reasonsFromComments(judgeComments({ repo: values.repo, pr: values.pr }));
    writeFileSync(values.out, JSON.stringify(found, null, 2));
    console.log(`rescue-state: the judge's reasons were read back for ${Object.keys(found).length} draft(s)`);
    return 0;
  }
  throw new Error('usage: rescue-state.mjs needs <file.json ...> | reasons --pr N --repo OWNER/NAME --out <file>');
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'rescue-state' });
