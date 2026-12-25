// Reads the committed files the sponsor tools stand on. Nothing here goes to the network, and
// nothing under social/metrics/groups is opened: those counts belong to another lane.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const HERE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SNAPSHOT_FILE = /^\d{4}-\d{2}-\d{2}\.json$/;

export function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function names(dir, withFileTypes = false) {
  try {
    return readdirSync(dir, { withFileTypes }).sort((a, b) => (a.name ?? a).localeCompare(b.name ?? b));
  } catch {
    return [];
  }
}

/** Every `*.json` under `dir`, parsed, in name order; a file that does not parse is skipped. */
function jsonTree(dir) {
  return names(dir, true).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return jsonTree(p);
    return e.name.endsWith('.json') ? [readJson(p)].filter(Boolean) : [];
  });
}

/** The daily follower snapshots, the per-post records and the posted items of one checkout. */
export function readCommitted(root = ROOT) {
  const metrics = path.join(root, 'social', 'metrics');
  return {
    snapshots: names(metrics).filter((f) => SNAPSHOT_FILE.test(f)).map((f) => readJson(path.join(metrics, f))).filter(Boolean),
    postMetrics: jsonTree(path.join(metrics, 'posts')),
    posted: names(path.join(root, 'social', 'posted')).filter((f) => f.endsWith('.json')).map((f) => readJson(path.join(root, 'social', 'posted', f))).filter(Boolean),
  };
}

export const readPrograms = () => readJson(path.join(HERE, 'programs.json'));
export const readProperty = () => readJson(path.join(HERE, 'property.json'));
