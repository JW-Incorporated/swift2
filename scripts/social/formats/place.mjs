#!/usr/bin/env node
// Takes one finished piece out of a folder and puts it into the checkout as a draft: its queue item and
// its pictures, nothing else. The workflow then opens one PR for it with the repo's commit-and-pr action.
// Serves both planners: a story or a carousel of make.mjs, and a reel of the reel planner, whose video goes
// to the store (a public file from then on) only here, after every check.
//
//   node scripts/social/formats/place.mjs reels --dir <reels>            which reels may become drafts
//   node scripts/social/formats/place.mjs put --dir <folder> --id <id>   one piece
// The folder holds `<id>/item.json` and its pictures, or `<id>.json`, `<id>.jpg` and `<id>.mp4` for a reel.
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { runMain } from '../../lib/cli.mjs';
import { isMain } from '../../lib/is-main.mjs';
import { checkCarouselDraft, checkReelDraft, checkStoryDraft, isWarningFinding, recentPostedOpeners } from '../check-drafts.mjs';
import { PLANNER, mayOpen } from '../lib/made-by.mjs';
import { REEL_ID_RE, reelDeadline } from '../lib/reel-item.mjs';
import { loadStrategyParams } from '../lib/strategy-params.mjs';
import { add } from '../store-reel.mjs';
import { draftBranches, draftItem, readItems, runGh } from '../lib/piece-memory.mjs';
import { needsCaption } from '../captions/brief.mjs';
import { unwritten } from '../captions/write.mjs';
import { branchOf, historyOf, scoredTooLow, tidiedAway } from './history.mjs';
import { roomFor } from './week.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const CHECKS = { reel: checkReelDraft, carousel: checkCarouselDraft, story: checkStoryDraft };

function readPiece(dir, id) {
  if (!REEL_ID_RE.test(id)) throw new Error(`"${id}" is not the name of a piece`);
  const own = existsSync(path.join(dir, id, 'item.json'));
  const item = JSON.parse(readFileSync(own ? path.join(dir, id, 'item.json') : path.join(dir, `${id}.json`), 'utf8'));
  if ((item.reelId ?? item.pieceId) !== id || !Object.hasOwn(CHECKS, item.mediaKind)) throw new Error(`${id} holds another piece`);
  // Never taken over from a file: an approval, or a judge's record, is written by its own workflow.
  if (item.approval || item.critique) throw new Error(`${id} already carries an approval or scores`);
  return { item: { ...item, madeBy: PLANNER }, from: own ? path.join(dir, id) : dir };
}

/**
 * One second try for a reel whose first draft the judge scored too low and the clean-up then closed (the owner never
 * saw it): a fresh draft of the same film, one more time and no more. Only a lone closed first draft qualifies, so a
 * second try that dies as well, an owner's "no" and a piece held back as a duplicate never come round again.
 * `refused` says whether the PR was judged down and tidied away, not turned down by anybody.
 */
/** Scored below the bar, and not held back by the peer review as a duplicate or as speaking for her: a second try would meet the same. */
export const judgedOnScores = (item) => scoredTooLow(item) && !item.critique.judge.review?.duplicateHit && item.critique.judge.review?.sameAsPast !== true && item.critique.judge.review?.speaksAsTaylor !== true;

export const mayTryAgain = (piece, refused) => Boolean(piece?.pr && piece.drafts === 1 && piece.pr.state === 'CLOSED' && !piece.retry && refused(piece.pr));

/** The reels of a folder that may become drafts now, in their order; each refusal is named. `refused` as in `mayTryAgain`. */
export function reelsToOpen({ dir, history, params, now, env = process.env, log = console.log, refused = () => false }) {
  const ids = [];
  if (!mayOpen('reel', params, env)) return log("no reel: its switch, media.allowedKinds or the owner's plan does not allow it yet"), ids;
  const names = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
  for (const { item } of names.map((id) => readPiece(dir, id)).sort((a, b) => Date.parse(a.item.scheduledAt) - Date.parse(b.item.scheduledAt))) {
    const date = item.scheduledAt.slice(0, 10);
    const before = history.pieces.find((p) => p.kind === 'reel' && p.id === item.reelId);
    // Its first draft held a place in the week; the second try takes that place and does not need another.
    const again = before && mayTryAgain(before, ({ number }) => refused({ number, id: item.reelId }));
    const why = before && !again ? 'it was a draft before'
      : now >= reelDeadline(item) ? 'its time is over'
      : roomFor('reel', date, again ? { pieces: history.pieces.filter((p) => p !== before) } : history, params) <= 0 ? 'the week is full' : null;
    if (why) log(`left out ${item.reelId}: ${why}`);
    else {
      if (again) {
        before.counts = false;
        log(`second try for ${item.reelId}: its first draft was refused by the judge and closed unseen`);
      }
      ids.push(item.reelId);
      history.pieces.push({ kind: 'reel', id: item.reelId, date, counts: true, stories: [] });
    }
  }
  return ids;
}

