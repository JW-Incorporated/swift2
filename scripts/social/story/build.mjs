#!/usr/bin/env node
// Makes one daily story: checks its words, draws the still, returns its queue item.
// Posts nothing and writes nothing into social/queue/.
//
//   node scripts/social/story/build.mjs <brief.json> --out <folder> [--public <apps/web/public>]
//
// The planner calls `buildStory`. Needs Playwright's Chromium.
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runMain } from '../../lib/cli.mjs';
import { SEED_ROOT } from '../../lib/seed-moments.mjs';
import { buildFromFile, renderSlides } from '../carousel/build.mjs';
import { ERA_NAMES } from '../lib/carousel-facts.mjs';
import { dateLabel } from '../links/text.mjs';
import { loadArchive } from '../links/stories.mjs';
import { captionLines, isNudgeable, isOnFacebook, NUDGE_NOTE, PICK_NOTE, readPosted, sourcesOf, storyAlt, storyIssues } from '../lib/story-facts.mjs';
import { dayOf, endOfDay, storyId, storyPath, storyWords, STORY_KIND, STORY_LABELS, STORY_SIZE, STORY_TEXT_AREA, validateStoryItem } from '../lib/story-item.mjs';
import { storyPage } from './page.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const draw = (slides) => renderSlides(slides, { size: STORY_SIZE, page: storyPage, area: STORY_TEXT_AREA });

/** The words of each kind, out of the brief and the place they are copied from. */
const SLIDE = {
  day({ story: id, title, note }, { stories }) {
    const story = stories.get(id);
    if (!story?.date) throw new Error(`no usable story ${id}`);
    const told = note === true ? story.lead : note;
    return { eraId: story.eraId, story: id, kicker: dateLabel(story), title: title ?? story.title, ...(told ? { note: told } : {}) };
  },
  nudge({ post, title, eraId = 'tloas', scheduledAt }, { records }) {
    const newest = [...records].filter(([, r]) => isNudgeable(r) && Date.parse(r.postedAt) <= Date.parse(scheduledAt)).sort(([, a], [, b]) => Date.parse(b.postedAt) - Date.parse(a.postedAt))[0]?.[0];
    const file = post ?? newest;
    return { eraId, post: file, title: title ?? captionLines(records.get(file)?.body)[0], note: NUDGE_NOTE };
  },
  pick: ({ eras: [a, b], title }) => ({ eraId: a, otherEraId: b, title, options: [ERA_NAMES.get(a), ERA_NAMES.get(b)], note: PICK_NOTE }),
};

/**
 * `brief` = { kind, scheduledAt, targets?, campaign?, why?, critique? } and
 *   day:   { story, title?, note? }   `note: true` = the whole summary
 *   nudge: { post?, title?, eraId? }  without `post` the newest one, with its first line
 *   pick:  { eras: [a, b], title }
 * Returns `{ item, pictures }`: the queue item (no approval, no judge) and its one JPEG.
 */
export async function buildStory(brief, { archive, posted = readPosted(ROOT), render = draw } = {}) {
  archive ??= await loadArchive(SEED_ROOT);
  if (!Object.hasOwn(SLIDE, brief.kind)) throw new Error(`unknown kind of story "${brief.kind}"`);
  const slide = { kind: brief.kind, label: STORY_LABELS[brief.kind], ...SLIDE[brief.kind](brief, { stories: new Map(archive.map((s) => [s.id, s])), ...posted }) };
  const day = dayOf(brief);
  const onPage = slide.kind !== 'nudge' || isOnFacebook(slide.post ?? '', posted.records.get(slide.post) ?? {}, posted.records);
  const draft = {
    mediaKind: STORY_KIND, pieceId: storyId(day), targets: brief.targets ?? ['instagram', ...(onPage ? ['facebook'] : [])], timing: 'dated', scheduledAt: brief.scheduledAt, expiresAt: endOfDay(day),
    body: storyWords(slide), ...Object.fromEntries(['campaign', 'why', 'critique'].filter((k) => brief[k]).map((k) => [k, brief[k]])),
    media: [storyPath(storyId(day))], altText: [storyAlt(slide)], slides: [slide], sources: sourcesOf(slide, posted.records),
  };
  const untrue = storyIssues(draft, { archive, posted });
  if (untrue.length) throw new Error(`${draft.pieceId}: ${untrue.join('; ')}`);
  const pictures = await render([slide]);
  const item = { ...draft, slides: [{ ...slide, sha256: createHash('sha256').update(pictures[0]).digest('hex'), bytes: pictures[0].length }] };
  const findings = validateStoryItem(item);
  if (findings.length) throw new Error(`${draft.pieceId}: ${findings.join(' ')}`);
  return { item, pictures };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) runMain(() => buildFromFile(buildStory), { name: 'build-story' });
