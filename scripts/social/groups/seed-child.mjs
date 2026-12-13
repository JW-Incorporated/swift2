// Runs in a process of its own, started by ./seed-away.mjs with node's permission model on. It
// evaluates the archive files of the folder in argv[2] and prints their data as JSON. Each file
// gets an empty world: no process, no fetch, no import but of files in that folder.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const { stdout, argv } = process;
const root = argv[2];
// This node version cannot refuse the network by a flag. The files never see this world, and should
// one get hold of it after all, the ways out are gone from it as well.
for (const name of ['process', 'fetch', 'WebSocket', 'EventSource', 'XMLHttpRequest']) delete globalThis[name];

async function dataOf(file) {
  const context = vm.createContext(vm.constants.DONT_CONTEXTIFY, { codeGeneration: { strings: false, wasm: false } });
  const modules = new Map();
  const moduleOf = (wanted, from) => {
    const target = path.resolve(path.dirname(from), wanted);
    if (!/^\.{1,2}\//.test(wanted) || !target.startsWith(root + path.sep)) throw new Error(`${path.relative(root, from)} may not import "${wanted}"`);
    if (!modules.has(target)) modules.set(target, new vm.SourceTextModule(readFileSync(target, 'utf8'), { identifier: target, context }));
    return modules.get(target);
  };
  // The JSON is made inside, so only a text ever comes out of there.
  const entry = new vm.SourceTextModule(`import data from ${JSON.stringify(`./${path.basename(file)}`)};export default JSON.stringify(data);`, { identifier: `${file}#`, context });
  await entry.link((wanted, from) => moduleOf(wanted, from.identifier));
  await entry.evaluate({ timeout: 10_000 });
  const text = entry.namespace.default;
  if (typeof text !== 'string') throw new Error(`${path.relative(root, file)} gives no data`);
  return text;
}

const listed = (folder) => readdirSync(path.join(root, folder)).filter((name) => name.endsWith('.mjs') && !name.startsWith('_')).map((name) => `${folder}/${name}`);
const parts = [];
for (const name of [...listed('content'), ...listed('videos'), 'story-ledger.mjs']) parts.push(`${JSON.stringify(name)}:${await dataOf(path.join(root, name))}`);
stdout.write(`{${parts.join(',')}}`);
