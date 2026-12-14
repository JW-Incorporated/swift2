// Whether the archive's record of a story lets a reel show it as fact.
import {
  hostOf,
  isEstablishedDomain,
  isEstablishedName,
  isOfficialDomain,
} from '../../lib/reputable-sources.mjs';
import { blockedTopic, storyTopic } from './topics.mjs';

const CONFIRMED = new Set(['official', 'confirmed_interview']);
const OPEN_RUMOR = new Set(['unconfirmed', 'partially_confirmed']);

/** Portals that carry other outlets' stories under the outlet's own name. */
const PORTALS = new Set(['yahoo.com', 'aol.com']);
/** Outlets whose own address is missing from the shared list of hosts. */
const OWN_HOST = [
  [/\bw magazine\b/i, 'wmagazine.com'],
  [/\bteen vogue\b/i, 'teenvogue.com'],
  [/\bsporting news\b/i, 'sportingnews.com'],
];
const under = (host, home) => host === home || host.endsWith(`.${home}`);

/** An official or established link, or an established outlet's name on a link that can carry it. A name alone proves nothing. */
export function trusted({ url, name }) {
  const host = hostOf(url);
  if (!host || !/^https?:/i.test(url)) return false;
  if (isOfficialDomain(url) || isEstablishedDomain(url)) return true;
  if (!isEstablishedName(name)) return false;
  return (
    [...PORTALS].some((portal) => under(host, portal)) ||
    OWN_HOST.some(([outlet, home]) => outlet.test(name) && under(host, home))
  );
}

/**
 * The site's label for an unsettled story, and the words that turn a sentence into hearsay. "Reported" alone is
 * not one: the papers also report sales, so it counts only as a label or with "by" behind it.
 */
const RUMOR_MARK =
  /\b(?:unconfirmed|not confirmed|never confirmed|unverified|rumou?r(?:s|ed)?|alleged(?:ly)?|reportedly|reported by|fan theory|debunked|speculat\w+)\b|(?:^| · )reported(?= · |$)/i;

/** What in `text` marks a rumor, as a regex match, or null. */
export const rumorMark = (text) => RUMOR_MARK.exec(text);

/**
 * Why a story may not be shown as fact, or null. A stated confidence decides. Most of the archive
 * states none; there only an official or established source on the repo's own list counts as settled.
 */
export function unsettled(story, { wholePage = false } = {}) {
  if (!story) return 'is not in the archive';
  if (story.confidence !== undefined && !CONFIRMED.has(story.confidence))
    return `is marked ${JSON.stringify(story.confidence)}, not confirmed`;
  if (story.confidence === undefined && !(story.sources ?? []).some(trusted))
    return 'has no stated status and no official or established source';
  if (wholePage && (story.rumors ?? []).some(({ status }) => OPEN_RUMOR.has(status)))
    return 'has an open rumor on its page';
  return null;
}

/**
 * Why a reel may not show this story, or null: the one question a planner has to ask before it picks one. It reads
 * the whole record, so nothing in it can stop the film later. `wholePage` is for scenes that open the story.
 */
export function storyFault(story, { wholePage = false } = {}) {
  const open = unsettled(story, { wholePage });
  if (open) return open;
  const topic = storyTopic(story);
  if (topic) return `touches ${topic.topic}: "${topic.match[0].trim()}"`;
  const shown = [story.title, story.summary, ...(wholePage ? [story.body ?? []].flat() : [])];
  const mark = rumorMark(shown.join(' · '));
  return mark ? `says "${mark[0].replace(/^ · /, '')}" where the film would show it` : null;
}

/** `storyFault`, and what whoever ordered the film wants kept off the page besides: `archive.closed(story)` says why, or null. */
const cardStoryFault = (story, archive) =>
  storyFault(story) ?? (story && archive.closed?.(story)) ?? null;

/**
 * Why a card seen on screen may not be there, or null, from the id the site gives it. A door to a thread is
 * a feature of the site; a look from The Runway and a clue are looked up; anything else must be a settled story.
 */
export function cardFault(id, archive) {
  if (id.startsWith('era-thread-')) return null;
  if (id.startsWith('look:')) {
    const look = archive.looks.get(id.slice(5));
    if (!look) return 'is not in the archive';
    if (!look.sources?.some(trusted)) return 'has no official or established source';
    const topic = blockedTopic(`${look.name}. ${look.description ?? ''}`, { song: true });
    return topic ? `touches ${topic.topic}: "${topic.match[0].trim()}"` : null;
  }
  if (id.startsWith('era-egg-')) {
    const dot = [...archive.dots.values()].find((each) => each.id === id.slice(8));
    if (dot?.confirmed !== true) return 'is a clue nobody confirmed';
    const topic = blockedTopic(`${dot.label}. ${dot.detail ?? ''}`, { song: true });
    return topic ? `touches ${topic.topic}: "${topic.match[0].trim()}"` : null;
  }
  return cardStoryFault(archive.stories.get(id), archive);
}

/** Why a fan theory may not be named, or null: only one that came true, on her word, may. */
const openTheory = ({ outcome, confidence }) =>
  outcome === 'confirmed' && CONFIRMED.has(confidence) ? null : 'is a theory, not confirmed';

const openTopic = (title) => {
  const hit = blockedTopic(title, { song: true });
  return hit && `touches ${hit.topic}`;
};

/** Titles of the stories and theories that may not be shown, for places that print a title and no id: search, links between stories. */
export const unfitTitles = (archive) =>
  new Map(
    [
      ...[...archive.stories.values()].map((story) => [
        story.title,
        cardStoryFault(story, archive),
      ]),
      ...archive.theories.map((theory) => [
        theory.title,
        openTheory(theory) ?? openTopic(theory.title),
      ]),
    ]
      .map(([title, why]) => [title.replace(/\s+/g, ' ').trim(), why])
      .filter(([, why]) => why),
  );

/** Ids of every card that may be filmed; the stage takes the rest off the page. */
export const fitCards = (archive) =>
  [
    ...archive.stories.keys(),
    ...[...archive.looks.keys()].map((name) => `look:${name}`),
    ...[...archive.dots.values()].map((dot) => `era-egg-${dot.id}`),
  ].filter((id) => !cardFault(id, archive));
