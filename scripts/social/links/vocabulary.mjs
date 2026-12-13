// Finds which known names a story carries, and where: in its headline, its summary or its body.
// Two people can share a name, so a name counts only when the text settles whose it is:
//   - a name that runs on into another capitalised word is somebody else ("Abigail Spencer",
//     "Wembley Arena"), and from then on the bare short name in that story is too;
//   - a short name needs a full one in the same story, or a telling word in its own sentence;
//   - a short song title, or one written like ordinary words, counts only in quotes.
// `mentions` is strict, for joining stories. `possibleMentions` is loose, for saying "the first" and
// "the last": there a story that only may be about her friend is enough to keep us from saying it.
import { readdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SEED_ROOT } from '../../lib/seed-moments.mjs';
import { ENTITIES, NOT_A_LINK, TOO_BIG } from './entities.mjs';
import { escapeRe, MONTHS, plain } from './text.mjs';

/** Title tracks, which are album names first, and this site's own name. */
const NOT_SONGS = new Set(['fearless', 'speak now', 'red', 'reputation', 'lover', 'folklore', 'evermore', 'midnights', 'the tortured poets department', 'the life of a showgirl', 'long live']);

export async function loadSongs(seedRoot = SEED_ROOT) {
  const dir = path.join(seedRoot, 'tracks');
  const names = new Set();
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.mjs') && !name.startsWith('_'))) {
    const { tracks = [] } = (await import(pathToFileURL(path.join(dir, file)).href)).default ?? {};
    for (const { trackTitle } of tracks) names.add(plain(trackTitle).replace(/\s*[([].*$/, ''));
  }
  return [...names].filter((name) => name.length > 1 && !NOT_SONGS.has(name.toLowerCase()));
}

const EDGE = { before: '(?<![\\p{L}\\p{N}])', after: '(?![\\p{L}\\p{N}])' };
const bounded = (name) => new RegExp(`${EDGE.before}${escapeRe(name)}${EDGE.after}`, 'gu');
const quoted = (name) => new RegExp(`(?<=["'])${escapeRe(name)}(?=[,.!?]?["'])`, 'gu');

/** "All Too Well" can only be a title; "long story short" and "Our Song" are things people say. */
const isUnmistakable = (title) => {
  const words = title.split(' ');
  return words.length > 2 && words.filter((word) => /^\p{Lu}/u.test(word)).length > words.length / 2;
};

/** Rows to look for, longest spelling first, so "Grammy Museum" is never read as "Grammy". */
export function buildVocabulary(songs) {
  const entityNames = new Set(ENTITIES.map(({ name }) => plain(name)));
  const rows = ENTITIES.flatMap(({ type, name, when, full, short }) => [
    ...full.map((spelling) => ({ type, name: plain(name), spelling: plain(spelling), short: false })),
    ...short.map((spelling) => ({ type, name: plain(name), spelling: plain(spelling), short: true, when })),
  ]).map((row) => ({ ...row, pattern: bounded(row.spelling) }));
  // "Tim McGraw" is a song and a singer: the song has a key of its own, and quotes tell them apart.
  const titles = songs.map((title) => ({
    type: 'song', name: entityNames.has(title) ? `${title} (the song)` : title, spelling: title, short: false,
    pattern: isUnmistakable(title) && !entityNames.has(title) ? bounded(title) : quoted(title),
  }));
  const loose = [
    ...ENTITIES.map(({ type, name, full, short, loose: vague }) => {
      const parts = ['person', 'collaborator'].includes(type) && !/^(?:The|St\.) /.test(name) ? plain(name).split(' ') : [];
      return [plain(name), [name, ...full, ...short, ...vague, ...(parts.length > 1 ? [parts[0], parts.at(-1)] : [])]];
    }),
    ...titles.map(({ name, spelling }) => [name, [spelling]]),
  ].map(([name, spellings]) => ({ name, pattern: new RegExp(`${EDGE.before}(?:${spellings.map(plain).map(escapeRe).join('|')})${EDGE.after}`, 'u') }));
  return { strict: [...titles, ...rows].sort((a, b) => b.spelling.length - a.spelling.length), loose };
}

/** Capitalised words that may stand right after a name without being part of it. */
const NOT_A_NAME = new Set(['I', ...MONTHS, 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
/** What an award's name runs on into: its own categories. */
const CATEGORIES = new Set(['Award', 'Awards', 'Entertainer', 'Album', 'Song', 'Single', 'Record', 'Pinnacle', 'Horizon', 'Female', 'Best', 'Video']);
const runsOn = (text, end, type) => {
  const next = (type === 'brand' ? /^(?:[ -]|: )(\p{Lu}\p{L}*)/u : /^[ -](?:["'(]\p{L}+["')] )?(?:(?:de|di|du|da|dos|le|la|van|von|der|den|del|bin|al|of(?: the)?) )*(\p{Lu}\p{L}*)/u).exec(text.slice(end))?.[1];
  return Boolean(next) && !NOT_A_NAME.has(next) && !(type === 'award' && CATEGORIES.has(next));
};
const PEOPLE = new Set(['person', 'collaborator', 'name']);
/** What a venue's full name runs on into and stays itself. "Grammy Museum Mississippi" is another place. */
const SAME_PLACE = new Set(['House', 'Gala', 'Foundation', 'Concert', 'Stage']);
/** "Victoria's Secret Fashion Show" and "Ralph Lauren Collection" stay themselves; "Paul Simon Cowell" is not Paul Simon. */
const fullRunsOn = (text, end, type) =>
  (PEOPLE.has(type) && runsOn(text, end, type)) || (type === 'venue' && runsOn(text, end, type) && !SAME_PLACE.has(/^[ -](\p{L}+)/u.exec(text.slice(end))?.[1]));

function belongsToAnother(row, text, start, end) {
  if (row.type === 'song') return someoneElses(text, start, end);
  const brief = row.short || !row.spelling.includes(' ');
  if (brief ? runsOn(text, end, row.type) : fullRunsOn(text, end, row.type)) return true;
  return (brief || PEOPLE.has(row.type)) && startsLate(text, start);
}

/** Capitalised words that may stand right before a name inside a sentence, beside short forms such as "CEO". */
const INTRODUCES = new Set(['The', 'In', 'At', 'With', 'On', 'From', 'A', 'An', 'And', 'For', 'MTV', 'ABC', 'CBS', 'NBC', 'Taylor', 'Swift']);
const startsLate = (text, start) => {
  const [, opening, before] = /(^|[.!?:;"(]\s*|\s)(\p{Lu}[\p{L}.]*)[ -]$/u.exec(text.slice(0, start)) ?? [];
  // A headline's own first word is a verb as often as a name: "Wears Gucci".
  return Boolean(before) && opening === ' ' && !INTRODUCES.has(before) && !/^\p{Lu}{2,}$/u.test(before);
};

/** The song of another artist: `Chris Stapleton's hit "White Horse"`, `"White Horse" by Chris Stapleton`. */
const someoneElses = (text, start, end) => {
  const owner = /(\p{Lu}[\p{L}.]*)'s? (?:[\p{Ll}\d-]+ ){0,3}["']$/u.exec(text.slice(0, start))?.[1] ?? /^[,.!?]?["'],? (?:\p{Ll}+ )?by (?:the )?(\p{Lu}[\p{L}]*)/u.exec(text.slice(end))?.[1];
  return Boolean(owner) && !['Taylor', 'Swift', 'She', 'It', 'That', 'Here', 'There'].includes(owner);
};

const sentenceAround = (text, start, end) => {
  const from = Math.max(...['. ', '! ', '? '].map((stop) => text.lastIndexOf(stop, start)));
  const ends = ['. ', '! ', '? '].map((stop) => text.indexOf(stop, end)).filter((at) => at >= 0);
  return text.slice(from + 1, ends.length ? Math.min(...ends) : undefined);
};

const FIELDS = ['title', 'lead', 'body'];

function occurrences(story, rows) {
  const hits = [];
  for (const field of FIELDS) {
    const text = story[field];
    let rest = text;
    for (const row of rows)
      rest = rest.replace(row.pattern, (match, start) => {
        const end = start + match.length;
        hits.push({ row, field, spelling: match, other: belongsToAnother(row, text, start, end), told: Boolean(row.when?.test(sentenceAround(text, start, end))) });
        return '_'.repeat(match.length);
      });
  }
  return hits;
}

/** `story` -> Map of name -> { type, name, spelling, field }, the strongest field winning. `extra` are further rows, from `unknownNames`. */
export function mentions(story, vocabulary, extra = []) {
  const hits = occurrences(story, [...vocabulary.strict, ...extra]);
  const someoneElse = new Set(hits.filter(({ other }) => other).map(({ row }) => row.name));
  const inFull = new Set(hits.filter(({ row, other }) => !row.short && !other).map(({ row }) => row.name));
  const found = new Map();
  for (const { row, field, spelling, other, told } of hits) {
    if (other || found.has(row.name)) continue;
    const asSong = inFull.has(`${row.name} (the song)`);
    if (row.short && (someoneElse.has(row.name) || asSong || !(inFull.has(row.name) || told))) continue;
    found.set(row.name, { type: row.type, name: row.name, spelling, field });
  }
  return found;
}

/** Every name the story may be about, by any spelling. */
export function possibleMentions(story, vocabulary, extra = []) {
  const text = FIELDS.map((field) => story[field]).join(' \n ');
  return new Set([...vocabulary.loose, ...extra].filter(({ pattern }) => text.search(pattern) >= 0).map(({ name }) => name));
}

const COMMON = /^(?:Taylor|Taylor Swift|Travis Kelce|The Eras Tour|Eras Tour|Billboard.*|Hot 100|Spotify|People\.com|Variety|Deadline|Vogue|ELLE|Elle|Reuters|USA Today|Today|NBC.*|ABC|CBS|Disney.*|Hulu|The Guardian|Getty Images|InStyle|Page Six|New York.*|The Hollywood Reporter|Rolling Stone|Kansas City.*)$/;

/** Names a live item lists that the vocabulary lacks: two words or more, and not an outlet, a city, or a name every story has. */
export function unknownNames(stories, vocabulary) {
  const skip = new Set([...NOT_A_LINK, ...TOO_BIG].map(plain));
  const names = new Set(stories.flatMap((story) => story.names.map(plain)));
  const known = (name) => vocabulary.strict.some(({ spelling }) => name.search(bounded(spelling)) >= 0);
  return [...names]
    .filter((name) => name.includes(' ') && !COMMON.test(name) && !skip.has(name) && !known(name))
    .map((name) => ({ type: 'name', name, spelling: name, short: false, pattern: bounded(name) }));
}
