#!/usr/bin/env node
// Writes the captions of the planners' finished pieces, in place, before they become drafts (docs/social/captions.md).
// Opens nothing, approves nothing, posts nothing. Runs in .github/workflows/social-format-planner.yml, job `words`.
//
//   node scripts/social/captions/cli.mjs --dir <pieces> --ids '["a","b"]' --look   only says whether a caption is needed
//   node scripts/social/captions/cli.mjs --dir <pieces> --ids '["a","b"]'          writes them
// `--dir` holds `<id>/item.json`, or `<id>.json` for a reel. Writes to GITHUB_OUTPUT: `needed`; `ids`, the pieces that
// may become drafts now; `waiting`, those that may not yet; `calls`, after every call, for the artifact that counts them.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { runMain } from '../../lib/cli.mjs';
import { isMain } from '../../lib/is-main.mjs';
import { recentPostedOpeners } from '../check-drafts.mjs';
import { carouselFactIssues } from '../lib/carousel-facts.mjs';
import { isCarouselItem } from '../lib/carousel-item.mjs';
import { draftBranches, draftItem, madeByRuns, readItems, runGh } from '../lib/piece-memory.mjs';
import { loadArchive } from '../links/stories.mjs';
import { fromBranch } from '../formats/history.mjs';
import { briefOf, needsCaption } from './brief.mjs';
import { MAX_CALLS_PER_DAY, WRITER_MODEL, budgetOf, unwritten, withCaption, writeCaption } from './write.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const WORKFLOW = 'social-format-planner.yml';
/** The artifact a run leaves for every lot of calls: `caption-calls.<attempt>.<n>`. Its name is the count. */
export const CALLS_PREFIX = 'caption-calls.';
const DAY_MS = 86_400_000;
const RECENT_DAYS = 60;
const DRAFT_DAYS = 14;

const callsIn = (names) => names.reduce((sum, name) => {
  const n = /^caption-calls\.\d+\.(\d+)$/.exec(name)?.[1];
  if (!n) throw new Error(`cannot read the count in "${name}"`);
  return sum + Number(n);
}, 0);

/**
 * Calls the runs that started on this day used, also those still running and earlier attempts of this very run. The
 * workflow lets one job at a time write. Throws when GitHub does not say: nobody calls without a count.
 */
export const callsToday = ({ today, repo, gh = runGh }) =>
  callsIn(madeByRuns({ workflow: WORKFLOW, prefix: CALLS_PREFIX, repo, days: 0, now: Date.parse(today), running: true, gh }).filter(({ date }) => date === today).map(({ name }) => name));

/** Captions of the last weeks, newest first: what went out, what waits in the queue, and the open or closed drafts of the planners. */
export function recentCaptions({ items, branches, readDraft, now }) {
  const since = (days) => now - days * DAY_MS;
  const when = (data) => Date.parse(data.postedAt ?? data.scheduledAt);
  const kept = Object.values(items).flat().map(({ data }) => data).filter((data) => typeof data.body === 'string' && data.mediaKind !== 'story' && when(data) >= since(RECENT_DAYS));
  const known = new Set(kept.map((data) => data.reelId ?? data.pieceId));
  const drafts = branches.filter(({ date }) => Date.parse(date) >= since(DRAFT_DAYS)).flatMap((pr) => {
    const named = fromBranch(pr);
    if (!named || named.kind === 'story' || known.has(named.id)) return [];
    return readDraft({ number: pr.number, id: named.id }) ?? [];
  });
  return [...new Set([...drafts, ...kept].sort((a, b) => when(b) - when(a)).map(({ body }) => body))];
}

const fileOf = (dir, id) => [path.join(dir, id, 'item.json'), path.join(dir, `${id}.json`)].find(existsSync);

/**
 * Writes the caption of every piece that needs one. `{ ready, waiting }`: the ids that may go on, and `{ id, why }` of
 * the others. One piece's trouble never stops the next; a story passes as it is.
 */
export async function writeAll({ dir, ids, budget, recent, log = console.log, checkFor = () => undefined, brief = briefOf, ...rest }) {
  const ready = [];
  const waiting = [];
  const said = [...(recent ?? [])];
  for (const id of ids) {
    const file = fileOf(dir, id);
    const item = JSON.parse(readFileSync(file, 'utf8'));
    if (!needsCaption(item) || !unwritten(item)) {
      ready.push(id);
      continue;
    }
    const answer = !recent
      ? { status: 'waits', why: 'today\'s calls or the recent captions could not be read', calls: 0 }
      : await brief(item, rest).then((b) => writeCaption(b, { ...rest, budget, recent: said, check: checkFor(item), name: id })).catch((err) => ({ status: 'waits', why: err.message, calls: 0 }));
    if (answer.status !== 'ok') {
      waiting.push({ id, why: answer.why });
      log(`WAITS ${id}: ${answer.why}`);
      continue;
    }
    writeFileSync(file, `${JSON.stringify(withCaption(item, answer, { model: rest.model }), null, 2)}\n`);
    said.unshift(answer.body);
    ready.push(id);
    log(`wrote ${id} in ${answer.calls} ${answer.calls === 1 ? 'call' : 'calls'}, on "${answer.quote}":\n${answer.body.replace(/^/gm, '    ')}`);
  }
  return { ready, waiting };
}

/** A carousel's caption meets its facts again when it is opened, so it is held to them here, while it can still be changed. */
const carouselCheck = (archive) => (item) => (isCarouselItem(item) ? async (body) => carouselFactIssues({ ...item, body }, archive) : undefined);

async function main() {
  const { values } = parseArgs({ options: { dir: { type: 'string' }, ids: { type: 'string' }, look: { type: 'boolean', default: false } } });
  if (!values.dir || !values.ids) throw new Error('usage: cli.mjs --dir <pieces> --ids <json list> [--look]');
  const dir = path.resolve(values.dir);
  const ids = JSON.parse(values.ids);
  const tell = (name, value) => process.env.GITHUB_OUTPUT && appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
  if (values.look) {
    const needed = ids.some((id) => { const item = JSON.parse(readFileSync(fileOf(dir, id), 'utf8')); return needsCaption(item) && Boolean(unwritten(item)); });
    console.log(needed ? 'A caption has to be written.' : 'Nothing here needs a caption.');
    tell('needed', needed);
    return 0;
  }
  const now = Date.now();
  const repo = process.env.GITHUB_REPOSITORY;
  const items = readItems(ROOT);
  let budget = budgetOf(MAX_CALLS_PER_DAY);
  let recent = null;
  try {
    budget = budgetOf(callsToday({ today: new Date(now).toISOString().slice(0, 10), repo }));
    recent = recentCaptions({ items, branches: draftBranches(), now, readDraft: (draft) => draftItem({ ...draft, repo }) });
  } catch (err) {
    console.error(`no caption is written in this run: ${err.message}`);
  }
  const archive = await loadArchive();
  const { ready, waiting } = await writeAll({
    dir, ids, budget, recent, archive, model: WRITER_MODEL, now, posted: items.posted.map(({ data }) => data), openers: await recentPostedOpeners(), checkFor: carouselCheck(archive),
    onCall: () => tell('calls', budget.used),
  });
  tell('ids', JSON.stringify(ready));
  tell('waiting', waiting.map(({ id }) => id).join(' '));
  console.log(`${budget.used} calls, ${budget.left()} left today; ${ready.length} may go on, ${waiting.length} wait`);
  return 0;
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'write-captions' });
