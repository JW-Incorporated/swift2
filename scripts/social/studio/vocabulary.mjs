// The names a timeline may use. Anything else is refused before a browser opens.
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

export const LENSES = Object.freeze([
  'the-proposal',
  'love-story',
  'fashion',
  'taylors-version',
  'easter-eggs',
  'hidden-clues',
]);

/** The era a vault story is filed under, read from its id; null for any other id. */
export const homeEra = (item) =>
  ERAS.find((era) => String(item).startsWith(`vault-${era}-`)) ?? null;

/** What is wrong with a path as a place on our own site; `[]` when it is one. */
export function sitePathFindings(path, where = 'path') {
  if (
    typeof path !== 'string' ||
    !/^\/(?!\/)[\w\-./?=&%]{0,200}$/.test(path) ||
    path.includes('..')
  )
    return [
      `${where} is ${JSON.stringify(path)}, must be a path on our own site such as "/?era=lover"`,
    ];
  const home = 'https://www.longlivets.com';
  return new URL(path, home).origin === home ? [] : [`${where} leaves our site`];
}
