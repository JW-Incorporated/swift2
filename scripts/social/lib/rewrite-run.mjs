// What a rewrite run reads and says around its drafts: the sibling of a pair, the posted history and the opener
// context the voice gates need, the line each draft gets in the PR comment, and the judge's reasons handed to it.
// Moved out of rewrite-drafts.mjs unchanged (2026-12-23), which re-exports what its callers and tests use.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { QUEUE_DIR, readJsonDir, recentInstagramPosted, recentPostedOpeners } from '../check-drafts.mjs';
import { oneLine } from './judge-verdict.mjs';
/** The other-platform draft sharing this draft's non-empty `campaign` among the run's target files, at its current body. */
export function findSibling(file, items) {
  const item = items.get(file);
  if (typeof item?.campaign !== 'string' || item.campaign === '') return undefined;
  for (const [other, data] of items) {
    if (other !== file && data?.campaign === item.campaign && data.platform !== item.platform) return data;
  }
  return undefined;
}

/** social/posted/*.json, for the voice gates' history-dependent rules. Unreadable history degrades to no history, never to a crash. */
export function readPosted(root) {
  try {
    const dir = path.join(root, 'social', 'posted');
    return readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .map((f) => {
        try {
          return JSON.parse(readFileSync(path.join(dir, f), 'utf8'));
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * The history check-drafts' main builds for the opener rules: recent posted
 * openers, recent posted Instagram items, and the queue. Unreadable history
 * degrades to an empty context (the banned-opener rule needs none), never to a crash.
 */
export async function loadOpenerHistory() {
  try {
    const queue = (await readJsonDir(QUEUE_DIR)).map((q) => ({ file: q.file, body: q.data.body }));
    return { recentPosted: await recentPostedOpeners(), recentIg: await recentInstagramPosted(), queue };
  } catch (err) {
    console.warn(`::warning::rewrite-drafts: could not read the opener history (${err?.message ?? err}); checking banned openers only`);
    return { recentPosted: [], recentIg: [], queue: [] };
  }
}

/** Queue entries with this run's target files at their CURRENT body, named by basename like check-drafts names them. */
export function openerContextFor(history, items) {
  const current = new Map(history.queue.map((q) => [q.file, q]));
  for (const [file, data] of items) current.set(path.basename(file), { file: path.basename(file), body: data?.body });
  return [...history.recentPosted, ...current.values()];
}

// `changes` and `reason` can be the model's own words, and this summary can be the last thing in the PR comment:
// kept to one line with no HTML comment, so nothing in them is ever read as the judge's verdict marker (lib/judge-verdict.mjs).
const NOTE_MAX = 500;
export function summaryLine(file, outcome) {
  const note = (text) => oneLine(text, NOTE_MAX);
  if (outcome.status === 'ok') return `- \`${file}\`: rewritten (was below 4 on ${outcome.failed.join(', ')}) — ${note(outcome.changes) || 'no note'}`;
  if (outcome.status === 'skipped') return `- \`${file}\`: not rewritten (${note(outcome.reason)})`;
  return `- \`${file}\`: rewrite DISCARDED, the original caption stands${outcome.counted ? ' and the try counts' : ''} (${note(outcome.reason)})`;
}

/**
 * The judge's reasons by draft, from every --reasons file in order: an earlier pass of this run, or the ones read back
 * from the PR for a draft that was already held (rescue-state.mjs). The last file that names a draft counts for it,
 * whole. An unreadable file costs its reasons, never the rewrite.
 */
export function readReasons(paths, { read = (p) => readFileSync(p, 'utf8'), warn = console.warn } = {}) {
  const byFile = {};
  for (const reasonsPath of paths) {
    try {
      const parsed = JSON.parse(read(reasonsPath));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) Object.assign(byFile, parsed);
    } catch {
      warn(`::warning::rewrite-drafts: could not read the judge reasons in ${path.basename(reasonsPath)}; rewriting from the scores alone`);
    }
  }
  return byFile;
}