/** Puts one piece into `root`. Returns `{ branch, paths, title, body }` for the PR. Throws, with nothing uploaded, when a check fails. */
export async function putPiece({ dir, id, root, params, items, openers = [], now, archive, env = process.env, store = add, retry = false }) {
  const { item, from } = readPiece(dir, id);
  const kind = item.mediaKind;
  if (!mayOpen(kind, params, env)) throw new Error(`a ${kind} may not become a draft yet`);
  const noWords = needsCaption(item) && unwritten(item);
  if (noWords) throw new Error(`${id}: ${noWords}`);
  const queueFile = path.join('social', 'queue', `${id}.json`);
  if (kind === 'reel') {
    const sha = createHash('sha256').update(readFileSync(path.join(from, `${id}.mp4`))).digest('hex');
    if (sha !== item.video.sha256) throw new Error(`${id}.mp4 is not the video its item names`);
  }
  // The shape comes before anything is written: `media` then holds only the paths this piece may have.
  const pictures = item.media.map((media) => {
    const file = path.posix.normalize(media);
    if (file !== media || !/^\/social\/library\/(?:reels|carousels|stories)\//.test(file)) throw new Error(`${id} names a picture outside the library`);
    return { file: path.join('apps', 'web', 'public', file), from: path.join(from, path.basename(file)) };
  });
  for (const { file, from: source } of pictures) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await copyFile(source, path.join(root, file));
  }
  const findings = (await CHECKS[kind]({ file: path.join(root, queueFile), data: item }, { allQueue: items.queue, allPosted: items.posted, allFailed: items.failed, openerContext: openers, params, now, root, ...(archive ? { archive } : {}) })).filter((f) => !isWarningFinding(f));
  if (findings.length) throw new Error(findings.join(' | '));
  if (kind === 'reel') await store({ id, video: path.join(from, `${id}.mp4`), poster: path.join(from, `${id}.jpg`) });
  await mkdir(path.dirname(path.join(root, queueFile)), { recursive: true });
  await writeFile(path.join(root, queueFile), `${JSON.stringify(item, null, 2)}\n`);
  return {
    branch: branchOf(item, { retry }), title: `social: ${kind} draft for ${item.scheduledAt.slice(0, 10)} (${id})${retry ? ', second try' : ''}`,
    paths: [queueFile, ...pictures.map((p) => p.file)].map((p) => p.replaceAll('\\', '/')).join(' '),
    body: `TL;DR: a ${kind} that the planner chose by itself, as a draft${retry ? ' (a second try: its first draft was refused by the judge and closed unseen, and there is no third)' : ''}. The judge scores it, then the owner is asked. --- ${item.why ?? ''} Nobody merges this by hand: that would kill the draft (docs/social/format-planner.md).`.replace(/\s+/g, ' '),
  };
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { dir: { type: 'string' }, id: { type: 'string' } } });
  if (!values.dir || !['reels', 'put'].includes(positionals[0]) || (positionals[0] === 'put' && !values.id)) throw new Error('usage: place.mjs reels --dir <folder> | put --dir <folder> --id <id>');
  const params = loadStrategyParams(ROOT);
  const items = readItems(ROOT);
  const common = { dir: path.resolve(values.dir), params, now: Date.now() };
  const repo = () => process.env.GITHUB_REPOSITORY || JSON.parse(runGh(['repo', 'view', '--json', 'nameWithOwner'])).nameWithOwner;
  const refused = ({ number, id }) => judgedOnScores(draftItem({ number, id, repo: repo() })) && tidiedAway({ number, repo: repo() });
  const history = () => historyOf({ items, branches: draftBranches() });
  // Only a reel can have a second try; a story or a carousel makes no extra call to GitHub.
  const retry = () => readPiece(common.dir, values.id).item.mediaKind === 'reel' && mayTryAgain(history().pieces.find((p) => p.kind === 'reel' && p.id === values.id), ({ number }) => refused({ number, id: values.id }));
  const out = positionals[0] === 'reels'
    ? { ids: JSON.stringify(reelsToOpen({ ...common, history: history(), refused })) }
    : await putPiece({ ...common, id: values.id, root: ROOT, items, openers: await recentPostedOpeners(), retry: retry() });
  for (const [name, value] of Object.entries(out)) {
    console.log(`${name}: ${value}`);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${name}=${value}\n`);
  }
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'place-draft' });
