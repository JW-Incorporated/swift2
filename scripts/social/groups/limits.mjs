// When nothing may go out, and when this group or this piece may not: pure functions over the
// ledger. Each returns a list of reasons; an empty list means yes.
import { daysApart, isSaturday, utcDayOf } from './days.mjs';
import { usedPosts } from './ledger.mjs';
import { RULES_MAX_AGE_DAYS, rulesAge, sameAdmin } from './registry.mjs';

const HOUR_MS = 3_600_000;
const WARNING_STOP_MS = 24 * HOUR_MS;
const WEEK = 7;
/** The same piece may come back in another group after this many days, in other words. */
export const PIECE_REST_DAYS = 28;

/** The whole tool: a Facebook warning of the last 24 hours, or a ledger that was started again less than a week ago. */
export function stopReasons(events, now) {
  const reasons = [];
  const warning = events.findLast(({ event, at }) => event === 'warning' && now - Date.parse(at) < WARNING_STOP_MS);
  if (warning) reasons.push(`Facebook gave a warning at ${warning.at}. Nothing goes out for 24 hours`);
  const start = events.find(({ event }) => event === 'started');
  if (start?.again && now - Date.parse(start.at) < WEEK * 24 * HOUR_MS) reasons.push(`the ledger was started again at ${start.at}. Nothing goes out for a week`);
  return reasons;
}

/** Trouble in this group, or in one that shares its admin, that no person has cleared yet. */
function openTrouble(group, groups, events) {
  const family = sameAdmin(group, groups);
  const ids = family.map(({ id }) => id);
  const last = events.findLast(({ event, groupId }) => ids.includes(groupId) && ['removed', 'warning', 'resumed'].includes(event));
  const reasons = [];
  if (last && last.event !== 'resumed') reasons.push(`${last.event === 'removed' ? 'a post was removed' : 'there was a warning'} in ${last.groupId}. ${group.name} is paused until a person has looked`);
  else if (!last && events.find(({ event }) => event === 'started')?.again) reasons.push(`the ledger was started again. ${group.name} waits until a person has cleared it`);
  const waiting = usedPosts(events).findLast(({ groupId, postId }) => ids.includes(groupId) && events.some((event) => event.event === 'pending' && event.postId === postId));
  const answered = waiting && events.slice(events.findLastIndex(({ event, postId }) => event === 'pending' && postId === waiting.postId) + 1)
    .some(({ event, postId, groupId }) => (event === 'posted' && postId === waiting.postId) || (ids.includes(groupId) && ['removed', 'resumed'].includes(event)));
  if (waiting && !answered) reasons.push(`a post in ${waiting.groupId} still waits for its admin`);
  const asked = family.find(({ permission }) => permission?.state === 'asked');
  if (asked) reasons.push(`the admin of ${asked.id} has not answered our question yet`);
  return reasons;
}

/** A group: its state, the age of its rules, open trouble, and the weekly and daily limits. */
export function groupReasons(group, day, events, groups) {
  const reasons = [];
  if (group.state !== 'active') reasons.push(`${group.name} is ${group.state}${group.pausedBecause ? `: ${group.pausedBecause}` : ''}`);
  const age = rulesAge(group, day);
  if (!(age >= 0 && age <= RULES_MAX_AGE_DAYS)) reasons.push(`the rules of ${group.name} were read on ${group.rulesReadOn}; read them again first`);
  reasons.push(...openTrouble(group, groups, events));

  const used = usedPosts(events);
  if (used.some((post) => post.day === day)) reasons.push(`one group post a day: ${day} has its card already`);
  const gap = Math.max(WEEK, group.everyDays);
  if (used.some((post) => post.groupId === group.id && Math.abs(daysApart(post.day, day)) < gap)) reasons.push(`${group.name} has a post less than ${gap} days away`);
  return reasons;
}

/** A piece: never in two groups on one day, not again within PIECE_REST_DAYS, and never in the same words. */
export function pieceReasons(piece, wording, day, events) {
  const before = usedPosts(events).filter(({ pieceId }) => pieceId === piece.id);
  const reasons = [];
  if (before.some((post) => post.day === day)) reasons.push(`"${piece.id}" is in another group on the same day`);
  else if (before.some((post) => Math.abs(daysApart(post.day, day)) < PIECE_REST_DAYS)) reasons.push(`"${piece.id}" went out less than ${PIECE_REST_DAYS} days ago`);
  if (before.some((post) => post.wording === wording)) reasons.push(`"${piece.id}" was used in these words before`);
  return reasons;
}

/**
 * May this post name the site, at this moment? The group's rule first. On top of it, in every
 * group: only when its rules were read in full, never in our first post there, and never twice
 * in a row. A Saturday must be one in New York and in UTC.
 */
export function siteReasons(group, day, events, now) {
  const reasons = [];
  if (group.site === 'saturdays') {
    if (!isSaturday(day) || !isSaturday(utcDayOf(now))) reasons.push(`${group.name} allows promotion on Saturdays only, and it is not Saturday in both New York and UTC`);
  } else if (group.site === 'admin-permission') {
    if (!(group.permission?.state === 'granted' && daysApart(group.permission.on, day) >= 0)) reasons.push(`${group.name} wants the admin's permission first, and we do not have it`);
  } else if (group.site !== 'no-rule-found') reasons.push(`${group.name} does not allow promotion`);
  if (group.rulesRead !== 'full') reasons.push(`the rules of ${group.name} were read only in part`);
  const last = usedPosts(events).findLast(({ groupId }) => groupId === group.id);
  if (!last) reasons.push('our first post in a group never names the site');
  else if (last.namesSite) reasons.push(`our last post in ${group.name} named the site`);
  return reasons;
}
