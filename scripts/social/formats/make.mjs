#!/usr/bin/env node
// Makes the stories for tomorrow and the day after, and once a week a carousel: chooses, draws, checks with
// the real draft check, and puts each piece with its pictures into a folder. Opens nothing, posts nothing.
//
//   node scripts/social/formats/make.mjs --out <dir> [--rehearse] [--today 2026-12-14]
//   node scripts/social/formats/make.mjs --due   only says whether anything is due; needs no browser
//   --rehearse: for a person to look at. Ignores the calendar of the carousel, the owner's plan and the
//   list of allowed kinds, and fails when nothing was made. Needs `gh`, Playwright and `npm run sync:content`.
import { copyFile, mkdir, rm, writeFile } from 'node:fs/promises';
import { appendFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { runMain } from '../../lib/cli.mjs';
import { isMain } from '../../lib/is-main.mjs';
import { buildCarousel } from '../carousel/build.mjs';
import { checkCarouselDraft, checkStoryDraft, isWarningFinding, recentPostedOpeners } from '../check-drafts.mjs';
import { PLANNER, mayOpen } from '../lib/made-by.mjs';
import { endOf } from '../lib/story-item.mjs';
import { lateStory } from '../lib/story-lead.mjs';
import { loadStrategyParams } from '../lib/strategy-params.mjs';
import { readLedger } from '../planner/ledger.mjs';
import { addDays } from '../planner/plan.mjs';
import { buildStory } from '../story/build.mjs';
import { carouselBriefs, loadPool, storyBriefs } from './choose.mjs';
import { draftBranches, fromItem, historyOf, readItems } from './history.mjs';
import { CAROUSEL_WEEKDAY, DAYS_AHEAD, roomFor } from './week.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
/** Ways tried for one place before it stays empty. */
export const MAX_TRIES = 5;

/** Builds a brief, puts its files where they belong under `root` and runs the draft check on them. Throws with the findings. */
async function tryBrief(kind, brief, { root, archive, items, openers, params, now, render }) {
  const build = (b) => (kind === 'story' ? buildStory : buildCarousel)(b, { archive, ...(render ? { render } : {}) });
  const plain = { ...brief, ...(brief.facts ? { facts: brief.facts.map(({ story }) => ({ story })) } : { note: undefined }) };
  const { item: made, pictures } = await build(brief).catch((err) => {
    if (!/do not fit/.test(err.message)) throw err;
    return build(plain); // the headlines alone
  });
  const item = { ...made, madeBy: PLANNER };
  const files = item.media.map((media) => path.join('apps', 'web', 'public', media));
  for (const [i, file] of files.entries()) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), pictures[i]);
  }
  const target = { file: path.join(root, 'social', 'queue', `${item.pieceId}.json`), data: item };
  const check = kind === 'story' ? checkStoryDraft : checkCarouselDraft;
  const findings = (await check(target, { allQueue: items.queue, allPosted: items.posted, allFailed: items.failed, openerContext: openers, params, now, root, archive })).filter((f) => !isWarningFinding(f));
  if (!findings.length) return { item, files };
  for (const file of files) await rm(path.join(root, file), { force: true });
  throw new Error(findings.join(' | '));
}

/** Other captions of a theme are tried between the next themes: a story that does not fit stays so, a caption need not. */
const withCaptions = (briefs) => briefs.flatMap(({ captions, ...brief }, i) => captions.map((body, n) => ({ at: i * 2 + n * 3, brief: { ...brief, body } }))).sort((a, b) => a.at - b.at).map(({ brief }) => brief);

/**
 * The places to fill, `{ kind, place, briefs() }`. The briefs of a place are asked for when its turn comes, so the
 * second day knows what the first one took. Nothing is drawn here, so this also answers whether a browser is needed.
 */
