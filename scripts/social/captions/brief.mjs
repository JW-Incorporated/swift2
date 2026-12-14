// What the caption writer is given about a finished piece, and what the gate holds its words to: the text of the
// piece's own stories, the words on screen, and the label and tags that stay code-made (docs/social/captions.md).
import { dateLabel } from '../links/text.mjs';
import { readSources } from '../lib/reel-judge.mjs';
import { isCarouselItem, slideLines } from '../lib/carousel-item.mjs';
import { ERA_NAMES } from '../lib/carousel-facts.mjs';
import { isReelItem } from '../lib/reel-item.mjs';

/** Only these have a caption. The words of a daily story are drawn on it. */
export const needsCaption = (item) => isReelItem(item) || isCarouselItem(item);

/** What a viewer sees, said once for the model. */
const SHOWN = {
  'on-this-day': 'a short film about one story, posted on its anniversary',
  'this-week': 'a short round-up film of this week\'s news',
  'clue-file': 'a short film about one hidden clue and what it turned out to mean',
  'site-cut': 'a quick film of photos and story cards from our fan archive',
  carousel: 'a swipe post, one story per slide',
};
const CUTS = {
  era: 'a quick film about one era: its looks, its page and its stories',
  search: 'a quick film of somebody typing a word into our fan archive, and what it finds',
  theme: 'a quick film that runs through the eras by one theme',
  versus: 'a quick film that sets two eras against each other and asks the viewer to pick',
  web: 'a quick film about clues that turned out to be true',
};

/** "Variety reports" on a card names who reported the story of the next card. */
const outletsOf = (lines) => lines.flatMap((line) => /^(.{2,40}) reports$/.exec(line)?.[1] ?? []);

function yearsAgo(text, day) {
  const [, year, month, date] = /^Date: (\d{4})-(\d\d)-(\d\d)$/m.exec(text) ?? [];
  return `${month}-${date}` === day.slice(5) ? `The film goes out on its anniversary: ${Number(day.slice(0, 4)) - Number(year)} years ago today.` : null;
}

/** Says what is fan-made. After a line about a gown, "this is fan-made" would be about the gown. */
const LABELS = { reel: ['fan-made video', 'a video made by fans', 'unofficial, fan-made video', 'just a fan-made video'], carousel: ['fan-made post', 'a post made by fans', 'unofficial, fan-made post', 'put together by fans', 'just a fan-made post'] };
const TAGS = ['#taylorswift #swifties', '#swiftie #taylorswift', '#taylorswift', '#swifties #taylorswift'];

/** The last line of a caption, made by code and fixed by the piece's name: that fans made it, and the tags. */
export function signOff(item) {
  const turn = [...(item.pieceId ?? item.reelId)].reduce((sum, c) => (sum * 31 + c.codePointAt(0)) % 9973, 7);
  const labels = LABELS[item.mediaKind];
  return `${labels[turn % labels.length]} ${TAGS[turn % TAGS.length]}`;
}

const titleOf = ({ text }) => /^Title: (.+)$/m.exec(text)?.[1] ?? '';
/**
 * What a site cut is about, or null for any other piece: the eras it sets out, and the headlines on its cards in the
 * order they are shown (record.mjs keeps that order in `sources`). Its caption has to touch one of these.
 */
const filmOf = (item, sources) => (item.format === 'site-cut' ? { eras: (item.madeWith?.eras ?? []).map((era) => ERA_NAMES.get(era) ?? era), headlines: sources.map(titleOf).filter(Boolean) } : null);

/**
 * `{ shown, film, screen, sources, outlets, end }`. `sources` are `{ id, text, reported }`. Throws when a story cannot be
 * read: nothing is written about a story nobody can look up.
 */
export async function briefOf(item, { archive, read = readSources } = {}) {
  if (isCarouselItem(item)) {
    const byId = new Map(archive.map((s) => [s.id, s]));
    const sources = item.sources.map((id) => {
      const story = byId.get(id);
      if (!story?.date || story.hold) throw new Error(`the story ${id} may not be used`);
      return { id, text: [`Title: ${story.title}`, `Date: ${dateLabel(story)}`, `Summary: ${story.lead}`].join('\n'), reported: false };
    });
    return { shown: SHOWN.carousel, screen: slideLines(item), sources, outlets: [], end: signOff(item) };
  }
  const day = item.scheduledAt.slice(0, 10);
  const sources = [];
  for (const id of item.sources) {
    const text = (await read([id])).replace(/^STORY [^\n]*\n/, '');
    const status = /^Status: (.+)$/m.exec(text)?.[1];
    sources.push({ id, reported: status !== undefined && status !== 'confirmed', text: [text, item.format === 'on-this-day' && yearsAgo(text, day)].filter(Boolean).join('\n') });
  }
  return { shown: (item.format === 'site-cut' && CUTS[item.madeWith?.structure]) || (SHOWN[item.format] ?? 'a short film'), film: filmOf(item, sources), screen: item.onScreenText, sources, outlets: outletsOf(item.onScreenText), end: signOff(item) };
}
