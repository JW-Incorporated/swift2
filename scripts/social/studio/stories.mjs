// What a reel says about stories, checked against the archive's data rather
// than the pixels: is each one settled, is it under its own era, may social
// touch its topic. Nothing is assumed fine: a story that is not found, or
// whose standing cannot be shown, is refused.
import { claimFindings } from './claims.mjs';
import { unsettled } from './standing.mjs';
import { blockedTopic, politicalSource } from './topics.mjs';
import { homeEra } from './vocabulary.mjs';

/** Scenes that show a story's whole page, with the rumours filed under it. */
const WHOLE_PAGE = new Set(['story-open', 'story-page']);

const ALBUMS = {
  debut: ['taylor swift'],
  fearless: ['fearless'],
  'speak-now': ['speak now'],
  red: ['red'],
  1989: ['1989'],
  reputation: ['reputation'],
  lover: ['lover'],
  folklore: ['folklore'],
  evermore: ['evermore'],
  midnights: ['midnights'],
  ttpd: ['the tortured poets department', 'tortured poets', 'ttpd'],
  tloas: ['the life of a showgirl', 'showgirl'],
};

/** The era of the album a title opens with, or null. "Red carpet" is not an album. */
export function openingAlbum(title) {
  const start = title.toLowerCase().replace(/^[^\p{L}\p{N}]+/u, '');
  for (const [era, names] of Object.entries(ALBUMS))
    for (const name of names)
      if (
        start.startsWith(name) &&
        !/^(?:[\p{L}\p{N}]| carpet\b| lip\b)/u.test(start.slice(name.length))
      )
        return era;
  return null;
}

function eraFindings({ era, crossEra }, story) {
  if (crossEra) return [];
  const opening = openingAlbum(story.title);
  const found = [];
  if (story.eraId !== era) found.push(`is filed under ${story.eraId}, shown under ${era}`);
  if (opening && opening !== era) found.push(`opens with the ${opening} album, shown under ${era}`);
  return found.map((why) => `${why}; if that is meant, say why in "crossEra"`);
}

function topicFindings(words, sources) {
  const hit = blockedTopic(words);
  if (hit) return [`touches ${hit.topic}: "${hit.match[0].trim()}"`];
  return politicalSource(sources) ? ['is filed under politics by its own sources'] : [];
}

function clueFindings(options, clue) {
  if (!clue) return ['is not a clue in the archive'];
  const found = [];
  if (clue.confirmed !== true) found.push('is a clue nobody confirmed');
  if (!clue.sources?.length) found.push('has no source');
  if (!options.crossEra && ![clue.plant.eraId, clue.payoff.eraId].includes(options.era))
    found.push(
      `runs from ${clue.plant.eraId} to ${clue.payoff.eraId}, shown under ${options.era}; if that is meant, say why in "crossEra"`,
    );
  return [
    ...found,
    ...topicFindings(`${clue.title}. ${clue.plant.what} ${clue.payoff.what}`, clue.sources),
  ];
}

const dotFindings = (dot) =>
  !dot
    ? ['is not on the Clue Web']
    : dot.confirmed === true && dot.sources?.length
      ? topicFindings(`${dot.label}. ${dot.detail}`, dot.sources)
      : [`shows "${dot.label}", which nobody confirmed`];

function sceneFindings(options, archive) {
  if (options.item !== undefined) {
    const story = archive.stories.get(options.item);
    const open = unsettled(story, { wholePage: WHOLE_PAGE.has(options.scene) });
    if (!story) return [`${options.item} ${open}`];
    const found = [
      ...(open ? [open] : []),
      ...(homeEra(options.item) === story.eraId
        ? []
        : [`has an id that does not name its era, ${story.eraId}`]),
      ...eraFindings(options, story),
      ...topicFindings(`${story.title}. ${story.summary}`, story.sources),
    ];
    return found.map((why) => `${options.item} ${why}`);
  }
  if (options.scene === 'decode')
    return clueFindings(options, archive.clues.get(options.clue)).map(
      (why) => `${options.clue} ${why}`,
    );
  if (options.scene === 'trail') {
    const dots = archive.trails.get(options.trail);
    return dots ? dots.flatMap(dotFindings) : [`"${options.trail}" is not a trail`];
  }
  if (options.trail !== undefined && !archive.trails.has(options.trail))
    return [`"${options.trail}" is not a trail`];
  return (options.taps ?? []).flatMap((label) =>
    dotFindings(archive.dots.get(label)).map((why) => `"${label}" ${why}`),
  );
}

/** Findings for every story, clue and claim in a timeline that already passed the schema. */
export function storyFindings(reel, archive) {
  const found = [];
  for (const [name, options] of Object.entries(reel.scenes))
    found.push(...sceneFindings(options, archive).map((why) => `scene "${name}": ${why}`));
  for (const { lines } of reel.text) {
    const hit = blockedTopic(lines.join(' ').replaceAll('*', ''));
    if (hit) found.push(`text "${lines.join(' ')}" touches ${hit.topic}`);
  }
  return [...found, ...claimFindings(reel, archive)];
}
