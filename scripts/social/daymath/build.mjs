#!/usr/bin/env node
// Makes one Day Math piece (docs/social/day-math.md): counts the days, checks every word, draws the slides,
// returns its queue item. It is a carousel for the poster, with one slide no other carousel has: the count.
// Posts nothing and writes nothing into social/queue/.
//
//   node scripts/social/daymath/build.mjs <brief.json> --out <folder> [--public <apps/web/public>]
//   node scripts/social/daymath/build.mjs --day 2027-01-06 --out <folder>   what the planner would choose for that
//       day with an empty memory, as a rehearsal: `<pieceId>.json` and `<pieceId>-<n>.jpg`
//
// The format planner calls `buildDayMath`. Needs Playwright's Chromium, and `npm run sync:content` for `--day`.
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { runMain } from '../../lib/cli.mjs';
import { SEED_ROOT } from '../../lib/seed-moments.mjs';
import { buildFromFile, renderSlides } from '../carousel/build.mjs';
import { END_LINES, END_NOTE, altOf, carouselFactIssues } from '../lib/carousel-facts.mjs';
import { CAROUSEL_KIND, factSlides, slidePath, validateCarouselItem } from '../lib/carousel-item.mjs';
import { COUNT_KIND, DAY_MATH_LABEL, countOf } from '../lib/day-math.mjs';
import { dateLabel } from '../links/text.mjs';
import { loadArchive } from '../links/stories.mjs';
import { dayMathPage } from './page.mjs';

const draw = (slides) => renderSlides(slides, { page: dayMathPage });

/**
 * `brief` = { pieceId, facts: [{ story, note? }], body, scheduledAt, expiresAt?, end?: { title }, targets?, campaign?, why? }.
 * One fact counts to the day of `scheduledAt` ("ago today"; the piece is dated and ends with that day), two count
 * from the first to the second ("apart"). `note: true` = the whole summary of the story.
 * Returns `{ item, pictures }`: the queue item (no approval, no judge) and one JPEG per `item.media`.
 */
export async function buildDayMath(brief, { archive, render = draw } = {}) {
  const stories = new Map((archive ??= await loadArchive(SEED_ROOT)).map((s) => [s.id, s]));
  const told = brief.facts.map(({ story: id, note }) => {
    const story = stories.get(id);
    if (!story?.date?.day) throw new Error(`no usable story ${id} with an exact day`);
    const text = note === true ? story.lead : note;
    return { story, slide: { kind: 'fact', eraId: story.eraId, story: id, kicker: dateLabel(story), title: story.title, ...(text ? { note: text } : {}) } };
  });
  const today = told.length === 1;
  const day = brief.scheduledAt.slice(0, 10);
  const count = countOf(told[0].story, today ? day : told[1]?.story);
  if (told.length > 2 || !count) throw new Error(`${brief.pieceId}: a count needs one story and the day it goes out, or two stories, the second one later`);
  const last = told.at(-1).story.eraId;
  const words = [
    { kind: 'cover', eraId: told[0].story.eraId, kicker: DAY_MATH_LABEL, title: count.words.cover },
    ...told.map(({ slide }) => slide),
    { kind: COUNT_KIND, eraId: last, from: count.from, to: count.to, days: count.days, kicker: count.words.kicker, title: count.words.title, note: count.words.note },
    // "These stories" is said of two; one story gets the line alone.
    { kind: 'end', eraId: last, title: brief.end?.title ?? END_LINES.at(-1), ...(today ? {} : { note: END_NOTE }) },
  ];
  const draft = {
    mediaKind: CAROUSEL_KIND, pieceId: brief.pieceId, targets: brief.targets ?? ['instagram', 'facebook'], timing: today ? 'dated' : 'evergreen', scheduledAt: brief.scheduledAt,
    ...(today ? { expiresAt: brief.expiresAt ?? new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString() } : {}), body: brief.body,
    ...Object.fromEntries(['campaign', 'why'].filter((k) => brief[k]).map((k) => [k, brief[k]])),
    media: words.map((_, i) => slidePath(brief.pieceId, i)), altText: words.map(altOf), slides: words,
  };
  draft.sources = factSlides(draft).map((s) => s.story);
  const untrue = carouselFactIssues(draft, archive);
  if (untrue.length) throw new Error(`${brief.pieceId}: ${untrue.join('; ')}`);
  const pictures = await render(words);
  const item = { ...draft, slides: words.map((slide, i) => ({ ...slide, sha256: createHash('sha256').update(pictures[i]).digest('hex'), bytes: pictures[i].length })) };
  const findings = validateCarouselItem(item);
  if (findings.length) throw new Error(`${brief.pieceId}: ${findings.join(' ')}`);
  return { item, pictures };
}

/** A rehearsal for a person to look at: the planner's own choice for `day`, with nothing remembered. */
async function rehearse(day, out) {
  const [{ loadPool }, { dayMathBriefs }] = await Promise.all([import('../formats/choose.mjs'), import('../formats/daymath.mjs')]);
  const pool = await loadPool();
  const [brief] = dayMathBriefs(day, { ...pool, posts: [], history: { pieces: [] }, params: null }, { alone: true });
  if (!brief) throw new Error(`the planner has no Day Math piece for ${day}`);
  const { item, pictures } = await buildDayMath(brief, { archive: pool.archive });
  await mkdir(out, { recursive: true });
  await writeFile(path.join(out, `${item.pieceId}.json`), `${JSON.stringify(item, null, 2)}\n`);
  for (const [i, picture] of pictures.entries()) await writeFile(path.join(out, `${item.pieceId}-${i + 1}.jpg`), picture);
  console.log(`${item.pieceId}: ${pictures.length} picture(s) in ${out}\n${item.slides.map((s, i) => `  ${i + 1}. ${[s.kicker, s.title, s.note].filter(Boolean).join(' | ')}`).join('\n')}\nstand-in caption (a model writes the real one, docs/social/captions.md):\n${item.body.replace(/^/gm, '  ')}`);
}

async function main() {
  const args = process.argv.slice(2);
  const valueOf = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  if (!valueOf('--day')) return buildFromFile(buildDayMath);
  if (!/^\d{4}-\d\d-\d\d$/.test(valueOf('--day')) || !valueOf('--out')) throw new Error('usage: build.mjs --day <2027-01-06> --out <folder>');
  return rehearse(valueOf('--day'), valueOf('--out'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) runMain(main, { name: 'build-day-math' });
