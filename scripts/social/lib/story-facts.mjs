// May these words be on a story (docs/social/stories.md)? Every word is fixed or copied:
//   day    a story of the archive that happened on this very day of an earlier year
//   nudge  the opening words of a post of ours from the last two days
//   pick   a fixed question and the names of two eras
// Runs when the still is built, in the draft gates, and right before it is sent.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { plain } from '../links/text.mjs';
import { altOf, ERA_NAMES, factSlideIssues } from './carousel-facts.mjs';
import { isWholeSentences } from './carousel-words.mjs';
import { hasOwnLane, isReelItem } from './reel-item.mjs';
import { itemIdFromBody } from './site-item-reference.mjs';
import { dayOf, isStoryItem } from './story-item.mjs';

export const PICK_LINES = ['Which era are you in today?', 'Which one gets the next listen?', 'You can only keep one on repeat', 'Which era would you relive?', 'One has to win'];
export const PICK_NOTE = 'Reply with your pick';
export const NUDGE_NOTE = 'Tap our name up top to see it.';
export const NUDGE_HOURS = 48;

/** Posted records by file name, and what was taken down by hand. An unreadable folder throws. */
export function readPosted(root) {
  const dir = path.join(root, 'social', 'posted');
  const handled = path.join(root, 'social', 'withdrawn-handled.json');
  return {
    records: new Map(readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => [f, JSON.parse(readFileSync(path.join(dir, f), 'utf8'))])),
    handled: existsSync(handled) ? JSON.parse(readFileSync(handled, 'utf8')) : {},
  };
}

export const storyAlt = (slide) => altOf({ ...slide, title: [slide.label, slide.title, slide.options?.join(' or ')].filter(Boolean).join('. ') });
/** The archive stories a post told. Live news is not in the archive and cannot be looked up. */
export const toldIn = (record) => (Array.isArray(record.sources) ? record.sources : [itemIdFromBody(record.body)]).filter((id) => /^vault-/.test(id ?? ''));
/** A post on our page that a story can point to: not a story itself. */
export const isNudgeable = (record) => record.platform === 'instagram' && !isStoryItem(record) && (record.mediaKind === 'photo' || isReelItem(record) || hasOwnLane(record));
/** Where else the post can be seen. A nudge on a page without the post would send people nowhere. */
export const isOnFacebook = (file, record, records) => Boolean(record.facebookPostId) || records.has(file.replace(/--instagram\.json$/, '--facebook.json')) && file.endsWith('--instagram.json');

/** The lines of a caption without emoji, link, tag and credit lines. */
export const captionLines = (body) => String(body ?? '').split(/\n+/).filter((l) => !/https?:|longlivets\.com|link in bio|📷|📸|^\s*#/iu.test(l)).map((l) => plain(l.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]/gu, ''))).filter(Boolean);
const opens = (title, line = '') => isWholeSentences(title, line) || (line.startsWith(`${title} `) && /[!?]$/.test(title));

const RULES = {
  day(slide, { item, byId }) {
    const story = byId.get(slide.story);
    if (!story) return [`the story ${slide.story} is not in the archive (withdrawn, or a wrong id)`];
    const { year, month, day } = story.date ?? {};
    const [y, m, d] = dayOf(item).split('-').map(Number);
    return [...factSlideIssues(slide, story), ...(month === m && day === d && year < y ? [] : [`the story did not happen on this day of an earlier year`])];
  },
  nudge(slide, { item, byId, records, handled }) {
    const record = records.get(slide.post);
    if (!record || !isNudgeable(record)) return [`there is no posted Instagram post ${slide.post}`];
    const age = (Date.parse(item.scheduledAt) - Date.parse(record.postedAt)) / 3_600_000;
    return [
      ...(Object.hasOwn(handled, slide.post) ? ['the post was taken down'] : []),
      ...(age >= 0 && age <= NUDGE_HOURS ? [] : [`the post must be at most ${NUDGE_HOURS} hours old`]),
      ...(opens(slide.title, captionLines(record.body)[0]) ? [] : ['the words must open the caption of the post, up to the end of a sentence']),
      ...(item.targets.includes('facebook') && !isOnFacebook(slide.post, record, records) ? ['the post is not on the Facebook Page'] : []),
      ...toldIn(record).filter((id) => !byId.has(id)).map((id) => `the post tells ${id}, which was withdrawn`),
    ];
  },
  pick(slide) {
    const names = [slide.eraId, slide.otherEraId].map((id) => ERA_NAMES.get(id));
    const ok = names.every(Boolean) && names[0] !== names[1] && JSON.stringify(slide.options) === JSON.stringify(names);
    return ok && PICK_LINES.includes(slide.title) ? [] : ['a question of PICK_LINES and the names of two different eras'];
  },
};
const NOTES = { nudge: NUDGE_NOTE, pick: PICK_NOTE };

/** The sources a still must carry, so that a withdrawn story leads to it. */
export const sourcesOf = (slide, records) => (slide.kind === 'day' ? [slide.story] : slide.kind === 'nudge' ? toldIn(records.get(slide.post) ?? {}) : []);

/** What is wrong with the words of a sound item; `[]` when all stand. `posted` = `readPosted(root)`. */
export function storyIssues(item, { archive, posted }) {
  const slide = item.slides[0];
  const issues = RULES[slide.kind](slide, { item, byId: new Map(archive.map((s) => [s.id, s])), ...posted });
  if (!ERA_NAMES.has(slide.eraId)) issues.push(`there is no era "${slide.eraId}"`);
  if (NOTES[slide.kind] && slide.note !== NOTES[slide.kind]) issues.push(`the note must read "${NOTES[slide.kind]}"`);
  if (item.altText[0] !== storyAlt(slide)) issues.push('the alt text must be the text derived from the still');
  if (JSON.stringify(item.sources) !== JSON.stringify(sourcesOf(slide, posted.records))) issues.push('sources: must be the archive stories the still rests on');
  return issues;
}
