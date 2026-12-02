// One-line "why the ops-fixer run stopped" for the finish job's stuck comment
// (issue #7217). Reads the `routine-usage` telemetry the routine template
// uploads and names the turn budget when that is what ended the run. Pure text,
// no network, never throws on a missing/malformed file: the reason is best-effort.
//
//   node scripts/ops/ops-fix-run-note.mjs <routine-usage.json> <runResult>
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runMain } from '../lib/cli.mjs';

export function readUsage(path) {
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function runNote(usage, runResult = 'failure') {
  const result = String(runResult || 'failure');
  const turns = Number(usage?.numTurns);
  const max = Number(usage?.maxTurns);
  if (!Number.isFinite(turns) || turns <= 0) {
    return `the ops-fixer run ended ${result} (no turn telemetry was captured, so the log is the only evidence)`;
  }
  const minutes = Number(usage?.durationMs) > 0 ? ` in ${(Number(usage.durationMs) / 60000).toFixed(1)} min` : '';
  const subtype = usage?.diagnostic?.resultSubtype;
  const budget = subtype === 'error_max_turns' || (Number.isFinite(max) && max > 0 && turns > max);
  if (budget) {
    return `the ops-fixer run hit its turn budget (error_max_turns: ${turns} of ${max} turns${minutes}) before it finished; the run log shows the last step it reached`;
  }
  const why = subtype ? `, result ${subtype}` : '';
  return `the ops-fixer run ended ${result} after ${turns} of ${max} turns${minutes}${why}`;
}

export function main(argv = process.argv.slice(2)) {
  const [file, runResult] = argv;
  if (!file) throw new Error('usage: ops-fix-run-note.mjs <routine-usage.json> <runResult>');
  process.stdout.write(`${runNote(readUsage(file), runResult)}\n`);
  return 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) runMain(() => main(), { name: 'ops-fix-run-note' });
