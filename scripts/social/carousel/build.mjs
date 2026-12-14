#!/usr/bin/env node
// Makes one carousel: checks its words, draws its slides, returns its queue item.
// Posts nothing and writes nothing into social/queue/.
//
//   node scripts/social/carousel/build.mjs <brief.json> --out <folder> [--public <apps/web/public>]
//
// The weekly planner calls `buildCarousel`. Needs Playwright's Chromium.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { runMain } from '../../lib/cli.mjs';
import { SEED_ROOT } from '../../lib/seed-moments.mjs';
import { altOf, carouselFactIssues, END_NOTE } from '../lib/carousel-facts.mjs';
import { CAROUSEL_KIND, CAROUSEL_SIZE, factSlides, slidePath, validateCarouselItem } from '../lib/carousel-item.mjs';
import { dateLabel } from '../links/text.mjs';
import { loadArchive } from '../links/stories.mjs';
import { fitType, pageFor } from './page.mjs';

/** Draws every slide. Throws when words do not fit: a slide is never cut off. */
export async function renderSlides(slides, { size = CAROUSEL_SIZE, page: draw = pageFor, area = {} } = {}) {
  const { chromium } = await import('playwright');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: size });
    const pictures = [];
    for (const index of slides.keys()) {
      await page.setContent(draw(slides, index), { waitUntil: 'load' });
      await page.evaluate(() => globalThis.document.fonts.ready);
      const bad = await page.evaluate(fitType, area);
      if (bad.length) throw new Error(`slide ${index + 1}: the words do not fit: ${bad.join(' | ')}`);
      pictures.push(await page.screenshot({ type: 'jpeg', quality: 90 }));
    }
    return pictures;
  } finally {
    await browser.close();
  }
}

/**
 * `brief` = { pieceId, cover: { title, note? }, facts: [{ story, title?, note?, big? }],
 * end: { title, note? }, claims?: [{ word, quotes }], body, scheduledAt, timing?, expiresAt?, targets?, campaign?, why?, critique? }.
 * A fact's `title` is the story's headline unless given; `note: true` means its whole summary.
 * Returns `{ item, pictures }`: the queue item (no approval, no judge) and one JPEG per `item.media`.
 */
export async function buildCarousel(brief, { archive, render = renderSlides } = {}) {
  const stories = new Map((archive ??= await loadArchive(SEED_ROOT)).map((s) => [s.id, s]));
  const facts = brief.facts.map(({ story: id, title, note, big }) => {
    const story = stories.get(id);
    if (!story?.date) throw new Error(`no usable story ${id}`);
    const told = note === true ? story.lead : note;
    return { kind: 'fact', eraId: story.eraId, story: id, kicker: dateLabel(story), title: title ?? story.title, ...(told ? { note: told } : {}), ...(big ? { big } : {}) };
  });
  const words = [{ kind: 'cover', eraId: facts[0].eraId, ...brief.cover }, ...facts, { kind: 'end', eraId: facts.at(-1).eraId, note: END_NOTE, ...brief.end }];
  const draft = {
    mediaKind: CAROUSEL_KIND, pieceId: brief.pieceId, targets: brief.targets ?? ['instagram', 'facebook'], timing: brief.timing ?? 'evergreen',
    scheduledAt: brief.scheduledAt, ...(brief.expiresAt ? { expiresAt: brief.expiresAt } : {}), body: brief.body,
    ...Object.fromEntries(['campaign', 'why', 'critique', 'claims'].filter((k) => brief[k]).map((k) => [k, brief[k]])),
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

/** The command line of this script and of story/build.mjs. */
export async function buildFromFile(build) {
  const [file, ...args] = process.argv.slice(2);
  const valueOf = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  const out = valueOf('--out');
  if (!file || file.startsWith('--') || !out) throw new Error('usage: build.mjs <brief.json> --out <folder> [--public <apps/web/public>]');
  const { item, pictures } = await build(JSON.parse(await readFile(file, 'utf8')));
  await mkdir(out, { recursive: true });
  await writeFile(path.join(out, `${item.pieceId}.json`), `${JSON.stringify(item, null, 2)}\n`);
  for (const [i, picture] of pictures.entries()) {
    const to = valueOf('--public') ? path.join(valueOf('--public'), item.media[i]) : path.join(out, `${item.pieceId}-${i + 1}.jpg`);
    await mkdir(path.dirname(to), { recursive: true });
    await writeFile(to, picture);
  }
  console.log(`${item.pieceId}: ${pictures.length} picture(s) in ${out}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) runMain(() => buildFromFile(buildCarousel), { name: 'build-carousel' });
