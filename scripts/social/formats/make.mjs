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
import { buildDayMath } from '../daymath/build.mjs';
import { checkCarouselDraft, checkStoryDraft, isWarningFinding, recentPostedOpeners } from '../check-drafts.mjs';
import { DAY_MATH } from '../lib/day-math.mjs';
import { PLANNER, mayOpen } from '../lib/made-by.mjs';
import { loadStrategyParams } from '../lib/strategy-params.mjs';
import { readMemory } from '../planner/memory.mjs';
import { addDays, weekOf } from '../planner/plan.mjs';
import { buildStory } from '../story/build.mjs';
import { carouselBriefs, loadPool, storyBriefs } from './choose.mjs';
import { dayMathBriefs, dayMathOn, sinceOn } from './daymath.mjs';
import { fromItem, readHistory } from './history.mjs';
import { CAROUSEL_WEEKDAYS, DAYS_AHEAD, opensInTime, roomFor, tooLate, weekday } from './week.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
/** Ways tried for one place before it stays empty. */
export const MAX_TRIES = 5;

/** A Day Math piece is a carousel with a count (docs/social/day-math.md): its own builder, the carousel's checks. */
const BUILDERS = { story: buildStory, carousel: buildCarousel, [DAY_MATH]: buildDayMath };

/** Builds a brief, puts its files where they belong under `root` and runs the draft check on them. Throws with the findings. */
async function tryBrief(kind, brief, { root, archive, items, openers, params, now, render }) {
  const build = (b) => BUILDERS[kind](b, { archive, ...(render ? { render } : {}) });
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
 * The places to fill, `{ kind, place, briefs(), missed() }`; `missed`: there was something to tell, but it is too late for its approval. The briefs of a place are asked for when its turn comes, so the
 * second day knows what the first one took. Nothing is drawn here, so this also answers whether a browser is needed.
 */
export function placesDue({ today, now, rehearse = false, params, history, pool, env = process.env, log = console.log }) {
  const ctx = { ...pool, history, params };
  const opens = (kind) => rehearse || mayOpen(kind, params, env) || (log(`no ${kind}: its switch, media.allowedKinds or the owner's plan does not allow it yet`), false);
  const inTime = (briefs) => briefs.filter(({ until }) => rehearse || opensInTime(until, now));
  const late = (briefs) => !rehearse && briefs.length > 0 && briefs.every(({ until }) => tooLate(until, now));
  const ahead = (n) => Array.from({ length: n }, (_, i) => addDays(today, i + 1));
  // A rehearsal is to look at: the next two days that have a story, however far off.
  const storyDays = rehearse ? ahead(7).filter((day) => storyBriefs(day, ctx).length).slice(0, 2) : ahead(DAYS_AHEAD);
  const stories = !opens('story') ? [] : storyDays.map((day) => ({ kind: 'story', place: day, briefs: () => inTime(storyBriefs(day, ctx)), missed: () => late(storyBriefs(day, ctx)) }));
  const days = ahead(rehearse ? 7 : DAYS_AHEAD).filter((d) => CAROUSEL_WEEKDAYS.includes(weekday(d)));
  // One draft a week, also when it was refused: the owner's no is no order for another one.
  // A Day Math piece is a carousel for the poster and none for this place: it leaves the place free (daymath.mjs, `roomForDayMath`).
  const free = (day) => {
    const own = { pieces: history.pieces.filter((p) => p.theme !== DAY_MATH) };
    return roomFor('carousel', day, own, params) > 0 && !own.pieces.some((p) => p.kind === 'carousel' && weekOf(p.date) === weekOf(day));
  };
  const carousels = !days.length || !opens('carousel') ? [] : (rehearse ? days.slice(0, 1) : days).map((day) => ({ kind: 'carousel', place: day, briefs: () => {
    if (!rehearse && !free(day)) return [];
    const { briefs, skipped } = carouselBriefs(day, ctx);
    const open = inTime(briefs);
    if (open.length) for (const { theme, why } of skipped) log(`left out the theme ${theme}: ${why}`);
    return withCaptions(open);
  }, missed: () => weekday(day) === CAROUSEL_WEEKDAYS.at(-1) && free(day) && late(carouselBriefs(day, ctx).briefs) }));
  // Day Math: its own switch on top of the carousel's. A rehearsal shows the next milestone of the coming month, or else two linked stories.
  const counted = (day) => dayMathBriefs(day, ctx, { alone: rehearse });
  const mathDays = rehearse ? [ahead(30).find((day) => sinceOn(day, ctx).length) ?? ahead(1)[0]] : dayMathOn(env) && mayOpen('carousel', params, env) ? ahead(DAYS_AHEAD) : [];
  const maths = mathDays.map((day) => ({ kind: DAY_MATH, place: day, briefs: () => inTime(counted(day)), missed: () => false }));
  return [...stories, ...carousels, ...maths];
}

/**
 * What a run leaves for the watchdog, as the name of an artifact: which kinds may be opened, and how many themes could
 * be a carousel today, and `missed` when something was lost because the run came too late. Only a run that reached this point leaves it, so a skipped one never looks alive.
 */
export const STATE_PREFIX = 'formats-state.';
export const stateName = ({ today, params, history, pool, env = process.env }, places = []) =>
  `${STATE_PREFIX}${['story', 'carousel'].map((kind) => `${kind}-${mayOpen(kind, params, env) ? 'on' : 'off'}`).join('.')}${places.some(({ missed }) => missed()) ? '.missed' : ''}.themes-${carouselBriefs(today, { ...pool, history, params }).briefs.length}`;

/** Makes what is due and copies each piece to `out/<id>/`. Returns `{ made, dropped, empty }`; `empty` = places where every try failed. */
export async function makeDue({ root, out, items, openers = [], render, ...plan }) {
  const { rehearse = false, params, history, pool, now, log = console.log } = plan;
  const rules = rehearse ? { ...params, media: { ...params.media, allowedKinds: [...params.media.allowedKinds, 'carousel', 'story'] } } : params;
  const made = [];
  const dropped = [];
  const empty = [];
  for (const { kind, place, briefs } of placesDue(plan)) {
    const before = made.length;
    const ways = briefs().slice(0, MAX_TRIES);
    if (!ways.length) log(`no ${kind} for ${place}: there is one, the week is full, it is too early or too late, or nothing is good enough`);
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
    if (ways.length && made.length === before) empty.push(`${kind} for ${place}`);
  }
  return { made, dropped, empty };
}

async function main() {
  const { values } = parseArgs({ options: { out: { type: 'string' }, due: { type: 'boolean', default: false }, rehearse: { type: 'boolean', default: false }, today: { type: 'string' } } });
  const now = values.today ? Date.parse(`${values.today}T09:00:00Z`) : Date.now();
  if (Number.isNaN(now)) throw new Error(`--today wants a day like 2026-12-14, not "${values.today}"`);
  const today = new Date(now).toISOString().slice(0, 10);
  const { items, history } = readHistory({ root: ROOT, today, reels: readMemory({ root: ROOT, today }).entries });
  const plan = { today, now, rehearse: values.rehearse, params: loadStrategyParams(ROOT), history, pool: await loadPool() };
  const tell = (name, value) => process.env.GITHUB_OUTPUT && appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
  if (values.due) {
    const places = placesDue(plan);
    const due = places.filter(({ briefs }) => briefs().length);
    console.log(due.length ? `due: ${due.map(({ kind, place }) => `${kind} for ${place}`).join(', ')}` : 'nothing is due');
    tell('due', due.length > 0);
    for (const { kind, place } of places.filter(({ missed }) => missed())) console.log(`lost: the ${kind} for ${place}, this run came too late for its approval`);
    tell('state', stateName(plan, places));
    return 0;
  }
  if (!values.out) throw new Error('--out <dir> is required');
  const { made, dropped, empty } = await makeDue({ root: ROOT, out: path.resolve(values.out), items, openers: await recentPostedOpeners(), ...plan });
  tell('ids', JSON.stringify(made.map((i) => i.pieceId)));
  console.log(`${made.length} made, ${dropped.length} dropped`);
  // The finished pieces go on. The run is red all the same, or nobody would hear that a place stays empty every day.
  if (empty.length) console.error(`stayed empty although there was something to tell: ${empty.join(', ')}`);
  return empty.length || (values.rehearse && !made.length) ? 1 : 0;
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'format-planner' });
