// The look of a daily story: one HTML page, with the type, art and colors of the carousel
// (carousel/page.mjs). All words stay out of the top and bottom 250 px.
import { art, documentFor, ERA, FACE, fit, kicker, words } from '../carousel/page.mjs';
import { STORY_SIZE } from '../lib/story-item.mjs';

const CSS = `.stack.upper{top:270px}.stack.lower{bottom:270px;gap:26px}.row{display:flex;justify-content:space-between;align-items:center;text-shadow:0 2px 16px #000a}
  .note{font-size:42px}.made{font:600 27px/1 Inter;letter-spacing:.05em;color:var(--soft);margin-top:14px}.label{font:700 104px/1.02 Playfair;color:#fff;text-shadow:0 4px 30px #000b}
  .half{position:absolute;inset:0}.name{position:absolute;left:72px;right:72px;display:flex;flex-direction:column;filter:drop-shadow(0 4px 24px #000c)}.reply{align-self:flex-start;font:800 42px/1 Inter;color:#000;background:#fff;padding:26px 40px 28px;border-radius:999px}`;
const shade = (css) => `<div class="shade" style="background:${css}"></div>`;
const made = '<div class="made">Fan-made · longlivets.com</div>';
const top = (label, right = '') => `<div class="stack upper"><div class="row"><span class="mark">Long Live</span><span class="right">${right}</span></div><div class="label">${label}</div></div>`;
const ground = shade('linear-gradient(180deg,#0009 0%,#0005 26%,color-mix(in srgb,var(--bg) 30%,transparent) 42%,color-mix(in srgb,var(--bg) 93%,transparent) 64%,var(--bg) 100%)');

const BODY = {
  day: (s, era) => `${art(era)}${ground}${top(s.label, era.shortName)}<div class="stack lower">${kicker(s.kicker)}${fit(words(s.title), { max: 124, box: s.note ? 480 : 620, style: FACE[era.theme.font] })}${s.note ? `<div class="note">${words(s.note)}</div>` : ''}${made}</div>`,
  nudge: (s, era) => `${art(era)}${ground}${top(s.label)}<div class="stack lower">${fit(words(s.title), { max: 108, box: 640, style: FACE.serif })}<div class="note">${words(s.note)}</div>${made}</div>`,
  pick(s, era) {
    const other = ERA.get(s.otherEraId);
    const name = (e, text, y) => `<div class="name" style="top:${y}px;color:${e.theme.accent}">${fit(words(text), { max: 190, box: 230, style: `${FACE[e.theme.font]};--bg:#0008` })}</div>`;
    return `<div class="half" style="clip-path:polygon(0 0,100% 0,100% 45%,0 55%)">${art(era, 'height:55%')}</div><div class="half" style="clip-path:polygon(0 55.3%,100% 45.3%,100% 100%,0 100%)">${art(other, 'top:45%;height:55%')}</div>
      ${shade('linear-gradient(180deg,#000b 0%,#0006 30%,#0002 44%,#0003 60%,#000c 88%)')}${top(s.label)}${name(era, s.options[0], 690)}${name(other, s.options[1], 1130)}
      <div class="stack lower" style="--soft:#fff">${fit(words(s.title), { max: 64, box: 80, style: `${FACE.sans};color:#fff;--bg:#000a` })}<div class="reply">${words(s.note)}</div>${made}</div>`;
  },
};

export function storyPage([slide]) {
  const era = ERA.get(slide.eraId);
  return documentFor({ size: STORY_SIZE, theme: era.theme, css: CSS, inner: BODY[slide.kind](slide, era) });
}
