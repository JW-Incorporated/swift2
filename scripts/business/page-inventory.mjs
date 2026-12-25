// Prints how many pages of each type the seed could honestly support:
//   node scripts/business/page-inventory.mjs [--json]
// Read-only and offline: it imports the seed files and counts rows that clear
// the floors in lib/page-inventory.mjs, and leaves held or ruled-out page types
// out of the total. Spec: docs/specs/2026-12-24-ads.md.
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { loadEraFiles, SEED_ROOT } from '../lib/seed-moments.mjs';
import { inventoryMarkdown, pageInventory } from './lib/page-inventory.mjs';

/** Every row under `key` in the default exports of one seed folder. */
async function loadRows(seedRoot, dir, key) {
  const folder = path.join(seedRoot, dir);
  const rows = [];
  for (const name of readdirSync(folder).sort()) {
    if (!name.endsWith('.mjs') || name.startsWith('_')) continue;
    const data = (await import(pathToFileURL(path.join(folder, name)).href)).default;
    rows.push(...(data?.[key] ?? []));
  }
  return rows;
}

export async function loadSeed(seedRoot = SEED_ROOT) {
  const eraFiles = await loadEraFiles(seedRoot);
  return {
    moments: eraFiles.flatMap((file) => file.items),
    tracks: await loadRows(seedRoot, 'tracks', 'tracks'),
    videos: await loadRows(seedRoot, 'videos', 'videos'),
    releases: await loadRows(seedRoot, 'releases', 'releases'),
    theories: await loadRows(seedRoot, 'theories', 'theories'),
    tours: await loadRows(seedRoot, 'tours', 'tours'),
  };
}

export async function main({ argv = process.argv.slice(2), log = console.log } = {}) {
  const inventory = pageInventory(await loadSeed());
  log(argv.includes('--json') ? JSON.stringify(inventory, null, 2) : inventoryMarkdown(inventory));
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runMain(() => main(), { name: 'page-inventory' });
}
