// The media kit as a Markdown page and as one self-contained HTML file (no script, no outside
// file, prints to one or two pages). Same kit in, same bytes out. A kit below the floor is stamped
// as a draft on every page. Spec: docs/specs/2026-12-24-sponsor.md.

const num = (v) => (v === null || v === undefined ? '-' : v.toLocaleString('en-US'));
const signed = (v) => (v === null || v === undefined ? '-' : `${v > 0 ? '+' : ''}${v.toLocaleString('en-US')}`);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** Only our own https addresses become links; anything else is printed as text. */
const safeUrl = (u) => (typeof u === 'string' && /^https:\/\/[\w.-]+(\/[\w@./-]*)?$/.test(u) ? u : null);

const DRAFT = 'DRAFT, not for sending';
const ACCOUNT_HEAD = ['Account', 'Followers', '30 days', '90 days', 'Posts, 30 days', 'Handle'];
const REACH_HEAD = ['Account', 'Pieces measured', 'Views', 'Accounts reached', 'Likes', 'Comments', 'Shares', 'Saves'];

const accountRow = (a) => [a.label, num(a.followers), signed(a.change30d), signed(a.change90d), num(a.posts30d), a.handle ?? '-'];
const reachRow = (a) => [a.label, num(a.engagement30d.pieces), num(a.engagement30d.views), num(a.engagement30d.reach), num(a.engagement30d.likes), num(a.engagement30d.comments), num(a.engagement30d.shares), num(a.engagement30d.saves)];
const measured = (kit) => kit.accounts.filter((a) => a.engagement30d?.pieces > 0);
const siteLine = (kit) => (kit.site
  ? `Site: ${num(kit.site.visitors)} visitors and ${num(kit.site.pageviews)} pageviews in the week ending ${kit.site.weekEnding} (Vercel Web Analytics).`
  : kit.ready ? 'Site traffic: on request.' : 'Site traffic is not in the committed data; pass --evidence to include it.');
const totalLine = (kit) => (kit.totalFollowers === null
  ? 'No follower count is committed yet.'
  : `${num(kit.totalFollowers)} followers across ${kit.countedAccounts.join(', ')}. A dash is a number we do not collect yet, never a zero.`);

const mdTable = (head, rows) => [`| ${head.join(' | ')} |`, `|${head.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.join(' | ')} |`)];

export function renderMediaKitMarkdown(kit) {
  const reach = measured(kit);
  const lines = [
    `# ${kit.name}: media kit`,
    '',
    ...(kit.ready ? [] : [`> **${DRAFT}.** ${kit.reasons.join(' ')}`, '']),
    `${kit.tagline}`,
    '',
    `${kit.url} · numbers as of ${kit.asOf ?? 'no snapshot'}`,
    '',
    `**${kit.disclaimer}**`,
    '',
    '## Who reads us',
    '',
    kit.audience,
    '',
    '## Audience',
    '',
    totalLine(kit),
    '',
    ...mdTable(ACCOUNT_HEAD, kit.accounts.map(accountRow)),
    '',
    siteLine(kit),
    '',
    '## What the last 30 days reached',
    '',
    ...(reach.length ? mdTable(REACH_HEAD, reach.map(reachRow)) : ['No piece from the last 30 days has a measured result yet.']),
    '',
    ...(kit.partnerRules.length ? ['## How we work with partners', '', ...kit.partnerRules.map((r) => `- ${r}`), ''] : []),
    `Contact: ${kit.contact}`,
  ];
  return `${lines.join('\n')}\n`;
}

const htmlTable = (head, rows) => `<div class="scroll"><table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => `<t${i ? 'd' : 'h scope="row"'}>${esc(c)}</t${i ? 'd' : 'h'}>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const link = (u, text) => (safeUrl(u) ? `<a href="${esc(u)}">${esc(text)}</a>` : esc(text));

const CSS = `:root{color-scheme:light dark;--ink:#1c1917;--soft:#57534e;--line:#d6d3d1;--paper:#fafaf9;--card:#fff;--mark:#7c2d12}
@media (prefers-color-scheme:dark){:root{--ink:#f5f5f4;--soft:#a8a29e;--line:#44403c;--paper:#0c0a09;--card:#1c1917;--mark:#fdba74}}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:60rem;margin:0 auto;padding:1.5rem 1rem 3rem}h1{font-size:clamp(1.6rem,5vw,2.4rem);line-height:1.15;margin:.2rem 0 .5rem}
h2{font-size:1.15rem;margin:2rem 0 .6rem}p{margin:.5rem 0}.soft{color:var(--soft)}a{color:inherit}
.draft{border:2px solid var(--mark);color:var(--mark);border-radius:.5rem;padding:.75rem 1rem;margin:0 0 1.25rem;font-weight:600}
.fan{border-left:4px solid var(--mark);padding:.25rem 0 .25rem .75rem;font-weight:600}
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(9rem,1fr));gap:.75rem;margin:1rem 0}
.stat{background:var(--card);border:1px solid var(--line);border-radius:.5rem;padding:.75rem}.stat b{display:block;font-size:1.5rem;font-variant-numeric:tabular-nums}
.scroll{overflow-x:auto}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
th,td{text-align:right;padding:.45rem .6rem;border-bottom:1px solid var(--line);white-space:nowrap}th:first-child{text-align:left}
thead th{font-size:.8rem;color:var(--soft);font-weight:600}li{margin:.3rem 0}
@media print{body{background:#fff;color:#000}main{padding:0}.scroll{overflow:visible}}`;

export function renderMediaKitHtml(kit) {
  const reach = measured(kit);
  const stat = (value, label) => `<div class="stat"><b>${esc(value)}</b><span class="soft">${esc(label)}</span></div>`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(kit.name)}: media kit${kit.ready ? '' : ' (draft)'}</title>
<style>${CSS}</style>
</head>
<body>
<main>
${kit.ready ? '' : `<p class="draft">${esc(DRAFT)}. ${esc(kit.reasons.join(' '))}</p>\n`}<p class="soft">Media kit · numbers as of ${esc(kit.asOf ?? 'no snapshot')}</p>
<h1>${esc(kit.name)}</h1>
<p>${esc(kit.tagline)}</p>
<p>${link(kit.url, kit.url)}</p>
<p class="fan">${esc(kit.disclaimer)}</p>
<h2>Who reads us</h2>
<p>${esc(kit.audience)}</p>
<h2>Audience</h2>
<div class="stats">
${stat(num(kit.totalFollowers), 'followers, all counted accounts')}
${stat(kit.site ? num(kit.site.visitors) : '-', kit.site ? `site visitors, week ending ${kit.site.weekEnding}` : 'site visitors a week (not in committed data)')}
${stat(kit.site ? num(kit.site.pageviews) : '-', 'site pageviews, same week')}
</div>
<p class="soft">${esc(totalLine(kit))}</p>
${htmlTable(ACCOUNT_HEAD, kit.accounts.map(accountRow))}
<h2>What the last 30 days reached</h2>
${reach.length ? htmlTable(REACH_HEAD, reach.map(reachRow)) : '<p>No piece from the last 30 days has a measured result yet.</p>'}
${kit.partnerRules.length ? `<h2>How we work with partners</h2>
<ul>
${kit.partnerRules.map((r) => `<li>${esc(r)}</li>`).join('\n')}
</ul>
` : ''}<h2>Contact</h2>
<p>${link(kit.contact, kit.contact)}</p>
</main>
</body>
</html>
`;
}
