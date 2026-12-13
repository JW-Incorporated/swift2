// The builder: one piece, for one group, on one day. It returns a post, or the reasons why there
// is none. Every protection is asked here, and asked again right before the post (./recheck.mjs).
// Pure: the archive, the ledger and the clock come in as arguments.
//
// A post is text and nothing else. The photos in the archive belong to agencies and
// photographers; a credit line is not permission to post them in a group.
import { daysApart } from './days.mjs';
import { evidenceFor, sourceProblems, unproved } from './facts.mjs';
import { usedPosts } from './ledger.mjs';
import { groupReasons, pieceReasons, siteReasons, stopReasons } from './limits.mjs';
import { inSeason } from './pieces.mjs';
import { POST_LANGUAGE } from './registry.mjs';
import { sameWords, SITE_LINES, textProblems } from './text-rules.mjs';

const MONTH = new Intl.DateTimeFormat('en-US', { month: 'long', timeZone: 'UTC' });
const iso = ({ year, month, day }) => [year, month, day ?? 1].map((part) => String(part).padStart(2, '0')).join('-');

export const postIdOf = (day, group, piece) => `${day}-${group.id}-${piece.id}`;
/** A piece made of dated lines can say where the dates come from. A plain question has no use for the site. */
export const canCarrySiteLine = ({ type }) => type === 'timeline' || type === 'then-now';

function rowLine({ story: slug, say, label }, dates, stories) {
  const { date } = stories.get(slug);
  if (dates === 'none') return `${label}: ${say}`;
  return `${dates === 'month' ? `${MONTH.format(new Date(iso(date)))} ` : ''}${date.year}: ${say}`;
}

/** {years:slug} becomes the whole years between that story and the day of the post. */
function fill(text, day, stories) {
  return text.replace(/\{years:([\w-]+)\}/g, (_slot, slug) => {
    const { date } = stories.get(slug);
    const then = iso(date);
    if (!date.day || then.slice(5) !== day.slice(5)) throw new Error(`{years:${slug}} only works on the day itself`);
    return String(Number(day.slice(0, 4)) - date.year);
  });
}

function factProblems(piece, wording, stories) {
  const problems = [];
  const prose = [wording.open, wording.close].filter(Boolean).join('\n\n').replace(/\{years:[\w-]+\}/g, 'some');
  const tell = (missing, where) => missing.length && problems.push(`not in its sources (${where}): ${missing.join(', ')}`);
  tell(unproved(prose, evidenceFor(piece.facts, stories), piece.own), 'text');
  for (const line of piece.rows ?? []) {
    const facts = piece.facts.filter(({ story }) => story === line.story);
    const text = [line.label, line.say].filter(Boolean).join(' | ');
    tell(facts.length ? unproved(text, evidenceFor(facts, stories), piece.own) : [line.story], 'line');
  }
  return problems;
}

/**
 * `{ post, reasons }`. `post` is null when there is any reason against it. `site: true` asks for
 * a post that names the site. `groups` is the whole list: groups can share an admin.
 */
export function buildPost({ group, groups, piece, wording = 0, day, now, events, stories, site = false }) {
  const reasons = [...stopReasons(events, now), ...groupReasons(group, day, events, groups)];
  if (group.language !== POST_LANGUAGE) reasons.push(`${group.name} does not talk in English, or nobody has checked`);
  // Our facts come from a model as much as our sentences do, so there is nothing to offer here.
  if (group.aiText !== 'no-rule-found') reasons.push(`${group.name} bans AI text, or may ban it`);
  reasons.push(...pieceReasons(piece, wording, day, events));
  if (!inSeason(piece, day)) return { post: null, reasons: [...reasons, `"${piece.id}" is out of season on ${day}`] };
  const sources = sourceProblems(piece.facts, stories);
  reasons.push(...sources);
  if (sources.length) return { post: null, reasons };

  if (site) reasons.push(...siteReasons(group, day, events, now), ...(canCarrySiteLine(piece) ? [] : [`"${piece.id}" has no place for the site`]));
  const words = piece.wordings[wording];
  if (!words) return { post: null, reasons: [...reasons, `"${piece.id}" has no wording ${wording}`] };
  reasons.push(...factProblems(piece, words, stories));

  const before = usedPosts(events);
  const siteLine = site ? SITE_LINES[before.filter((post) => post.namesSite).length % SITE_LINES.length] : null;
  const rows = (piece.rows ?? []).map((row) => rowLine(row, piece.dates, stories)).join('\n');
  const [open, close] = [words.open, words.close ?? ''].map((part) => fill(part, day, stories));
  const text = [open, rows, siteLine, close].filter(Boolean).join('\n\n');
  const prose = [open, close].filter(Boolean).join('\n\n');

  reasons.push(...textProblems(text, { siteLine }).map((problem) => `the text ${problem}`));
  if (sameWords(prose, before.map((post) => post.prose))) reasons.push('the wording is too close to an earlier post');
  const post = { postId: postIdOf(day, group, piece), day, groupId: group.id, pieceId: piece.id, why: piece.why, wording, text, prose, namesSite: site };
  return { post: reasons.length ? null : post, reasons };
}

/** What the ledger keeps of an offered post: enough for every limit, and nothing about who answered. */
export const offeredEvent = ({ postId, day, groupId, pieceId, wording, prose, namesSite }, at) =>
  ({ event: 'offered', at, postId, day, groupId, pieceId, wording, prose, namesSite });

export const lastPostDaysAgo = (group, day, events) => {
  const last = usedPosts(events).findLast(({ groupId }) => groupId === group.id);
  return last ? daysApart(last.day, day) : Infinity;
};
