// The page a person sees: one card, four steps, and what happened; or a few words when there is no
// card. Plain words, no outside
// files, and every text escaped. Pure: ./page-server.mjs serves it and takes the answers.
import { siteRule } from './card.mjs';
import { dayName } from './days.mjs';

const ENTITY = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (value) => String(value).replace(/[&<>"']/g, (sign) => ENTITY[sign]);

const CSS = `
:root{color-scheme:light dark;--bg:#faf7f2;--card:#fff;--ink:#2b2430;--soft:#645b6b;--line:#ddd4e0;--go:#6b3f7c;--on:#fff}
@media(prefers-color-scheme:dark){:root{--bg:#1c1820;--card:#28222d;--ink:#f3edf5;--soft:#bdb2c4;--line:#463c4d;--go:#d9b3e6;--on:#241a29}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:17px/1.5 system-ui,sans-serif}
main{max-width:640px;margin:0 auto;padding:24px 16px 48px}h1{font-size:1.5rem;line-height:1.25;margin:0 0 4px}h2{font-size:1.1rem;margin:0 0 8px}
p{margin:0 0 12px}.soft{color:var(--soft);font-size:.95rem}section{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;margin:16px 0}
pre{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere;margin:0 0 12px;padding:12px;border-left:4px solid var(--go);background:var(--bg)}
.row{display:flex;flex-wrap:wrap;gap:8px}button,.button{display:inline-block;font:inherit;min-height:44px;padding:9px 16px;border-radius:8px;border:1px solid var(--go);background:transparent;color:var(--ink);cursor:pointer;text-decoration:none}
button.main,.button.main{background:var(--go);color:var(--on);font-weight:600}button[aria-busy=true]{opacity:.45;cursor:default}.notice{border-left:4px solid var(--go)}[hidden]{display:none}
:focus-visible{outline:3px solid var(--go);outline-offset:2px}details{margin-top:12px}details .row{margin-top:8px}summary{cursor:pointer}ul{margin:8px 0 0;padding-left:20px}#say:empty{display:none}#say{font-weight:600;position:sticky;top:0;margin:0;padding:10px 0;background:var(--bg)}
@media(max-width:420px){.row>*{flex:1 1 100%;text-align:center}}`;

/**
 * Runs in the browser. It sends an answer and shows the page again; it builds no text of its own
 * from outside. The post shows up only after this page has reported that it is on the screen: a
 * card that counts as never seen must be one that nobody can have copied.
 */
const SCRIPT = `{
const say=(words)=>{document.getElementById('say').textContent=words};
const send=async(path,body)=>{const answer=await fetch(location.pathname+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});if(!answer.ok)throw new Error();return answer.json()};
const lost='This page is no longer connected, so nothing was saved. Close it and open "Long Live group post" on the desktop.';
const text=document.getElementById('text'),copy=document.getElementById('copy');
const seen=async()=>{if(document.visibilityState!=='visible')return;document.removeEventListener('visibilitychange',seen);
try{const result=await send('/seen',{card:document.body.dataset.card||null});if(!result.ok)throw new Error();if(text)text.hidden=false}catch{say(lost)}};
document.addEventListener('visibilitychange',seen);seen();
const put=async()=>{try{await navigator.clipboard.writeText(text.textContent);say('Copied. Go back to the group, start a new post as yourself, and paste.')}catch{getSelection().selectAllChildren(text);say('The text is marked. Press Ctrl and C to copy it.')}};
const once=(button,work)=>async()=>{if(button.getAttribute('aria-busy')==='true')return;button.setAttribute('aria-busy','true');try{await work()}catch{say(lost)}button.removeAttribute('aria-busy')};
if(copy){let ready=copy.dataset.ready==='yes';copy.onclick=once(copy,async()=>{if(text.hidden)throw new Error();if(ready)return put();say('One moment, checking that it is still fine to post.');
const result=await send('/go',{card:copy.dataset.card});if(result.ok){ready=true;await put()}else say('Please do not post this one. Something has changed. Press "Not today". ('+result.reasons.join('; ')+')')})}
for(const button of document.querySelectorAll('[data-answer]'))button.onclick=once(button,async()=>{if(button.dataset.sure&&!confirm(button.dataset.sure))return;
const body={card:button.dataset.card,answer:button.dataset.answer};let result=await send('/answer',body);
if(result.ask){if(!confirm(result.ask))return;result=await send('/answer',{...body,sure:true})}
if(result.ok)location.reload();else say('That was not saved: '+result.reasons.join('; '))})}`;

/** `about` names the card for a screen reader, where several buttons say the same. */
const button = (card, answer, label, { main = false, sure = '', about = '' } = {}) =>
  `<button type="button"${main ? ' class="main"' : ''} data-card="${esc(card.postId)}" data-answer="${answer}"${about ? ` aria-label="${esc(`${label}: ${about}`)}"` : ''}${sure ? ` data-sure="${esc(sure)}"` : ''}>${esc(label)}</button>`;

const trouble = (card, about = '') => `<details><summary${about ? ` aria-label="${esc(`Something went wrong: ${about}`)}"` : ''}>Something went wrong</summary><div class="row">
${button(card, 'removed', 'They removed or refused it', { about, sure: 'This group will get no more posts until somebody has looked. Is that right?' })}
${button(card, 'warning', 'Facebook gave me a warning', { about, sure: 'All posts will stop for at least three days. Is that right?' })}</div></details>`;

const DONE = {
  posted: 'Thank you, it is noted as posted.', pending: 'Noted. Do not post it again. The next page will ask if it is up.',
  unused: 'No problem. Nothing is posted, and the text is kept for another day.',
  removed: 'Noted. This group gets no more posts for now. Tell Claude about it, and what the group said.',
  warning: 'Noted. Everything stops for at least three days. Do not post anything else today. When Facebook looks normal again, tell Claude.',
};

/** Why there is no card, for a person who asked for the page, or who has to be told about a problem. */
const NO_CARD = {
  none: ['Nothing to post today', 'There is no post for a group today. You do not have to do anything.'],
  dry: ['No text fits any more', 'On the last five days with a group due for a post, none of our texts could be made. Something in our stories may have changed, or the texts are used up. Please tell Claude.'],
  off: ['Group posts are switched off', 'Nothing has to be posted until they are switched on again.'],
  stopped: ['Group posts are paused', 'There was a warning from Facebook, or our notes had to be started again. Please post nothing in a group. When Facebook looks normal, tell Claude.'],
  late: ['Too late for a post today', 'Not enough of the day is left. The next post comes at 9:00 on a day when one is due.'],
  trouble: ['The group posts have a problem', 'Please post nothing in a group today. Tell Claude: "The group post page has a problem", and read out the box above.'],
};

function todayPart({ post, state }, group) {
  if (DONE[state]) return `<section><h2>${esc(DONE[state])}</h2><p>You can close this page.</p>${state === 'posted' || state === 'pending' ? trouble(post) : ''}</section>`;
  return `<p class="soft">This takes about two minutes. Nothing is posted until you do it yourself.</p>
<section><h2>1. Open the group and look</h2>
<p>Look at the newest posts first. If something sad is going on there, do not post: come back and press &quot;Not today&quot;.</p>
<a class="button main" id="group" href="${esc(group.url)}" target="_blank" rel="noopener noreferrer">Open the group</a>
<details><summary>The rules of this group</summary>${group.rulesRead === 'part' ? '<p>We have not seen all of them. Please look at the rules in the group too.</p>' : ''}<ul>${group.rules.map((rule) => `<li>${esc(rule)}</li>`).join('')}</ul></details></section>
<section><h2>2. Copy the text</h2><pre id="text" hidden>${esc(post.text)}</pre>
<button type="button" class="main" id="copy" data-card="${esc(post.postId)}" data-ready="${state === 'pressing' ? 'yes' : 'no'}">Copy the text</button></section>
<section><h2>3. Paste it in the group and post</h2>
<p>Start a new post as yourself and paste. Change any word that does not sound like you, but not the facts.</p>
<p>${post.namesSite ? 'Facebook will add a picture of the website under your text. Take it away with its X. ' : ''}Add no photo. ${esc(siteRule(post, group))} Then press Post.</p></section>
<section><h2>4. Tell us what happened</h2><div class="row">
${button(post, 'posted', 'I posted it', { main: true })}${button(post, 'pending', 'It waits for an admin')}${button(post, 'no', 'Not today')}</div>${trouble(post)}</section>
<p class="soft">If you do nothing, nothing is posted, and this page closes tonight. To be safe we then act as if you had posted it, and this group gets its next post in a week or later. &quot;Not today&quot; keeps the text and the group free for another day. You closed the page too early? Open &quot;Long Live group post&quot; on the desktop.</p>`;
}

const olderList = (older, name) => older.map(({ offer, state }) => {
  const about = `${name(offer.groupId)}, ${dayName(offer.day)}`;
  return `<p>${esc(dayName(offer.day))}, ${esc(name(offer.groupId))}: ${{ pending: 'waits for an admin', posted: 'posted' }[state] ?? 'you did not say'}</p>
<div class="row">${state === 'posted' ? '' : button(offer, 'posted', state === 'pending' ? 'It is up now' : 'I posted it', { about })}${['pending', 'posted'].includes(state) ? '' : button(offer, 'no', 'I did not post it', { about })}</div>${trouble(offer, about)}`;
}).join('');

/** Cards that still need a word first; the ones that are done are folded away. */
function olderPart(older, name) {
  const open = older.filter(({ state }) => state !== 'posted');
  const posted = older.filter(({ state }) => state === 'posted');
  return (open.length ? `<section><h2>What happened with these?</h2>${olderList(open, name)}</section>` : '') +
    (posted.length ? `<details><summary>An older post was removed, or Facebook complained</summary>${olderList(posted, name)}</details>` : '');
}

/**
 * The whole page. `today` is { post, state }, or { none } with a key of NO_CARD. `older` is a list
 * of { offer, state }, and `notice` a trouble of an earlier start that nobody has been told about.
 */
export function pageHtml({ today, group, day, older, name, nonce, notice = null }) {
  const { post } = today;
  const [head, words] = post ? [`Today's post for ${group.name}`] : NO_CARD[today.none];
  const trouble = notice ? `<section class="notice"><h2>${today.none === 'trouble' ? 'What is wrong' : 'There was a problem. It works again now'}</h2><p>${esc(notice)}</p></section>` : '';
  // Without a card the page first says what the matter is today, and then what was wrong before.
  const last = !post && today.none !== 'trouble';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Long Live group post</title><style nonce="${nonce}">${CSS}</style></head><body data-card="${esc(post?.postId ?? '')}"><main>
<h1>${esc(head)}</h1><p class="soft">${esc(dayName(day))}</p><p id="say" role="status" aria-live="polite"></p>
${last ? '' : trouble}
${post ? todayPart(today, group) : `<section><p>${esc(words)}</p><p>You can close this page.</p></section>`}${last ? trouble : ''}${olderPart(older, name)}</main><script nonce="${nonce}">${SCRIPT}</script></body></html>`;
}
