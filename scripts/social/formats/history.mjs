// What the planner of stories and carousels remembers: everything that was a piece, in social/{queue,posted,failed}
// or in a draft PR (lib/piece-memory.mjs). The name of a draft's branch says what it is about, its queue item which
// stories it told, and how it was closed says who turned it down.
import { hasOwnLane } from '../lib/reel-item.mjs';
import { JUDGE_DIMENSIONS, JUDGE_MIN_SCORE } from '../lib/judge-rubric.mjs';
import { peerHolds } from '../lib/rewrite-reasons.mjs';
import { DRAFT_PREFIX, draftBranches, draftItem, readItems, runGh } from '../lib/piece-memory.mjs';
import { RETIRED_PREFIX } from '../retire-stale-drafts.mjs';
import { THEME_REST_DAYS } from './themes.mjs';

const DATE = '(\\d{4}-\\d\\d-\\d\\d)';
const STORY_RE = new RegExp(`^${DRAFT_PREFIX}story-${DATE}(?:-([a-z0-9-]+)-vs-([a-z0-9-]+))?$`);
const CAROUSEL_RE = new RegExp(`^${DRAFT_PREFIX}carousel-([a-z0-9-]+)-${DATE}$`);
const PIECE_RE = new RegExp(`^carousel-([a-z0-9-]+)-${DATE}$`);
const REEL_RE = new RegExp(`^${DRAFT_PREFIX}reel-([a-z0-9-]+?)(-retry)?$`);
/** The branch of a second try: the first one stays on GitHub after its PR is closed, and a name is used once. */
export const RETRY_SUFFIX = '-retry';
const DAY_MS = 86_400_000;
/** No rest is longer than a theme's, so an older draft needs no look inside. */
const LOOK_INSIDE_DAYS = THEME_REST_DAYS + 7;

export const carouselId = (theme, date) => `carousel-${theme}-${date}`;
export function branchOf(item, { retry = false } = {}) {
  const pair = item.slides?.[0]?.kind === 'pick' ? `-${item.slides[0].eraId}-vs-${item.slides[0].otherEraId}` : '';
  return `${DRAFT_PREFIX}${item.mediaKind === 'reel' ? `reel-${item.reelId}${retry ? RETRY_SUFFIX : ''}` : `${item.pieceId}${pair}`}`;
}

/** A queue item or a record as the history keeps it. */
export function fromItem(item) {
  const slide = item.slides?.[0];
  return {
    kind: item.mediaKind, id: item.reelId ?? item.pieceId, date: item.scheduledAt.slice(0, 10), counts: true, stories: item.sources ?? [],
    ...(slide?.kind === 'pick' ? { pair: [slide.eraId, slide.otherEraId], title: slide.title } : {}),
    ...(item.mediaKind === 'carousel' ? { theme: PIECE_RE.exec(item.pieceId)?.[1], body: item.body } : {}),
  };
}

/** What the name of a planner's draft branch says, or null for any other branch. */
export function fromBranch({ ref, date }) {
  const [story, carousel, reel] = [STORY_RE, CAROUSEL_RE, REEL_RE].map((re) => re.exec(ref));
  if (story) return { kind: 'story', id: `story-${story[1]}`, date: story[1], stories: [], ...(story[2] ? { pair: [story[2], story[3]] } : {}) };
  if (carousel) return { kind: 'carousel', id: carouselId(carousel[1], carousel[2]), date: carousel[2], stories: [], theme: carousel[1] };
  return reel ? { kind: 'reel', id: reel[1], date, stories: [], ...(reel[2] ? { retry: true } : {}) } : null;
}

/**
 * Did the judge refuse it for its words: a score below the bar, or held back by the peer review as not engaging, not
 * in a fan's voice or (strict bar, every fact supported) not specific enough (lib/rewrite-reasons.mjs)? Its record has to be signed, as in rescue-refused-draft.mjs.
 */
export const scoredTooLow = (item) => {
  const judge = item?.critique?.judge;
  return Boolean(judge?.sig) && (JUDGE_DIMENSIONS.some((d) => Number.isInteger(judge.scores?.[d]) && judge.scores[d] < JUDGE_MIN_SCORE) || peerHolds(item).length > 0);
};

/** Was this closed PR only tidied away by the 48-hour clean-up? This repo is public, so only our own comments count. */
export function tidiedAway({ number, repo, gh = runGh }) {
  const comments = JSON.parse(gh(['api', `repos/${repo}/issues/${number}/comments?per_page=100`]));
  return comments.some(({ body, user, author_association: who }) => body.startsWith(RETIRED_PREFIX) && (user?.type === 'Bot' || ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(who)));
}

/**
 * `{ pieces }`, each piece once. `counts`: does it hold its place in the week? A refused one gives it back. One that the
 * clean-up closed does not: nobody looked at it, and a second one would meet the same. `judgedDown`: the judge and
 * not the owner turned it down. `reels` are the reel planner's entries, for the stories they told.
 */
export function historyOf({ items, branches, reels = [], today, readDraft = () => null, tidied = () => false }) {
  const pieces = new Map();
  for (const { data } of Object.values(items).flat()) if (hasOwnLane(data)) pieces.set(`${data.mediaKind} ${data.reelId ?? data.pieceId}`, fromItem(data));
  // A day can have a closed draft and a later one: the live one speaks for it.
  for (const pr of [...branches].sort((a, b) => (a.state === 'CLOSED') - (b.state === 'CLOSED'))) {
    const named = fromBranch(pr);
    if (!named) continue;
    // A reel can have a first draft and a second try: the count is what bounds the tries (place.mjs, `mayTryAgain`).
    const known = pieces.get(`${named.kind} ${named.id}`);
    if (known) {
      if (named.kind === 'reel' && known.drafts) known.drafts += 1;
      continue;
    }
    const recent = !today || Date.parse(today) - Date.parse(pr.date) <= LOOK_INSIDE_DAYS * DAY_MS;
    const item = recent ? readDraft({ number: pr.number, id: named.id }) : null;
    const closed = pr.state === 'CLOSED';
    const cleaned = closed && recent && tidied(pr);
    pieces.set(`${named.kind} ${named.id}`, { ...named, ...(item ? fromItem(item) : {}), counts: !closed || cleaned, ...(named.kind === 'reel' ? { drafts: 1, pr: { number: pr.number, state: pr.state } } : {}), ...(scoredTooLow(item) && (!closed || cleaned) ? { judgedDown: true } : {}) });
  }
  const made = reels.map(({ id, date, stories }) => ({ kind: 'made', id, date, counts: false, stories }));
  return { pieces: [...pieces.values(), ...made] };
}

/** The history from the repo and GitHub. Throws when any of it cannot be read: guessing would repeat pieces. */
export function readHistory({ root, today, reels, gh = runGh, repo = process.env.GITHUB_REPOSITORY }) {
  const name = repo || JSON.parse(gh(['repo', 'view', '--json', 'nameWithOwner'])).nameWithOwner;
  const items = readItems(root);
  return { items, history: historyOf({ items, branches: draftBranches(gh), reels, today, readDraft: (draft) => draftItem({ ...draft, repo: name, gh }), tidied: ({ number }) => tidiedAway({ number, repo: name, gh }) }) };
}
