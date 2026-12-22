#!/usr/bin/env node
// Corpus-dependent tests for content-only PRs (#6865).
//
// ci.yml's `build-content` job skips the full vitest suite, so a seed change
// that broke a test asserting on the real corpus used to pass its own PR and
// turn `main` red (#6850, 2026-11-13). This runs only the tests that can see
// the corpus, discovered on every run rather than kept in a hand list:
//
//   1. every generated content module (`*.generated.ts`, written by
//      `npm run sync:content` from supabase/seed/**);
//   2. every non-test source module that reads supabase/seed/** or
//      apps/web/public/content/** through fs;
//   3. every test file that names one of those paths itself.
//
// Those roots go to `vitest related`, which adds every test that imports a
// root directly or transitively. Run `npm run sync:content` first.
//
//   node scripts/test-corpus.mjs           run the tests
//   node scripts/test-corpus.mjs --roots   print the discovered roots only
//   node scripts/test-corpus.mjs -- <args> extra vitest args (e.g. --reporter)
//   node scripts/test-corpus.mjs --base <ref>   CI only: say whose fault a failure is
//
// A content PR must be stopped by its own content and by nothing else. From
// 2026-12-15 to 12-20 one test that only failed beside another test kept every
// daily content PR red (#7821, #7948). So a failed run is looked at twice more:
// the failed files run again on their own, and if they still fail and --base is
// given, once more on the base commit's files. Only a test that passes there and
// fails here blocks. --base rewrites the working tree, so it runs in CI alone.
import { appendFileSync, existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCAN_DIRS = ['apps', 'packages', 'scripts'];
const SKIP_DIRS = new Set([
  'node_modules',
  '.next',
  '.expo',
  '.turbo',
  'dist',
  'dist-ios',
  'dist-android',
  'build',
  'coverage',
  'public',
  'ios',
  'android',
  // scripts/parity/fixture: frozen copies of generated modules; content PRs
  // cannot change them, so tests importing them are not corpus-dependent.
  'fixture',
]);
const SOURCE_FILE = /\.(?:ts|tsx|mts|mjs|js|cjs)$/;
const TEST_FILE = /\.test\.tsx?$/;
const GENERATED_FILE = /\.generated\.ts$/;
const CORPUS_PATH =
  /supabase\/seed|['"]supabase['"]\s*,\s*['"]seed['"]|public\/content|['"]public['"]\s*,\s*['"]content['"]/;
const FS_READ = /\b(?:readFileSync|readdirSync|readFile|readdir|globSync|glob)\s*\(/;

function walk(dir, out) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(join(dir, entry.name), out);
    } else if (SOURCE_FILE.test(entry.name)) {
      out.push(join(dir, entry.name));
    }
  }
  return out;
}

export function discoverRoots(root = ROOT) {
  const files = SCAN_DIRS.filter((d) => existsSync(join(root, d))).flatMap((d) =>
    walk(join(root, d), []),
  );
  const roots = [];
  for (const file of files) {
    const rel = relative(root, file).split('\\').join('/');
    if (GENERATED_FILE.test(rel)) {
      roots.push(rel);
      continue;
    }
    const text = readFileSync(file, 'utf8');
    if (!CORPUS_PATH.test(text)) continue;
    if (TEST_FILE.test(rel) || FS_READ.test(text)) roots.push(rel);
  }
  return roots.sort();
}

function main(argv) {
  const sep = argv.indexOf('--');
  const own = sep === -1 ? argv : argv.slice(0, sep);
  const extra = sep === -1 ? [] : argv.slice(sep + 1);
  const roots = discoverRoots();
  if (!roots.some((r) => GENERATED_FILE.test(r))) {
    console.error('test-corpus: no *.generated.ts found; run `npm run sync:content` first.');
    return 1;
  }
  if (own.includes('--roots')) {
    console.log(roots.join('\n'));
    return 0;
  }
  console.log(`test-corpus: ${roots.length} corpus roots → vitest related`);
  const vitest = join(ROOT, 'node_modules', 'vitest', 'vitest.mjs');
  const reportFile = join(mkdtempSync(join(tmpdir(), 'test-corpus-')), 'report.json');
  const res = spawnSync(process.execPath, [vitest, ...vitestArgs(roots, extra, reportFile)], {
    cwd: ROOT,
    stdio: 'inherit',
  });
  if (res.status !== 0) return afterFailure(res.status ?? 1, reportFile, own, vitest);
  const problem = checkReport(existsSync(reportFile) ? JSON.parse(readFileSync(reportFile, 'utf8')) : null);
  if (problem) {
    console.error(problem);
    return 1;
  }
  return 0;
}

