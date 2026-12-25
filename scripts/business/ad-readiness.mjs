// Prints how far the site is from each display-ad network's entry gate:
//   node scripts/business/ad-readiness.mjs --visitors 99 --pageviews 365 [--json]
//   node scripts/business/ad-readiness.mjs --from growth-data.json [--json]
// The two numbers are one week of site traffic; `--from` reads them from the
// weekly review's evidence file (`traffic.visitors`, `traffic.pageviews`).
// Offline and read-only: no token, no network, no account.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { adReadiness, readinessMarkdown } from './lib/ad-readiness.mjs';

const USAGE =
  'usage: ad-readiness.mjs (--visitors N --pageviews N | --from growth-data.json) [--json]';

/** The value after `--name`, or undefined. */
function option(argv, name) {
  const at = argv.indexOf(`--${name}`);
  return at === -1 ? undefined : argv[at + 1];
}

export function weekFromArgs(argv, read = (file) => readFileSync(file, 'utf8')) {
  const from = option(argv, 'from');
  if (from !== undefined) return JSON.parse(read(from))?.traffic ?? null;
  const visitors = option(argv, 'visitors');
  const pageviews = option(argv, 'pageviews');
  // A count is digits only: a missing value, a word, a minus sign or the next flag is a usage error.
  const isCount = (value) => typeof value === 'string' && /^\d+$/.test(value);
  if (!isCount(visitors) || !isCount(pageviews)) throw new Error(USAGE);
  return { visitors: Number(visitors), pageviews: Number(pageviews) };
}

export function main({ argv = process.argv.slice(2), log = console.log, read } = {}) {
  const result = adReadiness(weekFromArgs(argv, read));
  log(argv.includes('--json') ? JSON.stringify(result, null, 2) : readinessMarkdown(result));
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runMain(() => main(), { name: 'ad-readiness' });
}
