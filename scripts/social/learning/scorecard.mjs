// `scorecard` job of routine-fable-thursday-learning.yml: the week's numbers in
// Tree's channel, sent by the same webhook sender as the Monday brief
// (weekly-brief.mjs sendWeeklyBrief). It needs only the collect job, so it goes
// out even when Fable's run fails. A second, optional message names the best 3
// and worst 3 pieces of the week; the owner may react to it, nothing waits on it.
//
//   node scripts/social/learning/scorecard.mjs --weekly <weekly.json>
import { readFileSync } from 'node:fs';

const CHANNEL_NAMES = { instagram: 'Instagram', facebook: 'Facebook', x: 'X', tiktok: 'TikTok', threads: 'Threads', youtube: 'YouTube', reddit: 'Reddit', discord: 'Discord', other: 'other', unknown: 'unknown' };
const n = (v) => (v === null || v === undefined ? 'not measured' : String(v));
const plain = (text, most = 70) => {
  const line = String(text ?? '').replace(/[`*_~|<>[\]@\\]/g, '').replace(/\s+/g, ' ').trim();
  return line.length > most ? `${line.slice(0, most - 1).trimEnd()}…` : line;
};

function sum(pieces, key) {
  const values = pieces.map((p) => p[key]).filter((v) => typeof v === 'number');
  return values.length ? values.reduce((a, b) => a + b, 0) : null;
}

/** The scorecard message. */
export function renderScorecard(w) {
  const lines = [`**Thursday numbers, ${w.week}** (${w.window.start.slice(0, 10)} to ${w.window.end.slice(0, 10)}, before the end day)`];
  const v = w.visits;
  const hasSplit = v.byChannel && Object.keys(v.byChannel).length > 0;
  const split = hasSplit ? ` (${Object.entries(v.byChannel).sort((a, b) => b[1] - a[1]).map(([c, x]) => `${CHANNEL_NAMES[c] ?? c} ${x}`).join(', ')})` : '';
  lines.push(`Site visits from social: **${n(v.total)}**${split}`);
  if (!hasSplit && v.total !== null) lines.push('- not split by channel yet');
  if (v.total === null && v.note) lines.push(`- ${plain(v.note, 160)}`);
  const s = w.site;
  if (s.visitors === null && s.pageviews === null) lines.push(`Site: not measured (${plain(s.note, 120)})`);
  else lines.push(`Site: ${n(s.visitors)} visitors, ${n(s.pageviews)} pageviews, ${n(s.searchPageviews)} from search${s.topReferrers?.length ? `; top referrers ${s.topReferrers.slice(0, 3).map((r) => `${plain(r.referrer, 30)} ${r.pageviews}`).join(', ')}` : ''}`);
  if (w.followers) lines.push(`Followers: ${Object.entries(w.followers).map(([p, f]) => `${CHANNEL_NAMES[p] ?? p} ${n(f?.end)} (${typeof f?.delta === 'number' ? (f.delta >= 0 ? `+${f.delta}` : f.delta) : 'n/a'})`).join(', ')}`);
  else lines.push('Followers: not measured');
  if (w.posts) lines.push(`Posts: ${Object.entries(w.posts).filter(([k]) => k !== 'total').map(([p, c]) => `${CHANNEL_NAMES[p] ?? p} ${c}`).join(', ')}`);
  const p = w.pieces;
  lines.push(`Pieces with numbers: ${p.length}; reach ${n(sum(p, 'reach'))}, views ${n(sum(p, 'views'))}, shares ${n(sum(p, 'shares'))}, saves ${n(sum(p, 'saves'))}, follows ${n(sum(p, 'follows'))}`);
  if (w.pipeline) {
    for (const [kind, k] of Object.entries(w.pipeline)) lines.push(`${kind}: ${k.made} made, ${k.passed} passed, ${k.approved} approved, ${k.posted.length} posted`);
  } else lines.push(`Pipeline: ${plain(w.pipelineNote, 160)}`);
  const g = w.groups;
  lines.push(g.days ? `Groups: ${g.offered} comments offered, ${g.pressed} used, ${g.removals} removals, ${g.warnings} warnings (${g.days} days reported)${g.confirmed === null || g.confirmed === undefined ? '' : `; ${g.confirmed} read back on the page, ${g.stillUp ?? 0} still up a day later with ${g.reactions ?? 0} reactions and ${g.replies ?? 0} replies`}` : 'Groups: no data (the PC sent no counts)');
  lines.push('', "Fable reads these numbers next and decides this week's changes on its own.");
  return lines.join('\n');
}

const scoreOf = (p) => (typeof p.views === 'number' ? p.views : typeof p.reach === 'number' ? p.reach : null);

/** Best 3 and worst 3 by views (reach when a platform gives no views). `''` with fewer than 6 measured pieces, or when all score the same. */
export function renderBestWorst(w) {
  const ranked = w.pieces.filter((p) => scoreOf(p) !== null).sort((a, b) => scoreOf(b) - scoreOf(a));
  if (ranked.length < 6 || scoreOf(ranked[0]) === scoreOf(ranked.at(-1))) return '';
  const line = (p) => `- ${plain(p.campaign ?? p.postId, 60)}${p.url ? ` <${p.url}>` : ''} (${CHANNEL_NAMES[p.platform] ?? p.platform}, ${p.mediaKind}): ${scoreOf(p)} ${typeof p.views === 'number' ? 'views' : 'reach'}`;
  return [`**Best 3 and worst 3 of ${w.week}** (react if you like; nothing waits on it)`, 'Best:', ...ranked.slice(0, 3).map(line), 'Worst:', ...ranked.slice(-3).reverse().map(line)].join('\n');
}

function flag(argv, name) {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
}

async function main(argv = process.argv.slice(2)) {
  const weekly = JSON.parse(readFileSync(flag(argv, 'weekly'), 'utf8'));
  const { sendWeeklyBrief } = await import('../weekly-brief.mjs');
  const messages = [renderScorecard(weekly), renderBestWorst(weekly)].filter(Boolean).map((content) => ({ content }));
  const result = await sendWeeklyBrief(messages);
  if (result.status === 'unconfigured') {
    console.log('thursday scorecard: SOCIAL_APPROVAL_WEBHOOK_URL is not configured; nothing sent.');
    return 0;
  }
  console.log(`thursday scorecard: ${result.delivered.length} part(s) sent, ${result.failed.length} failed.`);
  for (const f of result.failed) console.error(`thursday scorecard: part ${f.message}/${f.chunk}: ${f.error}`);
  return result.failed.length ? 1 : 0;
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/social/learning/scorecard.mjs')) {
  const { runMain } = await import('../../lib/cli.mjs');
  runMain(main, { name: 'thursday-scorecard' });
}
