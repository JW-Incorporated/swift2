// The counts of one day of group comments, the only thing about the groups that goes into the
// public repo: social/metrics/groups/<YYYY-MM-DD>.json, read by scripts/social/learning/collect.mjs
// (groupsBlock). Numbers and a date, never a name, a text or an address: countsOnly builds the file
// from those five keys alone and refuses anything else in them. A day without a file is "no data".
import { execFile } from 'node:child_process';
import { localDate } from '../../../knowledge/fb-export-helpers.mjs';

export const REPO = 'JW-Incorporated/swift2';
export const COUNT_KEYS = ['date', 'offered', 'pressed', 'removals', 'warnings'];
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Exactly the five keys, a real date and whole numbers from 0 up. Anything else throws. */
export function countsOnly(value) {
  if (typeof value?.date !== 'string' || !DATE.test(value.date)) throw new Error('the counts need a date like 2026-12-31');
  const out = { date: value.date };
  for (const key of COUNT_KEYS.slice(1)) {
    if (!Number.isSafeInteger(value[key]) || value[key] < 0) throw new Error(`the count "${key}" is not a whole number`);
    out[key] = value[key];
  }
  return out;
}

export const countPath = (date) => `social/metrics/groups/${countsOnly({ date, offered: 0, pressed: 0, removals: 0, warnings: 0 }).date}.json`;
export const countText = (counts) => `${JSON.stringify(countsOnly(counts), null, 2)}\n`;

/** `marks` holds what the owner marked on each card of the day: 'posted', 'skipped' or null. */
export function dayCounts({ date, marks, events }) {
  const on = (name) => events.filter(({ event, at }) => event === name && localDate(new Date(at)) === date).length;
  return countsOnly({ date, offered: marks.length, pressed: marks.filter((mark) => mark === 'posted').length, removals: on('removed'), warnings: on('warning') });
}

const runGh = (args) => new Promise((resolve, reject) => {
  execFile('gh', args, { windowsHide: true, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => (error ? reject(Object.assign(new Error(`gh ${args[0]} failed`), { stderr: String(stderr) })) : resolve(String(stdout))));
});

/** On main already? Only a clear 404 says no; anything else stops the push. */
async function onMain(gh, date) {
  try { await gh(['api', `repos/${REPO}/contents/${countPath(date)}?ref=main`, '--jq', '.sha']); return true; } catch (error) {
    if (/HTTP 404/.test(error.stderr ?? '')) return false;
    throw error;
  }
}

/**
 * Lands the files the way growth-snapshot.yml lands social/metrics: a branch, one pull request,
 * auto-merge once `build` is green. Through the owner's own `gh` on this PC, so no key is stored
 * here. Returns the dates that are on main or on their way, and the pull request (or null).
 */
export async function pushCounts(days, { gh = runGh, stamp = Date.now() } = {}) {
  const fresh = [];
  for (const counts of days) if (!(await onMain(gh, counts.date))) fresh.push(countsOnly(counts));
  if (!fresh.length) return { dates: days.map(({ date }) => date), pr: null };
  const dates = fresh.map(({ date }) => date).join(', ');
  const branch = `groups-metrics/${fresh.at(-1).date}-${stamp}`;
  const sha = (await gh(['api', `repos/${REPO}/git/ref/heads/main`, '--jq', '.object.sha'])).trim();
  await gh(['api', '-X', 'POST', `repos/${REPO}/git/refs`, '-f', `ref=refs/heads/${branch}`, '-f', `sha=${sha}`, '--silent']);
  for (const counts of fresh) {
    await gh(['api', '-X', 'PUT', `repos/${REPO}/contents/${countPath(counts.date)}`, '-f', `message=groups: counts of ${counts.date}`, '-f', `content=${Buffer.from(countText(counts)).toString('base64')}`, '-f', `branch=${branch}`, '--silent']);
  }
  const pr = (await gh(['pr', 'create', '--repo', REPO, '--base', 'main', '--head', branch, '--title', `groups: counts of ${dates}`, '--body', 'Daily counts of the fan-group comments from the PC: offered, posted by the owner, removals, warnings. Numbers only (docs/social/group-comments.md).'])).trim().split('\n').at(-1);
  // The pull request is open now: a second one tomorrow would only bring the same files again.
  const armed = await gh(['pr', 'merge', pr, '--repo', REPO, '--squash', '--auto', '--delete-branch']).then(() => true, () => false);
  return { dates: days.map(({ date }) => date), pr, armed };
}
