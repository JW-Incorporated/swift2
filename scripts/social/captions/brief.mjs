// What the caption writer is given about a finished piece, and what the gate holds its words to: the text of the
// piece's own stories, the words on screen, and the label and tags that stay code-made (docs/social/captions.md).
import { dateLabel } from '../links/text.mjs';
import { readSources } from '../lib/reel-judge.mjs';
import { isCarouselItem, slideLines } from '../lib/carousel-item.mjs';
import { ERA_NAMES } from '../lib/carousel-facts.mjs';
import { countLine, isDayMath } from '../lib/day-math.mjs';
import { isReelItem } from '../lib/reel-item.mjs';
import { eraPageOf, storyPageOf } from '../lib/site-item-reference.mjs';
import { CLUE_PAIRS } from '../../../supabase/seed/lenses/clue-pairs.mjs';

/** Only these have a caption. The words of a daily story are drawn on it. */
export const needsCaption = (item) => isReelItem(item) || isCarouselItem(item);

/** What a viewer sees, said once for the model. */
const SHOWN = {
  'on-this-day': 'a short film about one story, posted on its anniversary',
  'this-week': 'a short round-up film of this week\'s news',
  'clue-file': 'a short film about one hidden clue and what it turned out to mean',
  'site-cut': 'a quick film of photos and story cards from our fan archive',
  carousel: 'a swipe post, one story per slide',
  daymath: 'a swipe post that counts days: how long ago a story was on the day it goes out, or how far apart two stories are. The count is on its first slide and is the point of the post',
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
const LABELS = { reel: ['fan-made video', 'a video made by fans', 'unofficial, fan-made video', 'just a fan-made video'], carousel: ['fan-made post', 'a post made by fans', 'unofficial, fan-made post', 'just a fan-made post'] };
const TAGS = ['#taylorswift #swifties', '#swiftie #taylorswift', '#taylorswift', '#swifties #taylorswift'];

/**
 * The end of a caption, made by code and fixed by the piece's name: the page it is about when it has one, then that
 * fans made it, and the tags. One caption goes to every outlet; Facebook makes the page a link, and the outlet's utm tag
 * is added when it is sent (lib/caption-links.mjs).
 */
export function signOff(item, page = null) {
  const turn = [...(item.pieceId ?? item.reelId)].reduce((sum, c) => (sum * 31 + c.codePointAt(0)) % 9973, 7);
  const labels = LABELS[item.mediaKind];
  return `${page ? `${page}\n` : ''}${labels[turn % labels.length]} ${TAGS[turn % TAGS.length]}`;
}

/**
 * The page a piece sends its reader to, which search engines index (docs/marketing/social-strategy.md Rule 6b): an era's
 * own page for a piece about one era (a site cut of an era, a carousel whose stories are all of one), else the page of
 * the story it is about, the one the film opens first, else the first of its stories that has a page, else the era page
 * of the clue a clue film is about. Null when none has one (live news): the caption then names no page.
 */
export async function pageOf(item, lead = [], { story = storyPageOf, clues = CLUE_PAIRS } = {}) {
  const eras = isCarouselItem(item) ? [...new Set(item.slides.filter((s) => s.kind === 'fact').map((s) => s.eraId))] : item.format === 'site-cut' && item.madeWith?.structure === 'era' ? item.madeWith.eras ?? [] : [];
  const era = eras.length === 1 ? await eraPageOf(eras[0]) : null;
  if (era) return era;
  for (const id of [...new Set([...lead, ...item.sources])]) {
    const page = await story(id);
    if (page) return page;
  }
  for (const id of item.sources) {
    const clue = clues.find((c) => c.id === id);
    const page = clue && (await eraPageOf(clue.payoff?.eraId ?? clue.plant?.eraId));
    if (page) return page;
  }
  return null;
}

const titleOf = ({ text }) => /^Title: (.+)$/m.exec(text)?.[1] ?? '';
/**
 * What a site cut is about, or null for any other piece: the eras it sets out, and the headlines on its cards in the
 * order they are shown (record.mjs keeps that order in `sources`). Its caption has to touch one of these.
 */
const filmOf = (item, sources) => (item.format === 'site-cut' ? { eras: (item.madeWith?.eras ?? []).map((era) => ERA_NAMES.get(era) ?? era), headlines: sources.map(titleOf).filter(Boolean) } : null);

/** The end card says where and who; it is no detail. */
const ADDRESS = new Set(['longlivets.com', 'made by fans']);
/** A page of a story is on screen long enough to read: the film opens it. */
const OPENS = /^the page of a story/;

/**
 * A reel's shots as lines for the writer, from `film` of the queue item (planner/film-beats.mjs), or null for a piece
 * made before it was kept. A story is named by its headline.
 */
function beatsOf(item, sources) {
  if (!Array.isArray(item.film)) return null;
  const title = new Map(sources.map((s) => [s.id, titleOf(s)]));
  return item.film.map(({ at, until, shows, stories = [], picture, words = [] }) => [
    `${at}-${until} s: ${shows}`,
    ...stories.flatMap((id) => (title.get(id) ? [`story "${title.get(id)}"`] : [])),
    ...(picture ? [`the picture: ${picture}`] : []),
    ...(words.length ? [`words on screen: ${words.map((w) => `"${w}"`).join(' ')}`] : []),
  ].join(' | '));
}

/**
 * What the viewer of a site cut or a carousel really sees, or null for other pieces: `{ text, lead, eras }`. `text` is
 * the words on screen, the headlines shown and what the pictures show; `lead` the stories the film opens (a carousel:
 * all its slides), whose text comes first. The caption's main detail has to be in these (gate.mjs).
 */
function seenOf(item, sources, film) {
  if (isCarouselItem(item)) return { text: slideLines(item).join('\n'), lead: sources.map((s) => s.id), eras: [] };
  if (!film) return null;
  const byId = new Map(sources.map((s) => [s.id, s]));
  const beats = Array.isArray(item.film) ? item.film : null;
  const every = sources.map((s) => s.id);
  const named = beats ? [...new Set(beats.flatMap((b) => b.stories ?? []))].filter((id) => byId.has(id)) : every;
  // A web of clues shows dots and decoded clues (its sources since 2026-12-21, lib/clue-source.mjs), not pages
  // with their headline: all of them are what the film is about, and none is "passed by". Held to the shots alone,
  // no caption could pass, and the piece waited for days (site-web-clues-1, 12-18 to 12-20).
  const whole = item.madeWith?.structure === 'web';
  const shown = whole ? every : named;
  const opened = whole ? every : beats ? [...new Set(beats.filter((b) => OPENS.test(b.shows)).flatMap((b) => b.stories ?? []))].filter((id) => byId.has(id)) : [];
  const words = (beats ? beats.flatMap((b) => b.words ?? []) : item.onScreenText).filter((w) => !ADDRESS.has(w));
  const pictures = beats ? beats.flatMap((b) => b.picture ?? []) : [];
  return { text: [...words, ...shown.map((id) => titleOf(byId.get(id))), ...pictures].filter(Boolean).join('\n'), lead: opened.length ? opened : shown.slice(0, 1), eras: film.eras };
}

/** The stories the film opens first, then the others: those are support. */
const leadFirst = (sources, seen) => (seen ? [...sources.filter((s) => seen.lead.includes(s.id)), ...sources.filter((s) => !seen.lead.includes(s.id))] : sources);

/**
 * `{ shown, film, beats, seen, screen, sources, outlets, end }`. `sources` are `{ id, text, reported }`. Throws when a
 * story cannot be read: nothing is written about a story nobody can look up.
 */
export async function briefOf(item, { archive, read = readSources, page = pageOf } = {}) {
  if (isCarouselItem(item)) {
    const byId = new Map(archive.map((s) => [s.id, s]));
    const sources = item.sources.map((id) => {
      const story = byId.get(id);
      if (!story?.date || story.hold) throw new Error(`the story ${id} may not be used`);
      // The count of a Day Math piece is about its own stories and is made by code (lib/day-math.mjs), so it stands with each of them: a line may name it as its passage.
      return { id, text: [`Title: ${story.title}`, `Date: ${dateLabel(story)}`, `Summary: ${story.lead}`, countLine(item)].filter(Boolean).join('\n'), reported: false };
    });
    return { shown: isDayMath(item) ? SHOWN.daymath : SHOWN.carousel, screen: slideLines(item), seen: seenOf(item, sources, null), sources, outlets: [], end: signOff(item, await page(item)) };
  }
  const day = item.scheduledAt.slice(0, 10);
  const sources = [];
  for (const id of item.sources) {
    const text = (await read([id])).replace(/^STORY [^\n]*\n/, '');
    const status = /^Status: (.+)$/m.exec(text)?.[1];
    sources.push({ id, reported: status !== undefined && status !== 'confirmed', text: [text, item.format === 'on-this-day' && yearsAgo(text, day)].filter(Boolean).join('\n') });
  }
  const film = filmOf(item, sources);
  const seen = seenOf(item, sources, film);
  return { shown: (item.format === 'site-cut' && CUTS[item.madeWith?.structure]) || (SHOWN[item.format] ?? 'a short film'), film, beats: beatsOf(item, sources), seen, screen: item.onScreenText, sources: leadFirst(sources, seen), outlets: outletsOf(item.onScreenText), end: signOff(item, await page(item, seen?.lead ?? [])) };
}
