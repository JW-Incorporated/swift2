#!/usr/bin/env node
// Writes the captions of the planners' finished pieces, in place, before they become drafts (docs/social/captions.md).
// Opens nothing, approves nothing, posts nothing. Runs in .github/workflows/social-format-planner.yml, job `words`.
//
//   node scripts/social/captions/cli.mjs --dir <pieces> --ids '["a","b"]' --look   only says whether a caption is needed
//   node scripts/social/captions/cli.mjs --dir <pieces> --ids '["a","b"]'          writes them
// `--dir` holds `<id>/item.json`, or `<id>.json` for a reel. Writes to GITHUB_OUTPUT: `needed`; `ids`, the pieces that
// may become drafts now; `waiting`, those that may not yet; `calls`, before every call, for the artifact that counts them.
// Whatever goes wrong here, a piece without a caption goes on: only captions wait.
import { createHash } from 'node:crypto';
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
import { resultsText } from '../lib/piece-results.mjs';
import { loadArchive } from '../links/stories.mjs';
import { briefOf, needsCaption } from './brief.mjs';
import { recentCaptions } from './recent.mjs';
import { MAX_CALLS_PER_DAY, WRITER_MODEL, budgetOf, unwritten, withCaption, writeCaption } from './write.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const WORKFLOW = 'social-format-planner.yml';
/** The artifact a run leaves for its calls: `caption-calls.<attempt>.<calls>.<marks>`. Its name says it all. */
export const CALLS_PREFIX = 'caption-calls.';
/** A piece in that name: short, because a name has an end, and the same in every run. */
export const markOf = (id) => createHash('sha256').update(id).digest('hex').slice(0, 8);
/** The part of the name that this run knows: how often it asked, and for which pieces the model answered. */
export const callsName = (calls, marks) => [calls, [...marks].join('_')].filter((part) => part !== '').join('.');

/**
 * `{ calls, tried }`: the calls that the runs which started on this day used, also those still running and earlier
 * attempts of this very run, and the marks of the pieces they were for. The workflow lets one job at a time write.
 * Throws when GitHub does not say: nobody calls without a count.
 */
export function callsToday({ today, repo, gh = runGh }) {
  const tried = new Set();
  let calls = 0;
  for (const { name, date } of madeByRuns({ workflow: WORKFLOW, prefix: CALLS_PREFIX, repo, days: 0, now: Date.parse(today), running: true, gh })) {
    if (date !== today) continue;
    const [, n, marks] = /^caption-calls\.\d+\.(\d+)(?:\.([0-9a-f_]+))?$/.exec(name) ?? [];
    if (!n) throw new Error(`cannot read the count in "${name}"`);
    calls += Number(n);
    for (const mark of marks?.split('_') ?? []) tried.add(mark);
  }
  return { calls, tried };
}

const fileOf = (dir, id) => [path.join(dir, id, 'item.json'), path.join(dir, `${id}.json`)].find(existsSync);
const readPiece = (dir, id) => JSON.parse(readFileSync(fileOf(dir, id), 'utf8'));

/**
 * Writes the caption of every piece that needs one. `{ ready, waiting }`: the ids that may go on, and `{ id, why }` of
 * the others. One piece's trouble never stops the next; a story passes as it is. `blocked` is the reason when nothing
 * may be written at all, `tried` the marks of the pieces that had their tries today.
 */
export async function writeAll({ dir, ids, budget, recent = [], tried = new Set(), blocked = null, log = console.log, checkFor = () => undefined, brief = briefOf, onAnswer = () => {}, ...rest }) {
  const ready = [];
  const waiting = [];
  const said = [...recent];
  const write = async (id) => {
    const item = readPiece(dir, id);
    if (!needsCaption(item) || !unwritten(item)) return null;
    if (blocked) throw new Error(blocked);
    if (tried.has(markOf(id))) throw new Error('it had its tries today; the next ones are tomorrow');
    const answer = await writeCaption(await brief(item, rest), { ...rest, budget, recent: said, check: checkFor(item), name: id, onAnswer: () => onAnswer(id) });
    if (answer.status !== 'ok') throw new Error(answer.why);
    writeFileSync(fileOf(dir, id), `${JSON.stringify(withCaption(item, answer, { model: rest.model }), null, 2)}\n`);
    said.unshift(answer.body);
    return answer;
  };
  for (const id of ids) {
    try {
      const answer = await write(id);
      ready.push(id);
      if (answer) log(`wrote ${id} in ${answer.calls} ${answer.calls === 1 ? 'call' : 'calls'}, on "${answer.from}":\n${answer.body.replace(/^/gm, '    ')}`);
    } catch (err) {
      waiting.push({ id, why: err.message });
      log(`WAITS ${id}: ${err.message}`);
    }
  }
  return { ready, waiting };
}

/** A carousel's caption meets its facts again when it is opened, so it is held to them here, while it can still be changed. */
const carouselCheck = (archive) => (item) => (isCarouselItem(item) ? async (body) => carouselFactIssues({ ...item, body }, archive) : undefined);

/** Everything a caption is written with. Throws when any of it cannot be read. */
async function gather(now) {
  const repo = process.env.GITHUB_REPOSITORY;
  const items = readItems(ROOT);
  const { calls, tried } = callsToday({ today: new Date(now).toISOString().slice(0, 10), repo });
  const archive = await loadArchive();
  return {
    tried, archive, budget: budgetOf(calls), checkFor: carouselCheck(archive), posted: items.posted.map(({ data }) => data), openers: await recentPostedOpeners(),
    recent: recentCaptions({ items, branches: draftBranches(), now, readDraft: (draft) => draftItem({ ...draft, repo }) }),
    // Last week's best and worst pieces with their numbers, from the files growth-snapshot.yml commits; '' when there is nothing to compare.
    results: resultsText(ROOT, now),
  };
}

/** The run: without its surroundings every caption waits, and the pieces that need none still go on. */
export async function run({ dir, ids, now = Date.now(), tell, gatherAll = gather, log = console.log, ...rest }) {
  const marks = new Set();
  let used;
  try {
    used = await gatherAll(now);
  } catch (err) {
    used = { budget: budgetOf(MAX_CALLS_PER_DAY), blocked: `no caption is written in this run: ${err.message}` };
  }
  const { budget } = used;
  const count = () => tell('calls', callsName(budget.used, marks));
  const { ready, waiting } = await writeAll({ model: WRITER_MODEL, ...used, ...rest, dir, ids, now, log, onCall: count, onAnswer: (id) => { marks.add(markOf(id)); count(); } });
  tell('ids', JSON.stringify(ready));
  tell('waiting', waiting.map(({ id }) => id).join(' '));
  log(`${budget.used} calls, ${budget.left()} left today; ${ready.length} may go on, ${waiting.length} wait`);
  return { ready, waiting };
}

async function main() {
  const { values } = parseArgs({ options: { dir: { type: 'string' }, ids: { type: 'string' }, look: { type: 'boolean', default: false } } });
  if (!values.dir || !values.ids) throw new Error('usage: cli.mjs --dir <pieces> --ids <json list> [--look]');
  const dir = path.resolve(values.dir);
  const ids = JSON.parse(values.ids);
  const tell = (name, value) => process.env.GITHUB_OUTPUT && appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
  if (values.look) {
    const needed = ids.some((id) => { try { const item = readPiece(dir, id); return needsCaption(item) && Boolean(unwritten(item)); } catch { return false; } });
    console.log(needed ? 'A caption has to be written.' : 'Nothing here needs a caption.');
    tell('needed', needed);
    return 0;
  }
  await run({ dir, ids, tell });
  return 0;
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'write-captions' });
