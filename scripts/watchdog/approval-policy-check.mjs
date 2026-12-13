// Compares who may approve a social post with what docs/decisions.md says. Zero-AI, read-only.
//
// The values are constants in the code, so any merged PR can change them. This
// does not prevent that; it makes it loud. A PR that also edits the line in
// docs/decisions.md is not noticed here, and leaves its trace in that file.
//
// Usage: node scripts/watchdog/approval-policy-check.mjs --alert-body <file>
// Exit: 0 = the same (caller closes the alert), 1 = different, or the check
//       could not tell (caller opens it).
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOCIAL_APPROVERS } from '../social/lib/approvers.mjs';
import { OWNER_APPROVES_FIRST, REEL_APPROVERS, REEL_PLAN_ACCEPTED } from '../social/lib/reel-policy.mjs';

const DECISIONS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs', 'decisions.md');
export const IN_CODE = { REEL_PLAN_ACCEPTED, OWNER_APPROVES_FIRST, REEL_APPROVERS, SOCIAL_APPROVERS };

/** The newest `approval-values: {…}` line of the decision log (newest entry first). Throws when there is none. */
export function decidedValues(markdown) {
  const line = markdown.split(/\r?\n/).find((l) => l.startsWith('approval-values: '));
  if (!line) throw new Error('docs/decisions.md has no "approval-values:" line');
  return JSON.parse(line.slice('approval-values: '.length));
}

/** One line for every value that differs; `[]` when all are as decided. */
export function differences(decided, inCode = IN_CODE) {
  return [...new Set([...Object.keys(inCode), ...Object.keys(decided)])]
    .filter((name) => JSON.stringify(decided[name]) !== JSON.stringify(inCode[name]))
    .map((name) => `\`${name}\` is \`${JSON.stringify(inCode[name])}\` in the code and \`${JSON.stringify(decided[name])}\` in docs/decisions.md`);
}

export function main(argv = process.argv.slice(2), { read = () => readFileSync(DECISIONS, 'utf8'), write = writeFileSync, log = console.log } = {}) {
  let found;
  try {
    found = differences(decidedValues(read()));
  } catch (err) {
    found = [`The check could not compare them: ${err.message}`];
  }
  const body = found.length
    ? ['Who may approve a social post is not what was decided:', '', ...found.map((f) => `- ${f}`), '', 'If nobody meant this, put the code back (`scripts/social/lib/reel-policy.mjs`, `scripts/social/lib/approvers.mjs`) and look at what was posted since. If it was meant, write the decision down with a new `approval-values:` line.'].join('\n')
    : 'Who may approve a social post is what docs/decisions.md says.';
  const at = argv.indexOf('--alert-body');
  if (at !== -1) write(argv[at + 1], `${body}\n`);
  log(body);
  return found.length ? 1 : 0;
}

if (process.argv[1]?.split(/[\\/]/).pop() === 'approval-policy-check.mjs') process.exitCode = main();