export function placesDue({ today, now, rehearse = false, params, history, pool, log = console.log }) {
  const ctx = { ...pool, history, params };
  const opens = (kind) => rehearse || mayOpen(kind, params) || (log(`no ${kind}: the owner's plan or media.allowedKinds does not allow it yet`), false);
  const inTime = (day, kind) => !lateStory({ mediaKind: 'story', expiresAt: endOf(day, kind) }, now);
  const stories = !opens('story') ? [] : DAYS_AHEAD.map((n) => addDays(today, n)).map((day) => ({ kind: 'story', place: day, briefs: () => storyBriefs(day, ctx).filter((b) => inTime(day, b.kind)) }));
  const thursday = Array.from({ length: 7 }, (_, i) => addDays(today, i + 1)).find((d) => new Date(d).getUTCDay() === CAROUSEL_WEEKDAY);
  const due = rehearse || (DAYS_AHEAD.some((n) => addDays(today, n) === thursday) && roomFor('carousel', thursday, history, params) > 0);
  const carousel = { kind: 'carousel', place: thursday, briefs: () => {
    const { briefs, skipped } = carouselBriefs(thursday, ctx);
    for (const { theme, why } of skipped) log(`left out the theme ${theme}: ${why}`);
    return withCaptions(briefs);
  } };
  return [...stories, ...(due && opens('carousel') ? [carousel] : [])];
}

/** Makes what is due and copies each piece to `out/<id>/`. Returns `{ made, dropped }`. */
export async function makeDue({ root, out, items, openers = [], render, ...plan }) {
  const { rehearse = false, params, history, pool, now, log = console.log } = plan;
  const rules = rehearse ? { ...params, media: { ...params.media, allowedKinds: [...params.media.allowedKinds, 'carousel', 'story'] } } : params;
  const made = [];
  const dropped = [];
  for (const { kind, place, briefs } of placesDue(plan)) {
    const ways = briefs().slice(0, MAX_TRIES);
    if (!ways.length) log(`no ${kind} for ${place}: there is one, the week is full or kept for a better day, it is too late, or nothing fits`);
    for (const brief of ways) {
      const name = brief.pieceId ?? brief.story ?? brief.eras.join(' or ');
      try {
        const { item, files } = await tryBrief(kind, brief, { root, archive: pool.archive, items, openers, params: rules, now, render });
        const dir = path.join(out, item.pieceId);
        await mkdir(dir, { recursive: true });
        for (const file of files) await copyFile(path.join(root, file), path.join(dir, path.basename(file)));
        await writeFile(path.join(dir, 'item.json'), `${JSON.stringify(item, null, 2)}\n`);
        made.push(item);
        history.pieces.push(fromItem(item));
        log(`made ${item.pieceId} for ${place}: ${name}`);
        break;
      } catch (err) {
        // The machine's fault and no story's: the next one would meet the same.
        if (/browserType\.launch|Executable doesn't exist/.test(err.message)) throw err;
        dropped.push({ place, name, why: err.message });
        log(`dropped ${name} for ${place}: ${err.message}`);
      }
    }
  }
  return { made, dropped };
}

async function main() {
  const { values } = parseArgs({ options: { out: { type: 'string' }, due: { type: 'boolean', default: false }, rehearse: { type: 'boolean', default: false }, today: { type: 'string' } } });
  const now = values.today ? Date.parse(`${values.today}T09:00:00Z`) : Date.now();
  if (Number.isNaN(now)) throw new Error(`--today wants a day like 2026-12-14, not "${values.today}"`);
  const items = readItems(ROOT);
  const history = historyOf({ items, branches: draftBranches(), reels: readLedger() });
  const plan = { today: new Date(now).toISOString().slice(0, 10), now, rehearse: values.rehearse, params: loadStrategyParams(ROOT), history, pool: await loadPool() };
  const tell = (name, value) => process.env.GITHUB_OUTPUT && appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
  if (values.due) {
    const due = placesDue(plan).filter(({ briefs }) => briefs().length);
    console.log(due.length ? `due: ${due.map(({ kind, place }) => `${kind} for ${place}`).join(', ')}` : 'nothing is due');
    tell('due', due.length > 0);
    return 0;
  }
  if (!values.out) throw new Error('--out <dir> is required');
  const { made, dropped } = await makeDue({ root: ROOT, out: path.resolve(values.out), items, openers: await recentPostedOpeners(), ...plan });
  tell('ids', JSON.stringify(made.map((i) => i.pieceId)));
  console.log(`${made.length} made, ${dropped.length} dropped`);
  return made.length === 0 && (values.rehearse || dropped.length > 0) ? 1 : 0;
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'format-planner' });
