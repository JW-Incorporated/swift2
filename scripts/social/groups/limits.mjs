// When nothing may go out, and when this group or this piece may not: pure functions over the
// ledger. Each returns a list of reasons; an empty list means yes.
import { daysApart, isSaturday, utcDayOf } from './days.mjs';
import { usedPosts } from './ledger.mjs';
import { RULES_MAX_AGE_DAYS, rulesAge, sameAdmin } from './registry.mjs';

const HOUR_MS = 3_600_000;
/** At least this long after a Facebook warning, and then until a person has cleared it. */
const WARNING_STOP_MS = 72 * HOUR_MS;
/**
 * The hours, in UTC, in which a post may name the site in a group with promotion on Saturdays only.
 * From 08:00 it is Saturday on the US West Coast, and until 22:00 it still is in Central Europe, in
 * summer and in winter. For the West Coast that is midnight to 2 pm (3 pm in summer).
 */
const SATURDAY_FROM = 8;
const SATURDAY_UNTIL = 22;
const WEEK = 7;
/** Days between our first posts in two groups: hellos on days in a row look like a campaign. */
const FIRST_POST_GAP_DAYS = 3;
/** The site is named rarely: after this many posts in a group without it, and once in so many days in all. */
const POSTS_BEFORE_SITE = 3;
const SITE_REST_DAYS = 28;
/** The same piece may come back in another group after this many days, in other words. */
export const PIECE_REST_DAYS = 28;

/** The whole tool: a Facebook warning that is younger than 72 hours or that nobody has cleared, or a ledger that was started again less than a week ago. */
export function stopReasons(events, now) {
  const reasons = [];
  const index = events.findLastIndex(({ event }) => event === 'warning');
  const warning = events[index];
  if (warning && now - Date.parse(warning.at) < WARNING_STOP_MS) reasons.push(`Facebook gave a warning at ${warning.at}. Nothing goes out for 72 hours`);
  if (warning && !events.slice(index).some(({ event }) => event === 'cleared')) reasons.push(`nobody has cleared the Facebook warning of ${warning.at} yet`);
  const start = events.find(({ event }) => event === 'started');
  if (start?.again && now - Date.parse(start.at) < WEEK * 24 * HOUR_MS) reasons.push(`the ledger was started again at ${start.at}. Nothing goes out for a week`);
  return reasons;
}

/** Trouble in this group, or in one that shares its admin, that no person has cleared yet. */
function openTrouble(group, groups, events) {
  const family = sameAdmin(group, groups);
  const ids = family.map(({ id }) => id);
  const last = events.findLast(({ event, groupId }) => ids.includes(groupId) && ['removed', 'resumed'].includes(event));
  const reasons = [];
  if (last && last.event !== 'resumed') reasons.push(`a post was removed in ${last.groupId}. ${group.name} is paused until a person has looked`);
  else if (!last && events.find(({ event }) => event === 'started')?.again) reasons.push(`the ledger was started again. ${group.name} waits until a person has cleared it`);
  const waiting = usedPosts(events).findLast(({ groupId, postId }) => ids.includes(groupId) && events.some((event) => event.event === 'pending' && event.postId === postId));
  const answered = waiting && events.slice(events.findLastIndex(({ event, postId }) => event === 'pending' && postId === waiting.postId) + 1)
    .some(({ event, postId, groupId }) => (event === 'posted' && postId === waiting.postId) || (ids.includes(groupId) && ['removed', 'resumed'].includes(event)));
  if (waiting && !answered) reasons.push(`a post in ${waiting.groupId} still waits for its admin`);
  const asked = family.find(({ permission }) => permission?.state === 'asked');
  if (asked) reasons.push(`the admin of ${asked.id} has not answered our question yet`);
  return reasons;
}

/** A group: its state, the age of its rules, open trouble, the weekly and daily limits, and the days between two first posts. */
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
  if (!used.some((post) => post.groupId === group.id)) {
    const firsts = used.filter((post, index) => used.findIndex(({ groupId }) => groupId === post.groupId) === index);
    if (firsts.some((post) => Math.abs(daysApart(post.day, day)) < FIRST_POST_GAP_DAYS)) reasons.push(`our first post in another group is less than ${FIRST_POST_GAP_DAYS} days away`);
  }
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

/** Is it time to name the site again? Rarely, whatever the group allows. */
export function siteRestReasons(group, day, events) {
  const used = usedPosts(events);
  const mine = used.filter(({ groupId }) => groupId === group.id);
  const reasons = [];
  if (mine.length - 1 - mine.findLastIndex((post) => post.namesSite) < POSTS_BEFORE_SITE) reasons.push(`${group.name} gets ${POSTS_BEFORE_SITE} posts without the site first`);
  if (used.some((post) => post.namesSite && Math.abs(daysApart(post.day, day)) < SITE_REST_DAYS)) reasons.push(`a post named the site less than ${SITE_REST_DAYS} days ago`);
  return reasons;
}

/**
 * May this post name the site, at this moment? The group's rule first. On top of it, in every
 * group: only when its rules were read in full, and only rarely (siteRestReasons). A Saturday has fixed hours, see SATURDAY_FROM.
 */
export function siteReasons(group, day, events, now) {
  const reasons = [];
  if (group.site === 'saturdays') {
    const hour = new Date(now).getUTCHours();
    if (!isSaturday(day) || !isSaturday(utcDayOf(now)) || hour < SATURDAY_FROM || hour >= SATURDAY_UNTIL) reasons.push(`${group.name} allows promotion on Saturdays only, and we keep to ${SATURDAY_FROM}:00 to ${SATURDAY_UNTIL}:00 UTC`);
  } else if (group.site === 'admin-permission') {
    if (!(group.permission?.state === 'granted' && daysApart(group.permission.on, day) >= 0)) reasons.push(`${group.name} wants the admin's permission first, and we do not have it`);
  } else if (group.site !== 'no-rule-found') reasons.push(`${group.name} does not allow promotion`);
  if (group.rulesRead !== 'full') reasons.push(`the rules of ${group.name} were read only in part`);
  return [...reasons, ...siteRestReasons(group, day, events)];
}
