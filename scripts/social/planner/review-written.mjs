// Prints the hand-written scripts that are out of use, each with the seal to set once someone has read it against its
// source again. Apart from written.mjs, so that whoever needs only its checks does not load the planner's material:
//   node scripts/social/planner/review-written.mjs
import { isMain } from '../../lib/is-main.mjs';
import { loadMaterial } from './material.mjs';
import { reviewScripts } from './written.mjs';

if (isMain(import.meta.url, process.argv[1])) {
  const out = reviewScripts(await loadMaterial()).filter(({ findings }) => findings.length);
  for (const { id, findings, seal } of out) console.log(`${id}\n  ${findings.join('\n  ')}\n  seal now: ${seal}`);
  console.log(`${out.length} scripts are out of use`);
}
