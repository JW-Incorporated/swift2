// The names a timeline may use. Anything else is refused before a browser opens.
/** Era id to the name the site titles its page with, oldest first. */
export const ERA_NAMES = Object.freeze({
  debut: 'Taylor Swift',
  fearless: 'Fearless',
  'speak-now': 'Speak Now',
  red: 'Red',
  1989: '1989',
  reputation: 'reputation',
  lover: 'Lover',
  folklore: 'folklore',
  evermore: 'evermore',
  midnights: 'Midnights',
  ttpd: 'The Tortured Poets Department',
  tloas: 'The Life of a Showgirl',
});
/** Every way the site prints an era in front of a date: "1989 · August 21, 2017". */
export const ERA_LABELS = Object.freeze([...Object.values(ERA_NAMES), 'Debut', 'TTPD', 'Showgirl']);
export const ERAS = Object.freeze([
  'debut',
  'fearless',
  'speak-now',
  'red',
  '1989',
  'reputation',
  'lover',
  'folklore',
  'evermore',
  'midnights',
  'ttpd',
  'tloas',
]);

/** Thread id to the name the site titles its page with. */
export const LENS_NAMES = Object.freeze({
  'the-proposal': 'End Game',
  'love-story': 'Blank Spaces',
  fashion: 'The Runway',
  'taylors-version': "Taylor's Version",
  'easter-eggs': 'The Clue Web',
  'hidden-clues': 'The Decode',
});
export const LENSES = Object.freeze(Object.keys(LENS_NAMES));

/** Threads that are about her private life; no reel opens one. */
export const PRIVATE_LENSES = Object.freeze(['the-proposal', 'love-story']);

/** The era a vault story is filed under, read from its id; null for any other id. */
export const homeEra = (item) =>
  ERAS.find((era) => String(item).startsWith(`vault-${era}-`)) ?? null;

/** How a shot may arrive. */
export const ENTERS = Object.freeze(['cut', 'punch', 'whip', 'iris', 'slash', 'flash', 'drop', 'fade']);

const SITE = 'https://www.longlivets.com';

/**
 * What is wrong with a path as a page of our own site; `[]` when it is one. A story's own page is refused
 * here: the story scenes show those, and they look the story up.
 */
export function sitePathFindings(path, where = 'path') {
  const bad = (why) => [`${where} is ${JSON.stringify(path)}, ${why}`];
  if (
    typeof path !== 'string' ||
    !/^\/(?!\/)[\w\-./]{0,80}(?:\?(?:era|lens)=[\w-]{1,40})?$/.test(path) ||
    path.includes('..')
  )
    return bad('must be a path on our own site such as "/?era=lover"');
  const url = new URL(path, SITE);
  if (url.origin !== SITE) return bad('leaves our site');
  const [era, lens] = [url.searchParams.get('era'), url.searchParams.get('lens')];
  if (era !== null && !ERAS.includes(era)) return bad(`but there is no era "${era}"`);
  if (lens !== null && !LENSES.includes(lens)) return bad(`but there is no thread "${lens}"`);
  return [];
}

/** The origin to film: the live site or a build on this machine, nothing else. */
export function siteOrigin(address = SITE) {
  const url = new URL(address);
  const local = url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
  if (!local && url.origin !== SITE)
    throw new Error(`--base-url is ${url.origin}; a reel films ${SITE} or a build on localhost`);
  return url.origin;
}
