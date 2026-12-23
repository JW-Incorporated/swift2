// The owner's block in the Monday brief: what the reels, swipe posts and stories of the last seven whole days
// became, and why some were turned down. After the first approved pieces nobody looks at one before it goes
// out, so this is where he sees that drafts never get through. Keeps no list of its own: it reads the draft
// PRs, the reel planner's artifacts, social/{posted,failed} and the feedback ledger.
// Node's own modules only: weekly-brief.mjs runs where nothing is installed.
import { fromBranch, tidiedAway } from '../formats/history.mjs';
import { ARTIFACT, WORKFLOW } from '../planner/memory.mjs';
import { DRAFT_LABEL } from './draft-prs.mjs';
import { JUDGE_DIMENSIONS, JUDGE_MIN_SCORE } from './judge-rubric.mjs';
import { LANE_SWITCHES } from './made-by.mjs';
import { failedPeerChecks } from './peer-review.mjs';
import { draftItem, madeByRuns, readItems, runGh } from './piece-memory.mjs';
import { hasOwnLane, strictReview } from './reel-item.mjs';
import { specificOnly } from './rewrite-reasons.mjs';

const DAY_MS = 86_400_000;
const MOST_DRAFTS = 300;
const MOST_REASONS = 5;
const NAMES = { reel: 'Reels', carousel: 'Swipe posts', story: 'Stories' };
// Every platform a piece of these kinds can go to (REEL_TARGETS): one that is missing here reads "undefined" in his brief.
const PLATFORMS = { instagram: 'Instagram', facebook: 'Facebook', tiktok: 'TikTok', youtube: 'YouTube' };
const FOLDERS = { reels: 'reel', carousels: 'carousel', stories: 'story' };
const TOO_LOW = { onVoice: 'does not sound like a fan', specific: 'too vague or not backed up', formula: 'stock phrases', notEmbarrassed: 'not good enough for our name' };
const PEER_NO = { duplicate: 'tells a story another post already has', engaging: 'a fan would scroll past it', voice: 'does not sound like a fan' };

