// Whether the archive's record of a story lets a reel show it as fact.
import {
  isEstablishedDomain,
  isEstablishedName,
  isOfficialDomain,
} from '../../lib/reputable-sources.mjs';

const CONFIRMED = new Set(['official', 'confirmed_interview']);
const OPEN_RUMOR = new Set(['unconfirmed', 'partially_confirmed']);

const trusted = ({ url, name }) =>
  isOfficialDomain(url) || isEstablishedDomain(url) || isEstablishedName(name);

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
 * Why a card seen on screen may not be there, or null, from the id the site gives it. A door to a thread is
 * a feature of the site; a look from The Runway and a clue are looked up; anything else must be a settled story.
 */
export function cardFault(id, archive) {
  if (id.startsWith('era-thread-')) return null;
  if (id.startsWith('look:')) {
    const look = archive.looks.get(id.slice(5));
    if (!look) return 'is not in the archive';
    return look.sources?.some(trusted) ? null : 'has no official or established source';
  }
  if (id.startsWith('era-egg-')) {
    const dot = [...archive.dots.values()].find((each) => each.id === id.slice(8));
    return dot?.confirmed === true ? null : 'is a clue nobody confirmed';
  }
  return unsettled(archive.stories.get(id));
}

/** Why a fan theory may not be named, or null: only one that came true, on her word, may. */
const openTheory = ({ outcome, confidence }) =>
  outcome === 'confirmed' && CONFIRMED.has(confidence) ? null : 'is a theory, not confirmed';

/** Titles of the stories and theories that may not be shown, for places that print a title and no id: search, links between stories. */
export const unfitTitles = (archive) =>
  new Map(
    [
      ...[...archive.stories.values()].map((story) => [story.title, unsettled(story)]),
      ...archive.theories.map((theory) => [theory.title, openTheory(theory)]),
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
