// The link engine: for a new story, the older stories it truly echoes, best first, or nothing.
// Pure: it takes stories and returns pairs and refusals. Files and the network are find-pairs.mjs's.
import { factGate } from './fact-gate.mjs';
import { countHeadlineWords, indexArchive, linksBetween } from './links.mjs';
import { recentUse } from './recent-use.mjs';
import { BAR, scorePair } from './score.mjs';
import { sentenceFor } from './sentence.mjs';
import { daysBetween } from './text.mjs';
import { mentions, unknownNames } from './vocabulary.mjs';

const SAME_EVENT_DAYS = 3;

export function createEngine({ archive, vocabulary, live = [], clues = [], threads = [], posts = [] }) {
  const extra = unknownNames(live, vocabulary);
  const cache = new Map();
  const mentionsOf = (story) => {
    if (!cache.has(story.id)) cache.set(story.id, mentions(story, vocabulary, extra));
    return cache.get(story.id);
  };
  const context = { mentionsOf, index: indexArchive(archive, mentionsOf), wordCounts: countHeadlineWords(archive), clues, threads };

  function judge(older, newer) {
    const links = linksBetween(older, newer, context);
    const { score, parts, main, others } = scorePair(older, newer, links, context);
    if (!main) return null;
    const sentence = sentenceFor(main, older, newer);
    const pair = { older, newer, score, parts, link: main, others, sentence };
    const used = recentUse(older, posts);
    if (older.hold) return { ...pair, refused: `the older story is held: ${older.hold}` };
    if (newer.hold) return { ...pair, refused: `the new story is held: ${newer.hold}` };
    if (used) return { ...pair, refused: `the older story was posted in the last 60 days (${used})` };
    if (score < BAR) return { ...pair, refused: `below the bar (${score} of ${BAR})` };
    const problems = factGate({ sentence, link: main, older, newer });
    return problems.length ? { ...pair, refused: `fact gate: ${problems.join('; ')}` } : { ...pair, refused: null };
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
 * one piece of news (the live item and the vault story of the same event are one).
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

/** Two pairs tell the same news when their new stories are days apart and their older ones share the event. */
const sameNews = (a, b) =>
  Math.abs(daysBetween(a.newer.date, b.newer.date)) <= SAME_EVENT_DAYS && Math.abs(daysBetween(a.older.date, b.older.date)) <= SAME_EVENT_DAYS;
