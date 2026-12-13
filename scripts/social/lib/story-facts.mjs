// May these words be on a story (docs/social/stories.md)? Every word is fixed or copied:
//   day    a story of the archive that happened on this very day of an earlier year
//   pick   a fixed question, plain or naming a song or thing of both (lib/story-picks.mjs), and the names of two eras
// Runs when the still is built, in the draft gates, and right before it is sent.
import { altOf, ERA_NAMES, factSlideIssues } from './carousel-facts.mjs';
import { dayOf, sentences } from './story-item.mjs';
import { questionsFor } from './story-picks.mjs';

export const PICK_LINES = ['Which era are you in today?', 'Which one gets the next listen?', 'You can only keep one on repeat', 'Which era would you relive?', 'One has to win'];
export const PICK_NOTE = 'Reply with your pick';

export const storyAlt = (slide) => altOf({ ...slide, title: sentences([slide.label, slide.title, slide.options?.join(' or ')]) });
/** The sources a still must carry, so that a withdrawn story leads to it. */
export const sourcesOf = (slide) => (slide.kind === 'day' ? [slide.story] : []);

const RULES = {
  day(slide, item, archive) {
    const story = archive.find((s) => s.id === slide.story);
    if (!story) return [`the story ${slide.story} is not in the archive (withdrawn, or a wrong id)`];
    const { year, month, day } = story.date ?? {};
    const [y, m, d] = dayOf(item).split('-').map(Number);
    return [...factSlideIssues(slide, story), ...(month === m && day === d && year < y ? [] : ['the story did not happen on this day of an earlier year'])];
  },
  pick(slide) {
    const names = [slide.eraId, slide.otherEraId].map((id) => ERA_NAMES.get(id));
    const ok = names.every(Boolean) && names[0] !== names[1] && JSON.stringify(slide.options) === JSON.stringify(names);
    const known = PICK_LINES.includes(slide.title) || questionsFor([slide.eraId, slide.otherEraId]).includes(slide.title);
    return ok && known && slide.note === PICK_NOTE ? [] : [`a question of PICK_LINES or questionsFor, the names of two different eras and the note "${PICK_NOTE}"`];
  },
};

/** What is wrong with the words of a sound item; `[]` when all stand. */
export function storyIssues(item, { archive }) {
  const slide = item.slides[0];
  const issues = RULES[slide.kind](slide, item, archive);
  if (item.altText[0] !== storyAlt(slide)) issues.push('the alt text must be the text derived from the still');
  if (JSON.stringify(item.sources) !== JSON.stringify(sourcesOf(slide))) issues.push('sources: must be the archive stories the still rests on');
  return issues;
}
