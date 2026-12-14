// The renderer's flags, checked before anything starts.
import path from 'node:path';
import { siteOrigin } from './vocabulary.mjs';

const FLAGS = [
  'reel',
  'out-dir',
  'as',
  'cache-dir',
  'refilm',
  'proof',
  'workers',
  'base-url',
  'by-hand',
];

export function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 2) {
    const name = argv[i].slice(2);
    if (!argv[i].startsWith('--') || argv[i + 1] === undefined)
      throw new Error(`expected --name value, got ${argv.slice(i).join(' ')}`);
    if (!FLAGS.includes(name)) throw new Error(`unknown flag --${name}`);
    out[name] = argv[i + 1];
  }
  if (!(out.reel || out['by-hand']) || !out['out-dir'])
    throw new Error('--reel <file.json> or --by-hand <id>, and --out-dir <dir>, are required');
  if (out.refilm && !out['cache-dir'])
    throw new Error('--refilm only means something with --cache-dir');
  const whole = (name, fallback, low, high) => {
    const value = Number(out[name] ?? fallback);
    if (!Number.isInteger(value) || value < low || value > high)
      throw new Error(`--${name} must be a whole number from ${low} to ${high}`);
    return value;
  };
  return {
    reelFile: out.reel && path.resolve(out.reel),
    outDir: path.resolve(out['out-dir']),
    as: out.as,
    cacheDir: out['cache-dir'] ? path.resolve(out['cache-dir']) : undefined,
    refilm: out.refilm ? out.refilm.split(',') : [],
    proof: whole('proof', 0, 0, 10),
    workers: whole('workers', 2, 1, 4),
    baseUrl: siteOrigin(out['base-url']),
    byHand: out['by-hand'],
  };
}