const idOf = (item) => item.reelId ?? item.pieceId;
/** Text of a person or a script inside a message: one short line without markup. */
const plain = (text, most = 90) => {
  const line = String(text ?? '').replace(/[`*_~|<>[\]@\\]/g, '').replace(/\s+/g, ' ').trim();
  return line.length > most ? `${line.slice(0, most - 1).trimEnd()}…` : line;
};
const nameOf = (item, id) => `"${plain(item?.title ?? item?.slides?.[0]?.title ?? id.replace(/-(?!\d\d(?:-|$))/g, ' '), 60)}"`;
/**
 * Why the judge holds a piece back, in his words; `''` when it passed. The four scores, and since 2026-12-17 the peer
 * review, which is the gate: until 2026-12-23 a piece it held as a repeat counted as passed and "still on the way",
 * and one it held as not engaging was turned down with no reason at all. A draft from before the peer review has none
 * on record and is read by its scores alone.
 */
function heldOn(item) {
  const judge = item.critique.judge;
  const low = JUDGE_DIMENSIONS.filter((d) => judge.scores?.[d] < JUDGE_MIN_SCORE).map((d) => TOO_LOW[d]);
  // "judge onVoice 3/5" is a low score again, and "not reviewed" only follows a repeat: neither is a reason of its own.
  const peer = !judge.review ? [] : failedPeerChecks(judge, { strict: strictReview(item) }).filter((p) => p.check === 'facts' || (!/^judge /.test(p.why) && p.why !== 'not reviewed'))
    .map((p) => PEER_NO[p.check] ?? (specificOnly(judge) ? 'not specific enough for a piece nobody ticks' : 'a fact is not backed up by its sources'));
  return [...new Set([...low, ...peer])].join(', ');
}

function notSent({ failureReason = '', unconfirmed }) {
  if (unconfirmed || /could not be (?:confirmed|found out)/.test(failureReason)) return 'nobody could tell whether it went out, so look at the account';
  if (failureReason.startsWith('stale')) return 'its time ran out before it was sent';
  return failureReason.startsWith('refused') ? 'something changed after the approval' : 'the platform did not take it';
}

/** The kinds whose lane the poster has on: both switches, as the lanes read them. */
export const kindsOn = (params, env) => Object.keys(NAMES).filter((kind) => env[LANE_SWITCHES[kind]] === 'true' && params.media.allowedKinds.includes(kind));

/** The seven whole days (UTC) before the day of `now`: on a Monday, Monday to Sunday. */
export function weekBefore(now) {
  const end = Math.floor(now / DAY_MS) * DAY_MS;
  return { start: end - 7 * DAY_MS, end };
}

/** The pieces one draft PR holds, `{ kind, id }`. The planner's by its branch, others by their files; a photo draft holds none. */
function piecesOf(pr) {
  const named = fromBranch({ ref: pr.headRefName, date: pr.createdAt.slice(0, 10) });
  if (named) return [named];
  const files = pr.files.map(({ path }) => path);
  const folder = files.map((f) => /\/social\/library\/(reels|carousels|stories)\//.exec(f)?.[1]).find(Boolean);
  if (!folder) return [];
  const ids = files.map((f) => /^social\/queue\/([^/]+)\.json$/.exec(f)?.[1]).filter(Boolean);
  return (ids.length ? ids : [pr.headRefName.split('/').at(-1)]).map((id) => ({ kind: FOLDERS[folder], id }));
}

/** `{ kind: { made, passed, approved, posted, down, waiting } }` for the kinds in `on`. Throws when anything cannot be read: a zero would be a lie. */
export function readWeek({ root, on, now, feedback = [], repo, gh = runGh }) {
  const { start, end } = weekBefore(now);
  const inside = (at) => Date.parse(at) >= start && Date.parse(at) < end;
  const items = readItems(root);
  if (!items.posted.length) throw new Error('social/posted is empty');
  const records = (name) => items[name].map(({ data }) => data).filter(hasOwnLane);
  const [sent, failed] = [records('posted'), records('failed')];

  const prs = JSON.parse(gh(['pr', 'list', '--state', 'all', '--label', DRAFT_LABEL, '--limit', String(MOST_DRAFTS), '--search', `created:>=${new Date(start).toISOString().slice(0, 10)}`, '--json', 'number,headRefName,state,createdAt,files']));
  if (!Array.isArray(prs) || prs.length >= MOST_DRAFTS) throw new Error('GitHub gave no full list of the draft PRs');
  const pieces = new Map();
  // A piece can have a closed draft and a later one: the live one speaks for it.
  for (const pr of prs.filter((p) => inside(p.createdAt)).sort((a, b) => (a.state === 'CLOSED') - (b.state === 'CLOSED'))) {
    for (const { kind: guess, id } of piecesOf(pr)) {
      const item = draftItem({ number: pr.number, id, repo, gh });
      if (item && !hasOwnLane(item)) continue;
      const kind = item?.mediaKind ?? guess;
      const key = `${kind} ${id}`;
      if (!on.includes(kind) || pieces.has(key)) continue;
      const no = feedback.find((row) => row.action === 'reject' && row.pr === pr.number && (row.file === '*' || row.file === `social/queue/${id}.json`));
      const judged = Boolean(item?.critique?.judge?.sig);
      const held = judged ? heldOn(item) : '';
      const low = held !== '';
      const closed = pr.state === 'CLOSED';
      const why = no ? `you said no: ${plain(no.reason) || 'no reason given'}`
        : low ? `the judge: ${held}`
        : closed ? (tidiedAway({ number: pr.number, repo, gh }) ? 'nobody approved it within two days' : 'the draft was closed') : null;
      // His message only comes after the judge's pass, and his no takes the item out of the draft.
      pieces.set(key, { kind, id, item, passed: judged ? !low : Boolean(no), approved: Boolean(item?.approval) && !closed, why });
    }
  }
  if (on.includes('reel')) {
    for (const { name, date } of madeByRuns({ workflow: WORKFLOW, prefix: ARTIFACT, repo, days: 8, now, gh })) {
      const id = name.slice(ARTIFACT.length);
      if (inside(date) && !pieces.has(`reel ${id}`)) pieces.set(`reel ${id}`, { kind: 'reel', id, why: 'it was made but never became a draft' });
    }
  }

  return Object.fromEntries(on.map((kind) => {
    const made = [...pieces.values()].filter((p) => p.kind === kind);
    const posted = new Map();
    for (const r of sent.filter((s) => s.mediaKind === kind && inside(s.postedAt))) posted.set(idOf(r), [...(posted.get(idOf(r)) ?? []), r]);
    const lost = failed.filter((r) => r.mediaKind === kind && inside(r.failedAt ?? r.lastAttemptAt));
    const over = (id) => [...sent, ...failed].some((r) => r.mediaKind === kind && idOf(r) === id);
    return [kind, {
      made: made.length,
      passed: made.filter((p) => p.passed).length,
      approved: made.filter((p) => p.approved).length,
      posted: [...posted].map(([id, list]) => ({ name: nameOf(list[0], id), links: list.map(({ platform, url }) => ({ platform, url })) })),
      down: [...made.filter((p) => p.why).map((p) => `${nameOf(p.item, p.id)} (${p.why})`), ...lost.map((r) => `${nameOf(r, idOf(r))}, not on ${PLATFORMS[r.platform]} (${notSent(r)})`)],
      waiting: made.filter((p) => !p.why && !over(p.id)).length,
    }];
  }));
}

const day = (ms) => new Date(ms).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });

/** The block as he reads it. */
export function renderWeek(week, now) {
  const { start, end } = weekBefore(now);
  const kinds = Object.entries(week);
  const lines = kinds.filter(([, w]) => w.made && !w.posted.length).map(([kind, w]) => `**${NAMES[kind]} are not getting out: ${w.made} made, none posted.**`);
  lines.push(`**${kinds.map(([kind]) => NAMES[kind]).join(', ')}, ${day(start)} to ${day(end - DAY_MS)}**`);
  for (const [kind, w] of kinds) {
    lines.push(`${NAMES[kind]}: ${w.made} made, ${w.passed} passed the judge, ${w.approved} approved, ${w.posted.length} posted${w.waiting ? `, ${w.waiting} still on the way` : ''}`);
    // A story is gone after a day, and its address with it.
    const where = ({ platform, url }) => (url && kind !== 'story' ? `[${PLATFORMS[platform]}](${url})` : PLATFORMS[platform]);
    if (w.posted.length) lines.push(`- Posted: ${w.posted.map(({ name, links }) => `${name} on ${links.map(where).join(', ')}`).join('; ')}`);
    if (w.down.length) lines.push(`- Turned down or not sent: ${w.down.slice(0, MOST_REASONS).join('; ')}${w.down.length > MOST_REASONS ? `; and ${w.down.length - MOST_REASONS} more` : ''}`);
  }
  return lines.join('\n');
}

/** The finished block; `''` while every kind is off. Never throws: the brief goes out without the numbers, and says so. */
export function weekBlock({ params, env = process.env, now = Date.now(), log = console.error, ...rest }) {
  const on = kindsOn(params, env);
  if (!on.length) return '';
  try {
    return renderWeek(readWeek({ on, now, repo: env.GITHUB_REPOSITORY, ...rest }), now);
  } catch (err) {
    log(`::warning::week-funnel: ${String(err.message).split('\n')[0]}`);
    return `**${on.map((kind) => NAMES[kind]).join(', ')}:** this week's numbers could not be read, so none are shown. That does not mean nothing was made or posted.`;
  }
}
