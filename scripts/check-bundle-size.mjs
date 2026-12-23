// Bundle-size gate (R7, Fable 5.1 architecture review): fail CI if the
// production client bundle for apps/web grows past a threshold, so a
// regression is caught at the PR instead of discovered live on
// longlivets.com. This is detection only — no auto-remediation.
//
// Measures apps/web/.next/static (everything the browser actually
// downloads: JS chunks, CSS) plus apps/web/public/fonts (the self-hosted
// fonts, which next/font used to place under .next/static/media) after
// `npm run build --workspace @swift2/web`. Excludes .next/server and
// .next/cache, which never ship to a client.
//
// It also holds every page but the reader to a budget of its own
// (scripts/lib/route-js.mjs): the total cannot see reader code leaking onto
// the search landing pages, because the reader needs those bytes anyway.
//
//   npm run check:budget:bundle
import { statSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMain } from './lib/cli.mjs';
import { measureRoutes, READER_ROUTE, ROUTE_JS_BUDGET_BYTES, routesOverBudget } from './lib/route-js.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const nextDir = join(here, '..', 'apps', 'web', '.next');
const staticDir = join(nextDir, 'static');
const fontsDir = join(here, '..', 'apps', 'web', 'public', 'fonts');

// Threshold rationale (2026-09-04, R7): the current apps/web/.next/static
// output is ~4.9 MB. 8 MB gives ~60% headroom for organic growth (new
// eras/routes/icons) while still catching a real regression — e.g. an
// accidentally-unsplit dependency or a duplicated data blob landing in the
// client bundle. Not a hard product requirement, just a trip-wire; raise it
// deliberately (with a comment here) if legitimate growth needs more room.
const BUDGET_BYTES = 8 * 1024 * 1024; // 8 MB

function dirSizeBytes(dir) {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      total += dirSizeBytes(full);
    } else if (entry.isFile()) {
      total += statSync(full).size;
    }
  }
  return total;
}

function main() {
  let bytes;
  try {
    bytes = dirSizeBytes(staticDir) + dirSizeBytes(fontsDir);
  } catch (err) {
    if (err.code === 'ENOENT') {
      console.error(
        `✗ ${staticDir} not found — run "npm run build --workspace @swift2/web" before this check.`,
      );
      return 1;
    }
    throw err;
  }

  const mb = (v) => `${(v / (1024 * 1024)).toFixed(2)} MB`;
  console.log(
    `apps/web client bundle (.next/static + public/fonts): ${mb(bytes)} / ${mb(BUDGET_BYTES)} budget`,
  );

  if (bytes > BUDGET_BYTES) {
    console.error(`✗ OVER bundle-size budget by ${mb(bytes - BUDGET_BYTES)}`);
    return 1;
  }
  console.log('✓ within bundle-size budget');

  // A missing or unreadable manifest throws: this half has no skip path.
  const kb = (v) => `${(v / 1024).toFixed(0)} KB`;
  const routes = measureRoutes(nextDir);
  const over = routesOverBudget(routes);
  for (const r of routes) {
    const limit = r.route === READER_ROUTE ? 'the reader, no page budget' : `${kb(ROUTE_JS_BUDGET_BYTES)} budget`;
    console.log(`  ${over.includes(r) ? '✗' : '✓'} ${r.route}: ${kb(r.bytes)} of its own client JS (${limit})`);
  }
  if (over.length > 0) {
    console.error(
      `✗ ${over.length} page(s) over the per-page budget. A page other than the reader loads only what its own ` +
        'client components import: look for a new import of a package barrel (@swift2/ui, @swift2/content, ' +
        '@swift2/experience) in the root layout, the footer or the page, and import the one file instead.',
    );
    return 1;
  }
  console.log('✓ every page within its own budget');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  runMain(main, { name: 'check-bundle-size' });
}
