// What one page of apps/web makes a browser download beyond the framework: the client chunks its
// own entries load (root layout, the page, the error boundaries). Read from the manifest Next
// writes per route at build time, `.next/server/app/<route>/page_client-reference-manifest.js`.
//
// Why it is measured (2026-12-23): the root layout's client code imported three package barrels
// (`@swift2/ui`, `@swift2/content`, `@swift2/experience`), so every page, the 840 search landing
// pages included, shipped the reader's baked data and all of zod: 337 KB of the 368 KB a story
// page loaded, on pages whose only client code is the footer and a video poster. The total-size
// gate could not see it, because the reader at `/` needs those bytes anyway.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';

export const ROUTE_MANIFEST = 'page_client-reference-manifest.js';

/** The reader. It loads the whole vault by design; the total budget in check-bundle-size covers it. */
export const READER_ROUTE = '/page';

/**
 * Every other page: about 50-95 KB today (a story page is 64 KB). 150 KB leaves room for a real
 * feature and still fails on a barrel import, which costs 125 KB or more at once. Raise it on
 * purpose, with the measurement, never to make a regression pass.
 */
export const ROUTE_JS_BUDGET_BYTES = 150 * 1024;

/** The route's key (`/story/[slug]/page`) and its entry chunk files, from the manifest's source. */
export function parseRouteManifest(source) {
  const sandbox = {};
  sandbox.globalThis = sandbox;
  vm.runInNewContext(source, sandbox, { timeout: 1000 });
  const entries = Object.entries(sandbox.__RSC_MANIFEST ?? {});
  const [route, manifest] = entries[0] ?? [];
  const lists = manifest?.entryJSFiles ? Object.values(manifest.entryJSFiles) : [];
  if (entries.length !== 1 || lists.length === 0 || !lists.every(Array.isArray)) {
    throw new Error('not a client-reference manifest this check can read (no entryJSFiles)');
  }
  return { route, files: [...new Set(lists.flat())].sort() };
}

function* manifestFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) yield* manifestFiles(full);
    else if (entry.name === ROUTE_MANIFEST) yield full;
  }
}

/** `[{ route, bytes, files }]` for every page route of a finished build, largest first. */
export function measureRoutes(nextDir) {
  const routes = [];
  for (const file of manifestFiles(join(nextDir, 'server', 'app'))) {
    const { route, files } = parseRouteManifest(readFileSync(file, 'utf8'));
    const bytes = files.reduce((sum, chunk) => sum + statSync(join(nextDir, chunk)).size, 0);
    routes.push({ route, bytes, files });
  }
  return routes.sort((a, b) => b.bytes - a.bytes);
}

/** The routes over budget. The reader is exempt; a build with no page routes at all is an error. */
export function routesOverBudget(routes, budget = ROUTE_JS_BUDGET_BYTES) {
  if (routes.filter((r) => r.route !== READER_ROUTE).length === 0) {
    throw new Error('no page routes found in the build output: the check would pass on nothing');
  }
  return routes.filter((r) => r.route !== READER_ROUTE && r.bytes > budget);
}
