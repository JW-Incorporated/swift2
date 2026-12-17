// What a reel says about stories, checked against the archive's data rather
// than the pixels: is each one settled, is it under its own era, may social
// touch its topic. Nothing is assumed fine: a story that is not found, or
// whose standing cannot be shown, is refused.
import { AS_IF_ENDED, byHandFindings, chapterFault, exceptionFor, lineOf } from './by-hand.mjs';
import { claimFindings } from './claims.mjs';
import { storyFault } from './standing.mjs';
import { blockedTopic, politicalSource } from './topics.mjs';
import { PRIVATE_LENSES, homeEra } from './vocabulary.mjs';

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

/**
 * The stories that may be told under an era that is not their own, or whose headline names another album, and
 * the one era each may appear under. Nothing outside this list may cross, whatever a timeline says.
 */
export const CROSS_ERA = Object.freeze({
  // August 2017 is filed under 1989, the era it closed; both stories are the start of reputation.
  'vault-1989-the-snake-video-that-announced-reputation': 'reputation',
  'vault-1989-the-look-what-you-made-me-do-video-shatters-youtubes-24-hour': 'reputation',
  // The spring 2019 ME! video is filed under reputation; it is the first Lover single.
  'vault-reputation-seven-pastel-outfit-changes-in-the-me-video': 'lover',
  // Filed right, but the headline opens with another album: only the photo is shown.
  'vault-evermore-folklore-makes-her-the-first-woman-to-win-album-of-the-year-': 'evermore',
  'vault-midnights-1989-taylors-version-announced-at-the-final-us-show-on-the-d': 'midnights',
});

function eraFindings({ era, crossEra, item }, story) {
  if (crossEra)
    return Object.hasOwn(CROSS_ERA, item) && CROSS_ERA[item] === era
      ? []
      : [`may not be shown under ${era}: "crossEra" works only for the stories in CROSS_ERA`];
  const opening = openingAlbum(story.title);
  const found = [];
  if (story.eraId !== era) found.push(`is filed under ${story.eraId}, shown under ${era}`);
  if (opening && opening !== era) found.push(`opens with the ${opening} album, shown under ${era}`);
  return found;
}

function topicFindings(words, sources) {
  const hit = blockedTopic(words, { song: true });
  if (hit) return [`touches ${hit.topic}: "${hit.match[0].trim()}"`];
  return politicalSource(sources) ? ['is filed under politics by its own sources'] : [];
}

function clueFindings(options, clue) {
  if (!clue) return ['is not a clue in the archive'];
  const found = [];
  if (clue.confirmed !== true) found.push('is a clue nobody confirmed');
  if (!clue.sources?.length) found.push('has no source');
  if (options.crossEra) found.push('may not cross eras: CROSS_ERA names stories only');
  else if (![clue.plant.eraId, clue.payoff.eraId].includes(options.era))
    found.push(`runs from ${clue.plant.eraId} to ${clue.payoff.eraId}, shown under ${options.era}`);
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

const SHUT = 'is from a thread about her private life, open only to a reel made by hand';

function sceneFindings(options, archive, byHand) {
  if (options.item !== undefined) {
    const story = archive.stories.get(options.item);
    const fault = storyFault(story, { wholePage: WHOLE_PAGE.has(options.scene) });
    if (!story) return [`${options.item} ${fault}`];
    const found = [
      ...(fault ? [fault] : []),
      ...(homeEra(options.item) === story.eraId
        ? []
        : [`has an id that does not name its era, ${story.eraId}`]),
      ...eraFindings(options, story),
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
  if (options.scene === 'chapter')
    return [options.chapter, options.first].flatMap((id) => {
      const fault = byHand
        ? id && chapterFault(archive.chapters?.get(id), { open: id === options.chapter })
        : id && SHUT;
      return fault ? [`${id} ${fault}`] : [];
    });
  if (options.scene === 'chapter-rows') {
    if (!byHand) return [`${options.from} ${SHUT}`];
    return archive.chapters?.has(options.from)
      ? []
      : [`${options.from} is not a chapter in the archive`];
  }
  if (
    PRIVATE_LENSES.some((lens) => options.lens === lens || options.path?.includes(`lens=${lens}`))
  )
    return [`opens ${options.path ?? options.lens}, a thread about her private life`];
  if (options.query !== undefined) return topicFindings(options.query);
  if (options.trail !== undefined && !archive.trails.has(options.trail))
    return [`"${options.trail}" is not a trail`];
  return (options.taps ?? []).flatMap((label) =>
    dotFindings(archive.dots.get(label)).map((why) => `"${label}" ${why}`),
  );
}

/**
 * Findings for every story, clue and claim in a timeline that already passed the schema. `byHand` opens the
 * exception written for this one reel; without it a hand-made reel is refused whole.
 */
export function storyFindings(reel, archive, { byHand = false } = {}) {
  const exception = exceptionFor(reel.id);
  if (exception && !byHand) return [`"${reel.id}" is made by hand and renders only with --by-hand`];
  if (byHand && !exception) return [`there is no reel "${reel.id}" made by hand`];
  const found = byHand ? byHandFindings(reel) : [];
  if (
    !byHand &&
    reel.text.some(({ claims }) =>
      claims?.some(({ chapter, count }) => chapter !== undefined || (count ?? 'eras') !== 'eras'),
    )
  )
    found.push(`a claim names a chapter or counts them, which ${SHUT}`);
  for (const [name, options] of Object.entries(reel.scenes))
    found.push(...sceneFindings(options, archive, byHand).map((why) => `scene "${name}": ${why}`));
  const open = Object.values(reel.scenes).some(
    ({ scene, chapter }) => scene === 'chapter' && archive.chapters?.get(chapter)?.end === null,
  );
  for (const item of reel.text) {
    const line = lineOf(item);
    const hit = exception?.lifted.includes(line) ? null : blockedTopic(line);
    if (hit) found.push(`text "${line}" touches ${hit.topic}`);
    const ended = open && AS_IF_ENDED.exec(line);
    if (ended) found.push(`text "${line}" says "${ended[0]}" of a chapter that has not ended`);
  }
  return [...found, ...claimFindings(reel, archive)];
}
