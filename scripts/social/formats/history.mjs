// What was made, shown or turned down before. Two sources, so no list of our own has to be kept on main:
// the items in social/{queue,posted,failed}, and the branches of the draft PRs, whose names say what is in
// them. A branch is remembered after its PR was closed, so a piece the owner refused does not come back.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { DRAFT_LABEL } from '../lib/draft-prs.mjs';
import { hasOwnLane } from '../lib/reel-item.mjs';

const PREFIX = 'tree/draft/';
const DATE = '(\\d{4}-\\d\\d-\\d\\d)';
const STORY_RE = new RegExp(`^${PREFIX}story-${DATE}(?:-([a-z0-9-]+)-vs-([a-z0-9-]+))?$`);
const CAROUSEL_RE = new RegExp(`^${PREFIX}carousel-([a-z0-9-]+)-${DATE}$`);
const PIECE_RE = new RegExp(`^carousel-([a-z0-9-]+)-${DATE}$`);
const REEL_RE = new RegExp(`^${PREFIX}reel-([a-z0-9-]+)$`);
/** Over a year of drafts. A full page means some are missing, and then nothing may be planned. */
const MAX_PRS = 1000;

export const carouselId = (theme, date) => `carousel-${theme}-${date}`;
export function branchOf(item) {
  const pair = item.slides?.[0]?.kind === 'pick' ? `-${item.slides[0].eraId}-vs-${item.slides[0].otherEraId}` : '';
  return `${PREFIX}${item.mediaKind === 'reel' ? `reel-${item.reelId}` : `${item.pieceId}${pair}`}`;
}

/** Every draft PR there was, `{ ref, state, date }`. Throws when GitHub does not say: guessing would repeat pieces. */
export function draftBranches(gh = (args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 })) {
  const prs = JSON.parse(gh(['pr', 'list', '--state', 'all', '--label', DRAFT_LABEL, '--limit', String(MAX_PRS), '--json', 'headRefName,state,createdAt']));
  if (prs.length >= MAX_PRS) throw new Error('too many draft PRs to read them all');
  return prs.map(({ headRefName, state, createdAt }) => ({ ref: headRefName, state, date: createdAt.slice(0, 10) }));
}

export function readItems(root) {
  return Object.fromEntries(['queue', 'posted', 'failed'].map((name) => {
    const dir = path.join(root, 'social', name);
    const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.json')) : [];
    return [name, files.map((f) => ({ file: path.join(dir, f), data: JSON.parse(readFileSync(path.join(dir, f), 'utf8')) }))];
  }));
}

/** A queue item or a record as the history keeps it. */
export function fromItem(item) {
  const date = item.scheduledAt.slice(0, 10);
  const slide = item.slides?.[0];
  return {
    kind: item.mediaKind, id: item.reelId ?? item.pieceId, date, counts: true, stories: item.sources ?? [],
    ...(slide?.kind === 'pick' ? { pair: [slide.eraId, slide.otherEraId] } : {}),
    ...(item.mediaKind === 'carousel' ? { theme: PIECE_RE.exec(item.pieceId)?.[1] } : {}),
  };
}
function fromBranch({ ref, state, date }) {
  const counts = state !== 'CLOSED';
  const [story, carousel, reel] = [STORY_RE, CAROUSEL_RE, REEL_RE].map((re) => re.exec(ref));
  if (story) return { kind: 'story', id: `story-${story[1]}`, date: story[1], counts, stories: [], ...(story[2] ? { pair: [story[2], story[3]] } : {}) };
  if (carousel) return { kind: 'carousel', id: carouselId(carousel[1], carousel[2]), date: carousel[2], counts, stories: [], theme: carousel[1] };
  return reel ? { kind: 'reel', id: reel[1], date, counts, stories: [] } : null;
}

/** `{ pieces }`, each piece once; `reels` are the entries of the reel planner's ledger, for the stories they told. */
export function historyOf({ items, branches, reels = [] }) {
  const pieces = new Map();
  for (const { data } of Object.values(items).flat()) if (hasOwnLane(data)) pieces.set(`${data.mediaKind} ${data.reelId ?? data.pieceId}`, fromItem(data));
  for (const piece of branches.map(fromBranch)) if (piece && !pieces.has(`${piece.kind} ${piece.id}`)) pieces.set(`${piece.kind} ${piece.id}`, piece);
  const made = reels.map(({ id, date, stories }) => ({ kind: 'made', id, date, counts: false, stories }));
  return { pieces: [...pieces.values(), ...made] };
}
