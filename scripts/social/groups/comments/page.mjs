// The page: one file that a person opens from the disk. It copies a comment and opens the post. It
// sends nothing, and nothing in it can write on Facebook: pasting and pressing Enter stay his.
import { createHash } from 'node:crypto';
import { ageMs } from './pick.mjs';

const e = (text) => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const age = (post, now) => {
  const hours = Math.round(ageMs(post, now) / 3_600_000);
  return hours < 1 ? 'under an hour old' : hours < 24 ? `about ${count(hours, 'hour')} old` : hours < 36 ? 'about a day old' : `about ${Math.round(hours / 24)} days old`;
};

const STYLE = `.o{background:#b3261e;color:#fff;border-radius:10px;padding:16px 20px;margin:0 0 24px}.o[hidden]{display:none}
body{font:17px/1.5 system-ui;max-width:700px;margin:48px auto;padding:0 20px;color:#222;background:#faf9f7}
h1{font-size:28px;margin:0 0 4px}.n{color:#666;margin:0 0 28px}article{background:#fff;border:1px solid #e4e0da;border-radius:10px;padding:18px 22px;margin:0 0 16px}
.w{background:#fff6dd;border:1px solid #ead9a0;border-radius:10px;padding:12px 18px}.m{font-size:14px;color:#666;margin:0}h2{font-size:18px;margin:2px 0 4px}
.c{display:flex;gap:14px;align-items:center;justify-content:space-between;border-top:1px solid #eee;padding:12px 0 0;margin:12px 0 0;font-size:19px}
button{font:15px system-ui;padding:7px 16px;border:1px solid #bbb;border-radius:7px;background:#fff;color:#222;cursor:pointer;flex:none}
.u{display:none;font-size:14px;color:#2b6a2f;margin:10px 0 0}.u button{font-size:13px;padding:2px 10px;margin-left:8px}
.done{opacity:.55}.done .u{display:block}@media(max-width:560px){.c{flex-direction:column;align-items:flex-start}}`;

/** The page of yesterday must never pass for the one of today, whatever went wrong with the new one. */
const SCRIPT = `const root=document.documentElement,title=document.title;
const fresh=()=>{const d=new Date(),t=[d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-'),old=t!==root.dataset.date;document.getElementById('old').hidden=!old;document.title=old?'OLD: '+title:title};
fresh();setInterval(fresh,60000);addEventListener('focus',fresh);
const key=a=>'group-comment '+a.dataset.id;
const show=()=>{const all=[...document.querySelectorAll('article')];let n=0;for(const a of all){let d=false;try{d=localStorage.getItem(key(a))!==null}catch{}if(d)n++;a.classList.toggle('done',d)}const p=document.getElementById('count');if(p)p.textContent=n?n+' of '+all.length+' done. ':''};
document.onclick=ev=>{const b=ev.target.closest('button');if(!b)return;const a=b.closest('article');
if(b.dataset.t===undefined){try{localStorage.removeItem(key(a))}catch{}show();return}
const t=document.createElement('textarea');t.value=b.dataset.t;document.body.append(t);t.select();const ok=document.execCommand('copy');t.remove();
if(!ok){b.textContent='Copying did not work';return}
try{localStorage.setItem(key(a),Date.now())}catch{}show();window.open(a.dataset.url,'_blank','noopener')};
try{for(const k of Object.keys(localStorage))if(k.startsWith('group-comment ')&&Date.now()-localStorage.getItem(k)>6048e5)localStorage.removeItem(k)}catch{}
show()`;
const sha = (text) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`;

const post = ({ id, url, groupName, about, reactions, comments, options, ...rest }, now) => `<article data-id="${e(id)}" data-url="${e(url)}"><p class=m>${e(groupName)} · ${e(age({ ...rest }, now))} · ${count(reactions, 'reaction')}, ${count(comments, 'comment')}</p><h2>${e(about)}</h2>${options.map((text) => `<div class=c><span>${e(text)}</span><button data-t="${e(text)}">Copy and open post</button></div>`).join('')}<p class=u>Done.<button>Not done</button></p></article>`;

/** `notice` stands above the posts. `posts` may be empty, and then `why` says in plain words why. `notes` are short lines about groups that gave nothing. */
export function pageHtml({ posts, why = null, notice = null, notes = [], now, day, date }) {
  const intro = posts.length
    ? `<span id=count></span>${count(posts.length, 'popular post')}. Pick one of the two comments, paste it, send it. Change anything that doesn't sound like you, and skip any post you don't like.`
    : `No comments today. ${e(why)}`;
  return `<!doctype html><html lang=en data-date="${e(date)}"><meta charset=utf-8><meta http-equiv=Content-Security-Policy content="default-src 'none'; style-src ${sha(STYLE)}; script-src ${sha(SCRIPT)}"><meta name=viewport content="width=device-width"><title>Facebook comments</title><style>${STYLE}</style><p class=o id=old hidden><b>This page is old. It is from ${e(day)}, not from today.</b><br>There is no new page yet. Maybe the PC was off this morning, or the collector is still running or did not work. The posts below are old too.</p><h1>Facebook comments, ${e(day)}</h1><p class=n>${intro}</p>${notice ? `<p class=w>${e(notice)}</p>` : ''}${posts.map((row) => post(row, now)).join('')}${posts.length ? notes.map((note) => `<p class=m>${e(note)}</p>`).join('') : ''}<script>${SCRIPT}</script></html>\n`;
}
