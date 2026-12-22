// Story names are permanent (spec docs/specs/2026-12-12-findable-pages.md
// §4.3). This check compares the seed in the working tree with the seed it
// replaces and fails when a name people may already hold stops working: an id
// or slug that no longer opens anything, one that now opens a different story,
// an alias removed or re-pointed, a withdrawn name brought back.
//
// It also holds the layout rule of docs/decisions.md 2026-12-21: an era file
// (`<era>.mjs`) takes no new rows, because every new story added at its last
// line made any two open content PRs conflict. A new story is its own file
// (scripts/lib/story-files.mjs).
//
//   node scripts/check-story-urls.mjs [--base <ref>]
//
// Without --base it compares with the commit this branch left main at. CI
// names the base exactly: for a pull request, the main it is merged with; on a
// push to main, the commit the push replaced (ci.yml). There is no way to skip
// it: a base that cannot be read is exit 2, never a pass.
//
// Exit codes: 0 = every old name still works and no era file grew; 1 = one
// does not, or one did; 2 = the check itself could not run.
import { rmSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { runMain } from './lib/cli.mjs';
import { mergeBaseWithMain, seedTreeAt } from './lib/seed-at-ref.mjs';
import { loadTree } from './lib/seed-moments.mjs';
import { eraFileGrowth } from './lib/story-files.mjs';
import { storyHistoryErrors } from './lib/story-ledger-rules.mjs';

/** The base ref named on the command line, else the commit this branch left main at. */
export function baseRefFrom(argv) {
  const at = argv.indexOf('--base');
  if (at === -1) return mergeBaseWithMain();
  const ref = argv[at + 1];
  if (!ref || ref.startsWith('--')) throw new Error('--base needs a git ref');
  return ref;
}

/** Both trees, loaded: `{ base, head }`. Throws when the base cannot be read. */
export async function loadBothTrees(ref) {
  const dir = seedTreeAt(ref);
  try {
    return { base: await loadTree(dir), head: await loadTree() };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function main() {
  let trees;
  let ref;
  try {
    ref = baseRefFrom(process.argv.slice(2));
    trees = await loadBothTrees(ref);
  } catch (error) {
    console.error(`check-story-urls: BROKEN: could not read the base seed: ${error.message}`);
    return 2;
  }
  // A new story is its own file; an era file that grew is refused here because this
  // check already holds both trees (docs/decisions.md 2026-12-21).
  const grown = eraFileGrowth(trees.base, trees.head);
  for (const { message } of grown) console.error(`ERROR ${message}`);
  const errors = storyHistoryErrors(trees.base, trees.head);
  for (const { message } of errors) console.error(`ERROR ${message}`);
  if (errors.length > 0) console.error(`check-story-urls: ${errors.length} name(s) published at ${ref} would break.`);
  if (grown.length > 0) console.error(`check-story-urls: ${grown.length} era file(s) took a new story; it goes in a story file.`);
  if (errors.length > 0 || grown.length > 0) return 1;
  console.log(
    `check-story-urls: ${trees.base.moments.length} stories at ${ref}, ${trees.head.moments.length} now; every id, slug and alias still opens its story.`,
  );
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runMain(main, { name: 'check-story-urls' });
}
