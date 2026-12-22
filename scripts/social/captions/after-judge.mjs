// One new caption for a planner's reel or carousel that the judge refused, written with the judge's reasons for the
// same film or slides. Called by rewrite-drafts.mjs in the rewrite step of social-draft-judge.yml, whose second judge
// pass then scores it; a second refusal ends the draft as before. Writes no score and no approval.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { callClaude } from '../../lib/claude-call.mjs';
import { recentPostedOpeners } from '../check-drafts.mjs';
import { carouselFactIssues } from '../lib/carousel-facts.mjs';
import { isCarouselItem } from '../lib/carousel-item.mjs';
import { JUDGE_DIMENSIONS, JUDGE_MIN_SCORE, bodyHash } from '../lib/judge-rubric.mjs';
import { plannerMade } from '../lib/made-by.mjs';
import { peerHoldLines, peerHoldName } from '../lib/rewrite-reasons.mjs';
import { readItems } from '../lib/piece-memory.mjs';
import { loadArchive } from '../links/stories.mjs';
import { briefOf, needsCaption } from './brief.mjs';
import { budgetOf, unwritten, withCaption, writeCaption } from './write.mjs';
import { recentCaptions } from './recent.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
/** Two calls at most, once in the life of a draft. */
export const TRIES = 2;
/** What is wrong with the pictures themselves (reel-judge.mjs): no caption mends that. */
const NOT_THE_WORDS = /^(?:framesReadable|onScreenTextMatches|noSiteError) failed/;

/** Is this the kind of piece whose caption a model wrote, and still the model's own words, with no approval on it? Only then may it be written again. */
export const mayRewrite = (item) => plannerMade(item) && needsCaption(item) && Boolean(item.captionBy) && unwritten(item) === null && !item.approval;

/** The archive, the recent captions and the rules' records, from this checkout: main, and never the draft. */
async function surroundings(now) {
  const items = readItems(ROOT);
  return { archive: await loadArchive(), posted: items.posted.map(({ data }) => data), openers: await recentPostedOpeners(), recent: recentCaptions({ items, branches: [], now }) };
}

/** Same shape as rewriteItem: `{ item, outcome }`. The note stays in `captionBy`, because a planner's `critique` may hold the judge's record and nothing else. */
export async function rewriteAfterJudge(item, { reasons = {}, peer = [], claude = callClaude, now = () => new Date(), around = surroundings, brief = briefOf } = {}) {
  const same = (status, reason) => ({ item, outcome: { status, reason } });
  const scores = item.critique?.judge?.scores ?? {};
  const failed = JUDGE_DIMENSIONS.filter((d) => Number.isInteger(scores[d]) && scores[d] < JUDGE_MIN_SCORE);
  // `peer`: what the peer review held back and new words can mend (lib/rewrite-reasons.mjs).
  if (!failed.length && !peer.length) return same('skipped', 'no failing judge record to rewrite from');
  if (item.captionBy.afterJudge) return same('skipped', 'already rewritten once — the one-rewrite cap is spent');
  if (failed.some((d) => NOT_THE_WORDS.test(reasons[d] ?? ''))) return same('skipped', 'the judge refused the pictures, and no caption mends that');
  let written;
  try {
    const with_ = await around(now().getTime());
    written = await writeCaption(await brief(item, with_), {
      ...with_, claude, now: now().getTime(), name: item.reelId ?? item.pieceId, tries: TRIES, budget: budgetOf(0, TRIES),
      judged: { body: item.body, reasons: [...failed.map((d) => `${d} ${scores[d]} of 5: ${reasons[d] ?? 'no reason given'}`), ...peerHoldLines(peer)] },
      check: async (body) => (isCarouselItem(item) ? carouselFactIssues({ ...item, body }, with_.archive) : []),
    });
  } catch (err) {
    return same('invalid', err.message);
  }
  if (written.status !== 'ok') return same('rejected', written.why);
  const next = withCaption(item, written, { now, more: { afterJudge: { fromBodyHash: bodyHash(item.body), failed: [...failed, ...peer.map(peerHoldName)] } } });
  delete next.critique; // its scores were for the old words
  return { item: next, outcome: { status: 'ok', failed: [...failed, ...peer.map(peerHoldName)], changes: 'a new caption for the same pictures' } };
}
