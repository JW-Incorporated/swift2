// Finds which known names a story carries, and where: in its headline, its summary or its body.
// Songs come from the track guide, so a new album brings its own names. A short song title is
// an ordinary phrase ("Our Song", "Clean"), so it counts only in quotes or at the head of a headline.
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SEED_ROOT } from '../../lib/seed-moments.mjs';
import { ENTITIES, NOT_A_LINK } from './entities.mjs';
import { escapeRe, plain } from './text.mjs';

const ALBUMS = ['Fearless', 'Speak Now', 'Red', '1989', 'reputation', 'Lover', 'folklore', 'evermore', 'Midnights', 'The Tortured Poets Department', 'The Life of a Showgirl'];
/** Title tracks and this site's own name. */
const NOT_SONGS = new Set([...ALBUMS.map((name) => name.toLowerCase()), 'long live']);

export async function loadSongs(seedRoot = SEED_ROOT) {
  const dir = path.join(seedRoot, 'tracks');
  const names = new Set();
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.mjs') && !name.startsWith('_'))) {
    const { tracks = [] } = (await import(pathToFileURL(path.join(dir, file)).href)).default ?? {};
    for (const { trackTitle } of tracks) names.add(plain(trackTitle).replace(/\s*[([].*$/, ''));
  }
  return [...names].filter((name) => name.length > 1 && !NOT_SONGS.has(name.toLowerCase()));
}

const bounded = (name) => `(?<![\\p{L}\\p{N}])${escapeRe(name)}(?![\\p{L}\\p{N}])`;
const inQuotes = (name) => `(?<=["'])${escapeRe(name)}(?=[,.!?]?["'])`;

function songPatterns(name) {
  const words = name.split(' ').length;
  if (words > 2) return { anywhere: bounded(name) };
  return { anywhere: inQuotes(name), headline: `^${escapeRe(name)}${words === 1 ? '(?=[,:])' : '(?![\\p{L}\\p{N}])'}` };
}

/** The vocabulary as matchers, longest spelling first, so "Grammy Museum" is never read as "Grammy". */
export function buildVocabulary(songs) {
  const rows = [
    ...ENTITIES.flatMap(({ type, name, spellings }) => spellings.map((spelling) => ({ type, name: plain(name), length: spelling.length, anywhere: bounded(plain(spelling)) }))),
    ...ALBUMS.filter((name) => name.length > 4).map((name) => ({ type: 'album', name, length: name.length, anywhere: bounded(name) })),
    ...songs.map((name) => ({ type: 'song', name, length: name.length, ...songPatterns(name) })),
  ];
  return rows
    .sort((a, b) => b.length - a.length)
    .map(({ anywhere, headline, ...row }) => ({ ...row, anywhere: new RegExp(anywhere, 'gu'), headline: headline ? new RegExp(headline, 'u') : null }));
}

function readField(text, vocabulary, isHeadline) {
  let rest = text;
  const found = new Map();
  for (const { type, name, anywhere, headline } of vocabulary) {
    const blank = (match) => {
      if (!found.has(name)) found.set(name, { type, name, spelling: match });
      return '_'.repeat(match.length);
    };
    rest = rest.replace(anywhere, blank);
    if (isHeadline && headline) rest = rest.replace(headline, blank);
  }
  return found;
}

const FIELDS = ['title', 'lead', 'body'];
const COMMON = /^(?:Taylor|Taylor Swift|Travis Kelce|The Eras Tour|Eras Tour|Billboard.*|Hot 100|Spotify|People\.com|Variety|Deadline|Vogue|ELLE|Elle|Reuters|USA Today|Today|NBC.*|ABC|CBS|Disney.*|Hulu|The Guardian|Getty Images|InStyle|Page Six|New York.*|The Hollywood Reporter|Rolling Stone|Kansas City.*)$/;

/**
 * `story` -> Map of name -> { type, name, spelling, field }, the strongest field winning.
 * `extra` are names from live items that the vocabulary does not know; they are typed `name`
 * and matched as written.
 */
export function mentions(story, vocabulary, extra = []) {
  const found = new Map();
  const skip = new Set(NOT_A_LINK);
  for (const field of FIELDS) {
    for (const [name, hit] of readField(story[field], vocabulary, field === 'title')) if (!found.has(name)) found.set(name, { ...hit, field });
    for (const { name, pattern } of extra)
      if (!found.has(name) && !skip.has(name) && pattern.test(story[field])) found.set(name, { type: 'name', name, spelling: name, field });
  }
  return found;
}

/** Names a live item lists that the vocabulary lacks: two words or more, and not an outlet or a name every story has. */
export function unknownNames(stories, vocabulary) {
  const known = new Set(vocabulary.map(({ name }) => name));
  const names = new Set(stories.flatMap((story) => story.names.map(plain)));
  return [...names]
    .filter((name) => name.includes(' ') && !COMMON.test(name) && readField(name, vocabulary, true).size === 0 && !known.has(name))
    .map((name) => ({ name, pattern: new RegExp(bounded(name), 'u') }));
}