/** The test files vitest's JSON report marks as failed. */
export function failedFiles(report) {
  return (report?.testResults ?? []).filter((r) => r.status === 'failed').map((r) => r.name);
}

const WHOLE_FILE = '(the whole file)';
const shortPath = (name) => relative(ROOT, name).split('\\').join('/');

/**
 * One id per test of a vitest JSON report with this status: `<file> > <full test name>`. Tests of one file
 * that share a name get their place among them added (`… (2)`), so no two tests share an id and one of them
 * failing on the base cannot excuse the other. A file that failed with no failed test in it (it did not load)
 * counts once, as a whole; so does a file that passed.
 */
export function testsWith(report, status) {
  const ids = [];
  for (const file of report?.testResults ?? []) {
    const seen = new Map();
    const own = [];
    for (const t of file.assertionResults ?? []) {
      const nth = (seen.get(t.fullName) ?? 0) + 1;
      seen.set(t.fullName, nth);
      if (t.status === status) own.push(`${shortPath(file.name)} > ${t.fullName}${nth > 1 ? ` (${nth})` : ''}`);
    }
    ids.push(...own);
    if (status === 'failed' ? file.status === 'failed' && !own.length : file.status === status) ids.push(`${shortPath(file.name)} > ${WHOLE_FILE}`);
  }
  return ids;
}

/** The failed tests that a run on their own did not show passing. A rerun that died shows nothing, so all of them. */
export function stillFailingAfter(failed, retryReport) {
  const passed = new Set(testsWith(retryReport, 'passed'));
  return failed.filter((id) => !passed.has(id));
}

/**
 * What the run on the base commit's files proves: the tests it names as failing there, `[]` when it passed,
 * and undefined when it cannot tell (vitest crashed, was killed, or wrote no report that names a failed test).
 */
export function failuresOnBase(status, report) {
  if (status === 0) return [];
  const named = testsWith(report, 'failed');
  return named.length ? named : undefined;
}

/**
 * Whose fault is a failed corpus run? Judged test by test, so one test that is red on main cannot hide
 * another that this content breaks, in the same file or not. `failed` failed in the full run,
 * `stillFailing` did not pass on their own, `failingOnBase` fail with the base commit's files
 * (undefined: no base was asked, or the base run could not tell).
 *   'unknown'          no failed test was reported (vitest itself broke): blocks.
 *   'flaky'            every failed test passes on its own: tests that fail only beside others. Does not block.
 *   'not-this-content' every test that still fails is named as failing on the base too: main is red, with or without this PR. Does not block.
 *   'this-content'     a test does not fail on the base and fails here, or the base could not tell: blocks, naming `blockers`.
 */
export function blame({ failed, stillFailing, failingOnBase }) {
  if (!failed.length) return { verdict: 'unknown', blockers: [] };
  if (!stillFailing.length) return { verdict: 'flaky', blockers: [] };
  const blockers = failingOnBase ? stillFailing.filter((id) => !failingOnBase.includes(id)) : stillFailing;
  return { verdict: blockers.length ? 'this-content' : 'not-this-content', blockers };
}

