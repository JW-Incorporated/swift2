// Where a pull_request_target job may keep a PR's files: as DATA, in a directory outside the trusted checkout.
//
// WHY (security sweep 2026-12-23). auto-merge-content.yml's guard-code job wrote each changed code file of the PR
// over its base-ref checkout and then ran `node scripts/automerge-content-guard.mjs`. A PR that changed that script,
// or scripts/lib/cli.mjs which it imports, therefore had its OWN copy run: code from any fork, in a job that starts
// with no approval. The files now go to a directory of their own and the guard refuses a root inside its checkout,
// so writing them back over the checkout is a BROKEN GATE (exit 2), not a silent hole.
import path from 'node:path';

/** Why `root` may not hold the PR's files (given the trusted checkout's root), or null when it may. */
export function rootProblem(root, trusted) {
  if (typeof root !== 'string' || root === '') return '--root <dir> is required: the directory the PR head files were fetched into';
  const rel = path.relative(path.resolve(trusted), path.resolve(root));
  const inside = rel === '' || (rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel));
  return inside ? `--root ${root} is inside the trusted checkout: a PR's files written there could replace the code that judges them` : null;
}

/** Where a repo-relative path sits under `root`, or null for one that would leave it. */
export function underRoot(root, p) {
  if (typeof p !== 'string' || p === '' || path.isAbsolute(p) || /^[A-Za-z]:/.test(p) || p.split(/[\\/]/).includes('..')) return null;
  return path.join(root, p);
}
