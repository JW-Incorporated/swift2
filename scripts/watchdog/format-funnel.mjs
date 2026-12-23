// Where the drafts of one format stopped and where its posts went: the lines under the funnel of
// check-format-output.mjs, in the daily watchdog log and in its alerts. Pure, read-only, no AI.
//
// Why (2026-12-23): the funnel line said "11 drafted (3 merged, 6 closed unmerged, 2 open), 2 published" and
// stopped there. Why the others died stood only in the judge's comments on closed PRs, and to rebuild the
// funnel of the 14 days to 12-23 a person had to read 42 of them. Nothing counted a platform either: of 41
// posted records none was on TikTok or YouTube, and no check could have said so, because the outcome alarm
// reads Instagram, X and Facebook only. A reel that skips TikTok or YouTube leaves no record at all.
//
// So the same check now also says, per format: how many pieces came out on each platform the format goes to,
// how many drafts the judge and the peer review held, on which checks, and which open drafts have a hold as
// the judge's last word (they will not post as they stand, and the 48-hour clean-up closes them). It opens no
// alert of its own and changes no verdict: a 0 on one platform is shown, not alarmed.
import { checkOf } from './check-judge-pass-rate.mjs';

/**
 * The platforms a format is sent to. A photo or news post is a pair: Instagram and X. The other three are the lanes'
 * own lists (REEL_TARGETS, CAROUSEL_TARGETS, STORY_TARGETS), written out so that a watchdog script does not load the
 * posting side; the test fails when a lane gains a platform that is missing here.
 */
export const PLATFORMS_OF = Object.freeze({ photo: ['instagram', 'x'], news: ['instagram', 'x'], reel: ['instagram', 'facebook', 'tiktok', 'youtube'], carousel: ['instagram', 'facebook'], story: ['instagram'] });
const NAMES = { instagram: 'Instagram', x: 'X', facebook: 'Facebook', tiktok: 'TikTok', youtube: 'YouTube' };
const MOST_CHECKS = 4;

/**
 * The lines for one format. `prs`: its draft PRs of the look-back, `[{ number, state }]`. `posted`: its posted
 * records of the look-back, `[{ piece, platform }]`. `verdicts`: the judge's last word on each draft,
 * `[{ pr, ok, holds }]` (verdictsOfPr in check-judge-pass-rate.mjs); null when it could not be read, undefined
 * when nobody asked for it.
 */
export function funnelDetail(format, { prs = [], posted = [], verdicts }) {
  const pieces = (platform) => new Set(posted.filter((p) => p.platform === platform).map((p) => p.piece)).size;
  const lines = [`Pieces published, by platform: ${(PLATFORMS_OF[format] ?? []).map((p) => `${NAMES[p] ?? p} ${pieces(p)}`).join(', ')}.`];
  if (verdicts === undefined) return lines;
  if (verdicts === null) return [...lines, 'What the judge decided could not be read this time.'];
  const mine = new Set(prs.map((p) => p.number));
  const byPr = new Map();
  for (const v of verdicts) if (mine.has(v.pr)) byPr.set(v.pr, [...(byPr.get(v.pr) ?? []), v]);
  const held = [...byPr].filter(([, list]) => list.some((v) => !v.ok));
  lines.push(`Judge and peer review: ${byPr.size} of these drafts judged, ${byPr.size - held.length} passed, ${held.length} held in whole or in part.`);
  if (!held.length) return lines;
  const counts = new Map();
  for (const [, list] of held) for (const check of new Set(list.flatMap((v) => (v.ok ? [] : v.holds.map(checkOf))))) counts.set(check, (counts.get(check) ?? 0) + 1);
  const top = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  lines.push(`Held on (drafts per check): ${top.slice(0, MOST_CHECKS).map(([check, n]) => `${check} ${n}`).join(', ')}${top.length > MOST_CHECKS ? `, and ${top.length - MOST_CHECKS} more` : ''}.`);
  const stuck = prs.filter((p) => p.state === 'OPEN' && held.some(([number]) => number === p.number)).map((p) => `#${p.number}`);
  if (stuck.length) lines.push(`Open with a hold as the judge's last word, so they will not post as they stand: ${stuck.join(', ')}.`);
  return lines;
}