/** One line for the log and the job summary. */
export function verdictLine({ verdict, blockers }, failed) {
  if (verdict === 'flaky') return `::warning title=Corpus tests flaky::Passed when run on their own, so this content is not the cause: ${failed.join('; ')}. A test that fails only beside other tests shares something with them; file it.`;
  if (verdict === 'not-this-content') return `::warning title=Corpus tests red on main too::Each of these either passes on its own or fails with the base commit's files as well, so this content is not the cause and is not blocked: ${failed.join('; ')}. Main needs the fix.`;
  if (verdict === 'this-content') return `::error title=This content breaks a test::${blockers.join('; ')}`;
  return '::error title=Corpus tests did not finish::vitest failed without naming a failed test.';
}

const readReport = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null);

/** Runs these test files on their own, one after another: `{ status, report }`, report null when vitest wrote none. */
function runAlone(vitest, files) {
  const reportFile = join(mkdtempSync(join(tmpdir(), 'test-corpus-')), 'report.json');
  const args = [vitest, 'run', '--no-file-parallelism', '--reporter=default', '--reporter=json', `--outputFile.json=${reportFile}`, ...files];
  const { status } = spawnSync(process.execPath, args, { cwd: ROOT, stdio: 'inherit' });
  return { status, report: readReport(reportFile) };
}

function afterFailure(status, reportFile, own, vitest) {
  const first = readReport(reportFile);
  const failed = testsWith(first, 'failed');
  const stillFailing = failed.length ? stillFailingAfter(failed, runAlone(vitest, failedFiles(first)).report) : [];
  const at = own.indexOf('--base');
  let failingOnBase;
  if (stillFailing.length && at > -1) {
    if (process.env.CI !== 'true') console.error('test-corpus: --base rewrites the working tree and only runs in CI; ignored here.');
    else {
      const files = [...new Set(stillFailing.map((id) => join(ROOT, id.split(' > ')[0])))];
      failingOnBase = onBaseFiles(own[at + 1], () => {
        // A test file the base does not have cannot be red on main: it is never asked there, so its tests stay blockers.
        const there = files.filter((file) => existsSync(file));
        if (!there.length) return [];
        const base = runAlone(vitest, there);
        return failuresOnBase(base.status, base.report);
      });
      if (!failingOnBase) console.error('test-corpus: the run on the base commit could not tell which tests fail there, so every failure counts as this content\'s.');
    }
  }
  const result = blame({ failed, stillFailing, failingOnBase });
  const line = verdictLine(result, failed);
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line.replace(/^::\w+ title=([^:]*)::/, '**$1.** ')}\n`);
  return result.verdict === 'flaky' || result.verdict === 'not-this-content' ? 0 : status;
}

/** Runs `fn` with every tracked file as it is at `base`, then puts this commit's files back. undefined = could not tell. */
function onBaseFiles(base, fn) {
  const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).stdout.trim();
  // Forced: `sync:content` has rewritten a few tracked reports, and the same sync writes them again afterwards.
  const goTo = (commit) => spawnSync('git', ['checkout', '--force', '--detach', commit], { cwd: ROOT, stdio: 'inherit' }).status === 0;
  const sync = () => spawnSync('npm', ['run', 'sync:content', '--silent'], { cwd: ROOT, stdio: 'ignore', shell: true }).status === 0;
  if (!head) return undefined;
  let result;
  let back;
  try {
    result = goTo(base) && sync() ? fn() : undefined;
  } finally {
    back = goTo(head) && sync();
  }
  if (!back) throw new Error("test-corpus: could not put this commit's files back after the base run");
  return result;
}

export function vitestArgs(roots, extra, reportFile) {
  return [
    'related',
    '--run',
    '--reporter=default',
    '--reporter=json',
    `--outputFile.json=${reportFile}`,
    ...extra,
    ...roots,
  ];
}

/** A run that resolved zero test files proves nothing: fail it loudly. */
export function checkReport(report) {
  const files = Array.isArray(report?.testResults) ? report.testResults.length : 0;
  if (files > 0) return null;
  return 'test-corpus: vitest related resolved zero test files from the corpus roots; discovery is broken, so this gate would pass vacuously. Fix scripts/test-corpus.mjs.';
}

if (process.argv[1] && resolve(fileURLToPath(import.meta.url)) === resolve(process.argv[1])) {
  process.exitCode = main(process.argv.slice(2));
}
