#!/usr/bin/env node
// Plain-job half of "the agent asks, a job dispatches" (#7226, supersedes #7235).
//
// A routine agent that wants the build desk started saves
//   .scratch/out/start-build-desk.json = {"v":1,"workflow":"routine-austin-build.yml","reason":"..."}
// and the calling workflow's plain job runs this script with the job's own
// GITHUB_TOKEN (`actions: write`). The agent never holds a dispatch credential.
//
//   node scripts/ops/start-build-desk.mjs [--file .scratch/out/start-build-desk.json]
//
// The file is DATA: only `v === 1` and a `workflow` that EXACTLY equals an
// allowlisted name count. The dispatched name comes from ALLOWED, never from the
// file; `reason` is never read into a command. A missing or garbled file, or an
// unknown workflow, is a no-op (exit 0). A valid request whose dispatch fails
// exits 1: a silent failure here is what hid #7226 for two Sundays.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runMain } from '../lib/cli.mjs';

export const ALLOWED = ['routine-austin-build.yml'];
const DEFAULT_FILE = '.scratch/out/start-build-desk.json';

export function readRequest(file) {
  if (!existsSync(file)) return { workflow: null, why: 'no request file' };
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return { workflow: null, why: 'request file is not valid JSON' };
  }
  if (!parsed || typeof parsed !== 'object' || parsed.v !== 1) return { workflow: null, why: 'unsupported request version' };
  const match = ALLOWED.find((name) => name === parsed.workflow);
  if (!match) return { workflow: null, why: 'workflow is not on the allowlist' };
  return { workflow: match, why: '' };
}

const defaultGh = (args) =>
  execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000 });

export function run({ file = DEFAULT_FILE, repo = process.env.GITHUB_REPOSITORY || '', gh = defaultGh, log = console.log } = {}) {
  const { workflow, why } = readRequest(file);
  if (!workflow) {
    log(`start-build-desk: nothing to dispatch (${why}).`);
    return 0;
  }
  const args = ['workflow', 'run', workflow, '--ref', 'main'];
  if (repo) args.push('--repo', repo);
  try {
    gh(args);
    log(`start-build-desk: dispatched ${workflow}.`);
  } catch (err) {
    log(`::error::start-build-desk: dispatch of ${workflow} failed: ${String(err?.message ?? err).split('\n')[0].slice(0, 200)}`);
    return 1;
  }
  return 0;
}

function main() {
  const i = process.argv.indexOf('--file');
  const file = i > -1 && process.argv[i + 1] ? process.argv[i + 1] : DEFAULT_FILE;
  return run({ file });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  runMain(main, { name: 'start-build-desk' });
}
