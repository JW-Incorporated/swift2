// The groups and what each one lets us do. The real list is a local file, `groups.json` next to
// the ledger: names, addresses and rules never enter this public repo. ./groups.example.json has
// the shape, with invented groups. A list that is missing, incomplete or the example refuses.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { daysApart } from './days.mjs';

export const RULES_MAX_AGE_DAYS = 30;
/** Our pieces are written in English; a group that talks in another language gets none. */
export const POST_LANGUAGE = 'en';

const oneOf = (...values) => (value) => values.includes(value);
const text = (value) => typeof value === 'string' && value.trim() !== '';
const day = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
const maybe = (check) => Object.assign((value) => value === undefined || check(value), { optional: true });

/** Every field a group may have. Anything else is refused, so a typing error cannot drop a rule. */
const FIELDS = {
  id: (value) => typeof value === 'string' && /^[a-z0-9-]+$/.test(value),
  name: text,
  url: (value) => typeof value === 'string' && /^https:\/\/www\.facebook\.com\/groups\/[\w.-]+$/.test(value),
  access: oneOf('public', 'private'),
  state: oneOf('active', 'paused', 'closed'),
  pausedBecause: maybe(text),
  /** Groups with the same word here share an admin: trouble in one is trouble in all of them. */
  sharedAdmin: maybe(text),
  rulesReadOn: day,
  /** 'part': some rules were only seen in short. The site is never named there. */
  rulesRead: oneOf('full', 'part'),
  rules: (value) => Array.isArray(value) && value.length > 0 && value.every(text),
  /** May a post name the site? */
  site: oneOf('never', 'admin-permission', 'saturdays', 'no-rule-found'),
  /** 'asked' means the admin has not answered yet. */
  permission: maybe((value) => oneOf('none', 'asked', 'granted', 'refused')(value?.state) && (value.state === 'none' || day(value.on))),
  /** 'unclear' is handled as banned. */
  aiText: oneOf('banned', 'unclear', 'no-rule-found'),
  /** 'unknown' when nobody has checked which language the group talks in. */
  language: (value) => value === 'unknown' || (typeof value === 'string' && /^[a-z]{2}$/.test(value)),
  everyDays: (value) => Number.isInteger(value) && value >= 7,
};

/** Problems with a list of groups; [] when it can be used. */
export function groupListProblems(list) {
  const groups = list?.groups;
  if (!Array.isArray(groups) || groups.length === 0) return ['the list holds no groups'];
  const problems = groups.flatMap((group, index) => {
    const label = `group ${group?.id ?? index + 1}`;
    if (typeof group !== 'object' || group === null) return [`${label} is not a group`];
    const wrong = Object.entries(FIELDS).filter(([field, check]) => !check(group[field])).map(([field]) => `${label}: "${field}" is missing or wrong`);
    const unknown = Object.keys(group).filter((field) => !Object.hasOwn(FIELDS, field)).map((field) => `${label}: "${field}" is not a known field`);
    if (group.state === 'paused' && !group.pausedBecause) wrong.push(`${label}: a paused group needs "pausedBecause"`);
    if (group.site === 'admin-permission' && !group.permission) wrong.push(`${label}: "permission" is missing`);
    return [...wrong, ...unknown];
  });
  for (const field of ['id', 'url']) if (new Set(groups.map((group) => group?.[field])).size !== groups.length) problems.push(`two groups have the same ${field}`);
  return problems;
}

export const groupsPath = (dir) => path.join(dir, 'groups.json');

/** The real groups. Throws when there is no list, it is broken, or it is still the example. */
export function loadGroups(dir) {
  let list;
  try {
    list = JSON.parse(readFileSync(groupsPath(dir), 'utf8'));
  } catch (error) {
    throw new Error(`the list of groups at ${groupsPath(dir)} could not be read`, { cause: error });
  }
  const problems = groupListProblems(list);
  if (list.example) problems.push('this is the example list, with invented groups');
  if (problems.length) throw new Error(`the list of groups cannot be used: ${problems.join('; ')}`);
  return list.groups;
}

export const groupById = (id, groups) => groups.find((group) => group.id === id) ?? null;
/** This group and every group that shares its admin. */
export const sameAdmin = (group, groups) => groups.filter((other) => other.id === group.id || (group.sharedAdmin && other.sharedAdmin === group.sharedAdmin));
export const rulesAge = (group, onDay) => daysApart(group.rulesReadOn, onDay);
