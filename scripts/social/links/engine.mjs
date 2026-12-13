// The link engine: for a new story, the older stories it truly echoes, best first, or nothing.
// Pure: it takes stories and returns pairs and refusals. Files and the network are find-pairs.mjs's.
import { factGate } from './fact-gate.mjs';
import { countHeadlineWords, indexArchive, linksBetween } from './links.mjs';
import { recentUse } from './recent-use.mjs';
import { BAR, scorePair } from './score.mjs';
import { sentenceFor } from './sentence.mjs';
import { daysBetween } from './text.mjs';
import { mentions, possibleMentions, unknownNames } from './vocabulary.mjs';

const SAME_EVENT_DAYS = 3;

export function createEngine({ archive, vocabulary, live = [], clues = [], threads = [], posts = [] }) {
  const extra = unknownNames(live, vocabulary);
  const cache = new Map();
  const mentionsOf = (story) => {
    if (!cache.has(story.id)) cache.set(story.id, mentions(story, vocabulary, extra));
    return cache.get(story.id);
  };
  const context = {
    mentionsOf,
    index: indexArchive(archive, (story) => mentionsOf(story).keys()),
    possible: indexArchive(archive, (story) => possibleMentions(story, vocabulary, extra)),
    wordCounts: countHeadlineWords(archive),
    clues,
    threads,
  };

  function judge(older, newer) {
    const links = linksBetween(older, newer, context);
    const { score, parts, main, others } = scorePair(older, newer, links, context);
    if (!main) return null;
    const sentence = sentenceFor(main, older, newer);
    const headlineNames = [...mentionsOf(newer).values()].filter(({ field }) => field === 'title').map(({ name }) => name);
    const pair = { older, newer, score, parts, link: main, others, sentence, headlineNames };
    const used = recentUse(older, posts);
    const waiting = recentUse(newer, posts.filter(({ queued }) => queued));
    if (older.hold) return { ...pair, refused: `the older story is held: ${older.hold}` };
    if (newer.hold) return { ...pair, refused: `the new story is held: ${newer.hold}` };
    if (used) return { ...pair, refused: `the older story is in a post of the last 60 days or in the queue (${used})` };
    if (waiting) return { ...pair, refused: `the new story is in the queue already (${waiting})` };
    if (score < BAR) return { ...pair, refused: `below the bar (${score} of ${BAR})` };
    const problems = factGate({ sentence, link: main, older, newer });
    if (problems.length) return { ...pair, refused: `fact gate: ${problems.join('; ')}` };
    const bare = [['older', older], ['new', newer]].find(([, { photo }]) => !photo);
    if (bare) return { ...pair, refused: `the ${bare[0]} story has no photo we may use` };
    return { ...pair, refused: null };
  }

  /** `{ pairs, refused }` for one new story, each best first. */
  function pairsFor(newer) {
    const judged = archive.map((older) => judge(older, newer)).filter(Boolean).sort((a, b) => b.score - a.score || daysBetween(a.older.date, b.older.date));
    return { pairs: judged.filter(({ refused }) => !refused), refused: judged.filter(({ refused }) => refused) };
  }

  return { pairsFor, judge, mentionsOf };
}

/**
 * The best set over many new stories: no older story twice, no name twice, and one pair for
 * one piece of news (the live item and the vault story of the same event are one, and so are two
 * headlines about one awards night).
 */
export function pickSet(pairs, limit = Infinity) {
  const picked = [];
  for (const pair of [...pairs].sort((a, b) => b.score - a.score)) {
    const clash = picked.some(
      (other) =>
        other.older.id === pair.older.id ||
        other.newer.id === pair.newer.id ||
        (pair.link.name && other.link.name === pair.link.name) ||
        sameNews(other, pair),
    );
    if (!clash) picked.push(pair);
    if (picked.length === limit) break;
  }
  return picked;
}

/** Two pairs tell the same news when their new stories are days apart, and their headlines share a name or their older stories the event. */
const sameNews = (a, b) =>
  Math.abs(daysBetween(a.newer.date, b.newer.date)) <= SAME_EVENT_DAYS &&
  (Math.abs(daysBetween(a.older.date, b.older.date)) <= SAME_EVENT_DAYS || a.headlineNames.some((name) => b.headlineNames.includes(name)));
