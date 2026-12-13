// The page a person sees: one card, three steps, and what happened. Plain words, no outside
// files, and every text escaped. Pure: ./page-server.mjs serves it and takes the answers.
import { siteRule } from './card.mjs';

const ENTITY = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (value) => String(value).replace(/[&<>"']/g, (sign) => ENTITY[sign]);

const longDay = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
const dayName = (day) => longDay.format(new Date(`${day}T00:00:00Z`));

const CSS = `
:root{color-scheme:light dark;--bg:#faf7f2;--card:#fff;--ink:#2b2430;--soft:#645b6b;--line:#ddd4e0;--go:#6b3f7c;--on:#fff}
@media(prefers-color-scheme:dark){:root{--bg:#1c1820;--card:#28222d;--ink:#f3edf5;--soft:#bdb2c4;--line:#463c4d;--go:#d9b3e6;--on:#241a29}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.5 system-ui,sans-serif}
main{max-width:640px;margin:0 auto;padding:24px 16px 48px}h1{font-size:1.5rem;line-height:1.25;margin:0 0 4px}h2{font-size:1.1rem;margin:0 0 8px}
p{margin:0 0 12px}.soft{color:var(--soft);font-size:.95rem}section{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;margin:16px 0}
pre{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 12px;padding:12px;border-left:4px solid var(--go);background:var(--bg)}
.row{display:flex;flex-wrap:wrap;gap:8px}button,.button{display:inline-block;font:inherit;min-height:44px;padding:9px 16px;border-radius:8px;border:1px solid var(--go);background:transparent;color:var(--ink);cursor:pointer;text-decoration:none}
button.main,.button.main{background:var(--go);color:var(--on);font-weight:600}button:disabled,a[aria-disabled=true]{opacity:.45;cursor:default}
:focus-visible{outline:3px solid var(--go);outline-offset:2px}details{margin-top:12px}details .row{margin-top:8px}summary{cursor:pointer}ul{margin:8px 0 0;padding-left:20px}#say:empty{display:none}#say{font-weight:600;position:sticky;top:0;margin:0;padding:10px 0;background:var(--bg)}
@media(max-width:420px){.row>*{flex:1 1 100%;text-align:center}}`;

/** Runs in the browser. It sends an answer and shows the page again; it builds no text of its own from outside. */
const SCRIPT = `{
const say=(words)=>{document.getElementById('say').textContent=words};
const send=async(path,body)=>{const answer=await fetch(location.pathname+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});if(!answer.ok)throw new Error();return answer.json()};
const lost='This page is no longer connected, so nothing was saved. Tell Claude what happened with the post.';
const text=document.getElementById('text'),copy=document.getElementById('copy'),group=document.getElementById('group');
const open=()=>{if(group){group.setAttribute('aria-disabled','false');group.href=group.dataset.href}};
const put=async()=>{try{await navigator.clipboard.writeText(text.textContent);say('Copied. Now open the group.');group.focus()}catch{getSelection().selectAllChildren(text);say('The text is marked. Press Ctrl and C to copy it.')}};
if(copy){let ready=copy.dataset.ready==='yes';if(ready)open();
copy.onclick=async()=>{if(ready)return put();copy.disabled=true;say('One moment, checking that it is still fine to post.');
try{const result=await send('/go',{card:copy.dataset.card});if(result.ok){ready=true;open();copy.disabled=false;await put()}else{say('Please do not post this one. Something has changed. Press "Not today". ('+result.reasons.join('; ')+')')}}catch{copy.disabled=false;say(lost)}}}
for(const button of document.querySelectorAll('[data-answer]'))button.onclick=async()=>{if(button.dataset.sure&&!confirm(button.dataset.sure))return;
button.disabled=true;try{const result=await send('/answer',{card:button.dataset.card,answer:button.dataset.answer});if(result.ok)location.reload();else{button.disabled=false;say('That was not saved: '+result.reasons.join('; '))}}catch{button.disabled=false;say(lost)}}}`;

const button = (card, answer, label, { main = false, sure = '' } = {}) =>
  `<button type="button"${main ? ' class="main"' : ''} data-card="${esc(card.postId)}" data-answer="${answer}"${sure ? ` data-sure="${esc(sure)}"` : ''}>${esc(label)}</button>`;

const trouble = (card) => `<details><summary>Something went wrong</summary><div class="row">
${button(card, 'removed', 'They removed or refused it', { sure: 'This group will get no more posts until somebody has looked. Is that right?' })}
${button(card, 'warning', 'Facebook gave me a warning', { sure: 'All posts will stop for at least three days. Is that right?' })}</div></details>`;

const DONE = {
  posted: 'Thank you, it is noted as posted.', pending: 'Noted. Do not post it again. The next page will ask if it is up.',
  skipped: 'No problem. Nothing is posted, and the text is kept for another day.', unused: 'No problem. Nothing is posted, and the text is kept for another day.',
  removed: 'Noted. This group gets no more posts for now. Tell Claude about it, and what the group said.',
  warning: 'Noted. Everything stops for at least three days. Do not post anything else today. When Facebook looks normal again, tell Claude.',
};

function todayPart({ post, state }, group) {
  if (DONE[state]) return `<section><h2>${esc(DONE[state])}</h2><p>You can close this page.</p>${state === 'posted' || state === 'pending' ? trouble(post) : ''}</section>`;
  const pressed = state === 'pressing';
  return `<p class="soft">This takes about two minutes. Nothing is posted until you do it yourself.</p>
<p id="say" role="status" aria-live="polite"></p>
<section><h2>1. Copy the text</h2><pre id="text">${esc(post.text)}</pre>
<button type="button" class="main" id="copy" data-card="${esc(post.postId)}" data-ready="${pressed ? 'yes' : 'no'}">Copy the text</button></section>
<section><h2>2. Open the group and paste it</h2>
<p>Look at the newest posts first. If something sad is going on, press &quot;Not today&quot;. Then start a new post as yourself and paste. Change any word that does not sound like you, but not the facts.</p>
<p>${post.namesSite ? 'Facebook will add a picture of the website under your text. Take it away with its X. ' : ''}Add no photo. ${esc(siteRule(post, group))}</p>
<a class="button main" id="group" data-href="${esc(group.url)}" aria-disabled="true" role="link" tabindex="0" target="_blank" rel="noopener noreferrer">Open the group</a>
<details><summary>The rules of this group</summary>${group.rulesRead === 'part' ? '<p>We have not seen all of them. Please look at the rules in the group too.</p>' : ''}<ul>${group.rules.map((rule) => `<li>${esc(rule)}</li>`).join('')}</ul></details></section>
<section><h2>3. Press Post there, then tell us here</h2><div class="row">
${button(post, 'posted', 'I posted it', { main: true })}${button(post, 'pending', 'It waits for an admin')}${button(post, 'no', 'Not today')}</div>${trouble(post)}</section>
<p class="soft">If you do nothing, nothing is posted, and this page closes tonight. To be safe we then act as if you had posted it, and this group gets its next post in a week or later. &quot;Not today&quot; keeps the text and the group free for another day.</p>`;
}

const olderList = (older, name) => older.map(({ offer, state }) =>
  `<p>${esc(dayName(offer.day))}, ${esc(name(offer.groupId))}: ${{ pending: 'waits for an admin', posted: 'posted' }[state] ?? 'you did not say'}</p>
<div class="row">${state === 'posted' ? '' : button(offer, 'posted', state === 'pending' ? 'It is up now' : 'I posted it')}${['pending', 'posted'].includes(state) ? '' : button(offer, 'no', 'I did not post it')}</div>${trouble(offer)}`).join('');

/** Cards that still need a word first; the ones that are done are folded away. */
function olderPart(older, name) {
  const open = older.filter(({ state }) => state !== 'posted');
  const posted = older.filter(({ state }) => state === 'posted');
  return (open.length ? `<section><h2>What happened with these?</h2>${olderList(open, name)}</section>` : '') +
    (posted.length ? `<details><summary>An older post was removed, or Facebook complained</summary>${olderList(posted, name)}</details>` : '');
}

/** The whole page. `today` is { post, state }, `older` a list of { offer, state }. */
export function pageHtml({ today, group, older, name, nonce }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Today's group post</title><style nonce="${nonce}">${CSS}</style></head><body><main>
<h1>Today's post for ${esc(group.name)}</h1><p class="soft">${esc(dayName(today.post.day))}</p>
${todayPart(today, group)}${olderPart(older, name)}</main><script nonce="${nonce}">${SCRIPT}</script></body></html>`;
}
