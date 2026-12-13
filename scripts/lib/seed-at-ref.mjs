// A copy of the story-naming part of the seed as it is at a git ref, in a
// temporary directory, so two trees can be loaded side by side
// (scripts/check-story-urls.mjs, scripts/stamp-moments.mjs). Seed files are
// inert literals (scripts/check-content-inert.mjs), so importing a copy is
// safe. Throws when the ref or git itself cannot be read: a caller must never
// take "could not look" for "nothing there".
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LEDGER_FILE } from './seed-moments.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SEED = 'supabase/seed';
const PATHS = [`${SEED}/content`, `${SEED}/videos`, `${SEED}/${LEDGER_FILE}`];

const git = (args) =>
  execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });

/**
 * The commit this branch left main at. A branch is compared with that, not
 * with main's tip: a story main gained since is not one this branch dropped.
 */
export function mergeBaseWithMain() {
  return git(['merge-base', 'origin/main', 'HEAD']).trim();
}

/** Path of a temporary `supabase/seed` holding the era files, video files and ledger of `ref`. */
export function seedTreeAt(ref) {
  const commit = git(['rev-parse', '--verify', `${ref}^{commit}`]).trim();
  const names = git(['ls-tree', '-r', '--name-only', commit, '--', ...PATHS])
    .split('\n')
    .filter((name) => name.endsWith('.mjs'));
  if (!names.some((name) => name.startsWith(`${SEED}/content/`))) {
    throw new Error(`no era files under ${SEED}/content at ${ref}`);
  }
  const dir = mkdtempSync(path.join(os.tmpdir(), 'seed-at-ref-'));
  for (const name of names) {
    const out = path.join(dir, name.slice(SEED.length + 1));
    mkdirSync(path.dirname(out), { recursive: true });
    writeFileSync(out, git(['show', `${commit}:${name}`]));
  }
  return dir;
}
