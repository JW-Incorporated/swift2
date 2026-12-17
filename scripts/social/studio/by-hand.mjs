// The way in for a reel made by hand (lib/owner-only-reels.mjs). It opens only for a render started with
// --by-hand, which the planner never does, and only for the stories, chapters and words written out there.
import { OWNER_ONLY_REELS } from '../lib/owner-only-reels.mjs';
import { trusted, rumorMark } from './standing.mjs';

/** What the studio knows of this reel's exception, or null. */
export const exceptionFor = (id) =>
  Object.hasOwn(OWNER_ONLY_REELS, id) ? OWNER_ONLY_REELS[id] : null;

export const lineOf = ({ lines }) => lines.join(' ').replaceAll('*', '');

/** What a reel may not say of a chapter that has not ended. */
export const AS_IF_ENDED = /\b(?:forever|always|ended|ends? there|finished|for good|over|the end of it|last one)\b/i;

/** Scenes a hand-made reel may use: a card of a listed story and a listed chapter, nothing that roams. */
const SCENES = new Set(['story-card', 'chapter', 'chapter-rows']);

/** Where a timeline is not, word for word, the reel the exception was written for. */
export function byHandFindings(reel) {
  const allowed = exceptionFor(reel.id);
  const found = [];
  const tune = ({ track, seed }) => [track, seed ?? 'as written'].join(', ');
  if (tune(reel) !== tune(allowed)) found.push(`plays ${tune(reel)}, not ${tune(allowed)}`);
  for (const [name, options] of Object.entries(reel.scenes)) {
    if (!SCENES.has(options.scene)) found.push(`scene "${name}" is a ${options.scene}`);
    if (options.item !== undefined && !Object.hasOwn(allowed.stories, options.item))
      found.push(`scene "${name}" shows ${options.item}`);
    if (options.picture !== undefined && !(allowed.pictures?.[options.item] ?? []).includes(options.picture))
      found.push(`scene "${name}" shows the photo ${options.picture}`);
    if (
      options.chapter !== undefined &&
      !(allowed.opens ?? allowed.chapters).includes(options.chapter)
    )
      found.push(`scene "${name}" opens ${options.chapter}`);
    if (options.first !== undefined && !allowed.chapters.includes(options.first))
      found.push(`scene "${name}" stops at ${options.first}`);
    if (options.scene === 'chapter-rows' && options.from !== allowed.rows)
      found.push(`scene "${name}" lists the chapters from ${options.from}`);
  }
  for (const { claims = [] } of reel.text)
    for (const { chapter } of claims)
      if (chapter !== undefined && !allowed.chapters.includes(chapter))
        found.push(`a claim names ${chapter}`);
  // What is said of her private life is counted from the chapters of the site, and from nothing the timeline brings along.
  for (const item of reel.text) {
    const line = lineOf(item);
    if (!allowed.lifted.includes(line)) continue;
    if (!item.claims?.length && !allowed.bare.includes(line))
      found.push(`"${line}" has no claim behind it`);
    for (const { says, story, fact, count } of item.claims ?? [])
      if (!fact && !count && !Object.hasOwn(allowed.stories, story))
        found.push(`"${says}" has no proof`);
  }
  const said = reel.text.map(lineOf);
  if (JSON.stringify(said) !== JSON.stringify(allowed.texts))
    found.push('its words are not the ones written out for it');
  return found.map((why) => `the exception for "${reel.id}" does not cover it: ${why}`);
}

/**
 * The archive as this reel may read it: the one phrase taken out of the one record. Every rule still reads the
 * rest, so anything else that is wrong with a story, or is added to it later, stops the film. A chapter the site
 * gives no established source for has those of the exception as well, and `name` is the one name the films may show, or a list of them.
 */
export function excusedArchive(id, archive) {
  const { stories: phrases, sources = {}, name } = exceptionFor(id);
  const stories = new Map(archive.stories);
  for (const [item, phrase] of Object.entries(phrases)) {
    const story = stories.get(item);
    if (phrase && story)
      stories.set(item, {
        ...story,
        body: [story.body ?? []].flat().map((part) => part.replace(phrase, '')),
      });
  }
  const chapters = new Map(archive.chapters);
  for (const [key, theirs] of Object.entries(sources)) {
    const chapter = chapters.get(key);
    if (chapter && !chapter.sources?.some(trusted))
      chapters.set(key, { ...chapter, sources: [...(chapter.sources ?? []), ...theirs] });
  }
  return { ...archive, stories, chapters, name };
}

/** Why a chapter of "Blank Spaces" may not be shown as fact, or null. With `open`, one that has not ended may be: its length is counted to the day. */
export function chapterFault(chapter, { open = false } = {}) {
  if (!chapter) return 'is not a chapter in the archive';
  if (!chapter.end && !open) return 'has not ended';
  if (!chapter.sources?.some(trusted)) return 'has no official or established source';
  const mark = rumorMark(`${chapter.note} · ${chapter.context ?? ''}`);
  return mark ? `says "${mark[0]}"` : null;
}
