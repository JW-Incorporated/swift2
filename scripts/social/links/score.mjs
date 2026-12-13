// How good a pair is, 0 to 100, with every part named so a low score can be explained. The
// weights are judged against real pairs read by a person, not derived; BAR is where pairs
// stop being worth a post. Nothing above it means no pair.
import { echoes, statedYears } from './links.mjs';
import { gapYears } from './text.mjs';

export const BAR = 66;

/** How much a shared name of each type can say on its own. A city or an album is too big to mean much. */
const TYPE = {
  'clue-pair': 1.15, venue: 1, person: 0.95, name: 0.8, collaborator: 0.85, song: 0.95, brand: 0.85,
  award: 0.75, designer: 0.65, 'same-day': 0.35, related: 0.45, thread: 0.3, album: 0.25, city: 0.3, 'round-days': 0.2,
};
/** Names a story means when it counts the years: "back at the CMAs after 13 years", not "at SoFi, her first road game in three". */
const COMES_ROUND = new Set(['award', 'brand', 'person', 'collaborator']);
const RETURN_WORDS = /\b(?:back|returns?|returned|again|reunit\w+|reunion|since|after \w+ years|first .{0,40} in .{0,20}(?:years|decade))\b/i;

/** 1 for a name in two separate months of the archive, falling to 0 at sixty. */
const rarity = (spread) => Math.max(0, 1 - Math.log(Math.max(spread, 2) / 2) / Math.log(30));

function strengthOf(link) {
  const base = TYPE[link.type] ?? 0;
  // A shared date is chance, unless the new story itself marks the years.
  if (link.spread === undefined) return link.stated ? 0.95 : base;
  return base * (0.35 + 0.65 * rarity(link.spread)) * (link.inBothHeadlines ? 1 : 0.8);
}

/** The links a pair can stand on, strongest first. */
const ranked = (links) => links.map((link) => ({ ...link, strength: strengthOf(link) * (link.central ? 1 : 0.4) })).sort((a, b) => b.strength - a.strength);
export const rankLinks = (links) => ranked(links).filter(({ central }) => central);

/** A picture of another night can be posted, but it shows less than it says. */
const photoPoints = ({ photo }) => (!photo ? 0 : photo.standIn ? 2 : 5);

/** True when the new story names the very distance to the older one: "after 13 years". */
const saysTheGap = (older, newer) => statedYears(newer).some((years) => Math.abs(years - gapYears(older, newer)) < 0.6);

export function scorePair(older, newer, links, context) {
  const [main] = rankLinks(links);
  if (!main) return { score: 0, parts: {}, main: null, others: [] };
  const others = ranked(links).filter((link) => link.type !== main.type || link.name !== main.name);
  const support = others.filter(({ type, name }) => type !== 'city' && type !== 'album' && name !== main.name);
  const stated = main.stated || (COMES_ROUND.has(main.type) && saysTheGap(older, newer));
  const parts = {
    link: 50 * main.strength,
    distance: 13 * Math.min(1, gapYears(older, newer) / 10) + 5 * Math.min(1, gapYears(older, newer) / 20),
    headlines: main.inBothHeadlines ? 8 : 0,
    echo: echoes(older, newer, context, main.name).length ? 5 : 0,
    stated: stated ? 16 : 0,
    photos: photoPoints(older) + photoPoints(newer),
    support: Math.min(12, 10 * support.reduce((sum, { strength }) => sum + strength, 0)),
    standing: main.standing?.first ? (gapYears(older, newer) >= 5 ? 8 : 3) : main.standing?.last ? 4 : 0,
    return: (main.standing?.last || stated) && RETURN_WORDS.test(`${newer.title} ${newer.lead}`) ? 5 : 0,
    surprise: older.category !== newer.category ? 3 : 0,
    weight: older.significance === 'defining' ? 6 : older.milestone || older.significance !== 'routine' ? 3 : 0,
  };
  const total = Object.values(parts).reduce((sum, part) => sum + part, 0);
  return { score: Math.round(Math.min(100, total)), parts, main, others };
}
