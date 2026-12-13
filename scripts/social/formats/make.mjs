#!/usr/bin/env node
// Makes the stories for tomorrow and the day after, and once a week a carousel: chooses, draws, checks with
// the real draft check, and puts each piece with its pictures into a folder. Opens nothing, posts nothing.
//
//   node scripts/social/formats/make.mjs --out <dir> [--rehearse] [--today 2026-12-14]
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
import { PLANNER } from '../lib/made-by.mjs';
import { REEL_PLAN_ACCEPTED } from '../lib/reel-policy.mjs';
import { STORY_HOURS, endOf } from '../lib/story-item.mjs';
import { lateStory } from '../lib/story-lead.mjs';
import { PARAMS } from '../lib/strategy-params.mjs';
import { readLedger } from '../planner/ledger.mjs';
import { addDays } from '../planner/plan.mjs';
import { buildStory } from '../story/build.mjs';
import { carouselBriefs, loadPool, storyBriefs } from './choose.mjs';
import { draftBranches, historyOf, readItems } from './history.mjs';
import { CAROUSEL_WEEKDAY, DAYS_AHEAD, roomFor } from './week.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
/** Ways tried for one place before it stays empty. */
export const MAX_TRIES = 5;

/** May a piece of this kind become a draft? Until the owner accepts the plan nobody could approve it. */
export const mayOpen = (kind, params) => REEL_PLAN_ACCEPTED && params.media.allowedKinds.includes(kind);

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

/** Makes what is due. `ctx` = `{ root, out, today, now, rehearse, params, history, items, openers, pool, render }`. Returns `{ made, dropped, skipped }`. */
export async function makeDue({ root, out, today, now, rehearse = false, params, history, items, openers = [], pool, render, log = console.log }) {
  const shownKinds = { ...params, media: { ...params.media, allowedKinds: [...params.media.allowedKinds, 'carousel', 'story'] } };
  const rules = rehearse ? shownKinds : params;
  const ctx = { ...pool, history, params };
  const result = { made: [], dropped: [], skipped: [] };
  const fill = async (kind, place, briefs) => {
    for (const brief of briefs.slice(0, MAX_TRIES)) {
      const name = brief.pieceId ?? brief.story ?? brief.eras.join(' or ');
      try {
        const { item, files } = await tryBrief(kind, brief, { root, archive: pool.archive, items, openers, params: rules, now, render });
        const dir = path.join(out, item.pieceId);
        for (const file of files) {
          await mkdir(dir, { recursive: true });
          await copyFile(path.join(root, file), path.join(dir, path.basename(file)));
        }
        await writeFile(path.join(dir, 'item.json'), `${JSON.stringify(item, null, 2)}\n`);
        result.made.push(item);
        log(`made ${item.pieceId} for ${place}: ${name}`);
        return;
      } catch (err) {
        // The machine's fault and no story's: the next one would meet the same.
        if (/browserType\.launch|Executable doesn't exist/.test(err.message)) throw err;
        result.dropped.push({ place, name, why: err.message });
        log(`dropped ${name} for ${place}: ${err.message}`);
      }
    }
  };
  const opens = (kind) => rehearse || mayOpen(kind, params) || (log(`no ${kind}: the owner's plan or media.allowedKinds does not allow it yet`), false);

  if (opens('story')) {
    for (const day of DAYS_AHEAD.map((n) => addDays(today, n))) {
      const inTime = (kind) => !lateStory({ mediaKind: 'story', expiresAt: endOf(day, kind) }, now);
      const briefs = storyBriefs(day, ctx).filter((b) => Object.hasOwn(STORY_HOURS, b.kind) && inTime(b.kind));
      if (!briefs.length) log(`no story for ${day}: it has one, the week is full or kept for a better day, or it is too late`);
      await fill('story', day, briefs);
      // So that the second day knows the first.
      const last = result.made.at(-1);
      if (last?.pieceId === `story-${day}`) history.pieces.push({ kind: 'story', id: last.pieceId, date: day, counts: true, stories: last.sources, ...(last.slides[0].otherEraId ? { pair: [last.slides[0].eraId, last.slides[0].otherEraId] } : {}) });
    }
  }
  const thursday = Array.from({ length: 7 }, (_, i) => addDays(today, i + 1)).find((d) => new Date(d).getUTCDay() === CAROUSEL_WEEKDAY);
  if (opens('carousel') && (rehearse || (DAYS_AHEAD.some((n) => addDays(today, n) === thursday) && roomFor('carousel', thursday, history, params) > 0))) {
    const { briefs, skipped } = carouselBriefs(thursday, ctx);
    result.skipped = skipped;
    for (const { theme, why } of skipped) log(`left out the theme ${theme}: ${why}`);
    await fill('carousel', thursday, briefs.flatMap(({ captions, ...brief }) => captions.map((body) => ({ ...brief, body }))).sort((a, b) => order(briefs, a) - order(briefs, b)));
  }
  return result;
}
/** Another caption of the same theme is tried before the next theme, but only twice: a story that does not fit stays so. */
const order = (briefs, b) => { const i = briefs.findIndex((x) => x.pieceId === b.pieceId); return i * 2 + briefs[i].captions.indexOf(b.body) * 1.5; };

async function main() {
  const { values } = parseArgs({ options: { out: { type: 'string' }, rehearse: { type: 'boolean', default: false }, today: { type: 'string' } } });
  if (!values.out) throw new Error('--out <dir> is required');
  const now = values.today ? Date.parse(`${values.today}T09:00:00Z`) : Date.now();
  if (Number.isNaN(now)) throw new Error(`--today wants a day like 2026-12-14, not "${values.today}"`);
  const items = readItems(ROOT);
  const history = historyOf({ items, branches: draftBranches(), reels: readLedger() });
  const { made, dropped } = await makeDue({ root: ROOT, out: path.resolve(values.out), today: new Date(now).toISOString().slice(0, 10), now, rehearse: values.rehearse, params: PARAMS, history, items, openers: await recentPostedOpeners(), pool: await loadPool() });
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `ids=${JSON.stringify(made.map((i) => i.pieceId))}\n`);
  console.log(`${made.length} made, ${dropped.length} dropped`);
  return made.length === 0 && (values.rehearse || dropped.length > 0) ? 1 : 0;
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'format-planner' });
