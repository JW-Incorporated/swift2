// A new caption for a planner's reel or carousel that the judge refused, written with the judge's reasons for the
// same film or slides. Called by rewrite-drafts.mjs in the rewrite steps of social-draft-judge.yml, whose next judge
// pass then scores it. At most MAX_REWRITES in a draft's life (lib/rescue-plan.mjs, docs/decisions.md 2026-12-23);
// after that the rescue job takes over. Writes no score and no approval.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { callClaude } from '../../lib/claude-call.mjs';
import { recentPostedOpeners } from '../check-drafts.mjs';
import { carouselFactIssues } from '../lib/carousel-facts.mjs';
import { isCarouselItem } from '../lib/carousel-item.mjs';
import { JUDGE_DIMENSIONS, JUDGE_MIN_SCORE, bodyHash } from '../lib/judge-rubric.mjs';
import { plannerMade } from '../lib/made-by.mjs';
import { MAX_REWRITES, heldOnPictures, rewritesSpent } from '../lib/rescue-plan.mjs';
import { peerHoldLines, peerHoldName } from '../lib/rewrite-reasons.mjs';
import { readItems } from '../lib/piece-memory.mjs';
import { loadArchive } from '../links/stories.mjs';
import { briefOf, needsCaption } from './brief.mjs';
import { budgetOf, unwritten, withCaption, writeCaption } from './write.mjs';
import { recentCaptions } from './recent.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
/** Two calls at most for one rewrite. */
export const TRIES = 2;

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
  if (rewritesSpent(item) >= MAX_REWRITES) return same('skipped', `already rewritten ${MAX_REWRITES} times: the rewrite cap is spent`);
  if (heldOnPictures(item, reasons)) return same('skipped', 'the judge refused the pictures, and no caption mends that');
  let written;
  // A try counts once the model has answered (rewrite-drafts.mjs counts `rejected`, and `invalid` with `answered`).
  // While it has said nothing that could be read, because it is down, capped, its output was no JSON, or the piece
  // could not be read, no try was made: `unavailable`.
  let answered = false;
  const asked = async (call) => {
    const answer = await claude(call);
    if (answer.status === 'ok') answered = true;
    return answer;
  };
  try {
    const with_ = await around(now().getTime());
    written = await writeCaption(await brief(item, with_), {
      ...with_, claude: asked, now: now().getTime(), name: item.reelId ?? item.pieceId, tries: TRIES, budget: budgetOf(0, TRIES),
      judged: { body: item.body, reasons: [...failed.map((d) => `${d} ${scores[d]} of 5: ${reasons[d] ?? 'no reason given'}`), ...peerHoldLines(peer)] },
      check: async (body) => (isCarouselItem(item) ? carouselFactIssues({ ...item, body }, with_.archive) : []),
    });
  } catch (err) {
    return answered ? { item, outcome: { status: 'invalid', reason: err.message, answered: true } } : same('unavailable', err.message);
  }
  if (written.status !== 'ok') return same(answered ? 'rejected' : 'unavailable', written.why);
  const next = withCaption(item, written, { now, more: { afterJudge: { fromBodyHash: bodyHash(item.body), failed: [...failed, ...peer.map(peerHoldName)], round: rewritesSpent(item) + 1 } } });
  delete next.critique; // its scores were for the old words
  return { item: next, outcome: { status: 'ok', failed: [...failed, ...peer.map(peerHoldName)], changes: 'a new caption for the same pictures' } };
}
