// The look of a Day Math piece (docs/social/day-math.md): a counter of flip tiles on the cover, the day of
// each story as a calendar leaf, the count as a paper receipt, and a ruler that runs through all slides.
// It draws exactly the words it is given (lib/day-math.mjs and lib/carousel-facts.mjs check those), the name
// of the era, and the name and address of the site. No photograph: the ground is the site's own era art.
import { ERA, FACE, art, documentFor, fit, kicker, words } from '../carousel/page.mjs';
import { CAROUSEL_SIZE } from '../lib/carousel-item.mjs';

const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const PAPER = '#fbf6ea';
const INK = '#1c1914';

const brand = (right = '') => `<div class="top"><span class="mark">Long Live</span><span class="right">${esc(right)}</span></div>`;
const foot = '<div class="foot">Fan-made · longlivets.com</div>';
const erasOf = (slides) => [...new Set(slides.filter((s) => s.story).map((s) => s.eraId))].map((id) => ERA.get(id));

/** A ruler under every slide, one tick a step: the part already counted is in the era's color, and a dot says where this slide stands. */
function ruler(index, count) {
  const ticks = Array.from({ length: 53 }, (_, i) => 72 + i * 18);
  const at = 72 + ((index + 0.5) / count) * 936;
  return `<svg class="ruler" width="1080" height="70" viewBox="0 0 1080 70"><rect x="72" y="52" width="936" height="3" fill="#fff" opacity=".35"/>
    ${ticks.map((x, i) => `<rect x="${x - 1.5}" y="${i % 5 ? 36 : 22}" width="3" height="${i % 5 ? 16 : 30}" rx="1.5" fill="${x <= at ? 'var(--accent)' : '#fff'}" opacity="${x <= at ? 1 : 0.4}"/>`).join('')}
    <circle cx="${at}" cy="53" r="11" fill="var(--accent)" stroke="#fff" stroke-width="4"/></svg>`;
}

/** Drawn, not typed: a comma of a font hangs wherever its baseline is. */
const COMMA = `<svg class="comma" width="36" height="74" viewBox="0 0 36 74"><path d="M6 0h24v28c0 19-8 33-23 46l-7-8c9-8 13-16 14-26H6z" fill="${PAPER}"/></svg>`;

/** "3,000" as flip tiles: one for each digit, split through the middle like a station board. */
function counter(number) {
  const digits = number.replace(/\D/g, '').length;
  const commas = number.length - digits;
  const width = Math.min(200, Math.floor((936 - (digits - 1) * 14 - commas * 50) / digits));
  return `<div class="odo" style="--w:${width}px">${[...number].map((c) => (/\d/.test(c) ? `<span class="tile">${c}</span>` : COMMA)).join('')}</div>`;
}

/** Two eras side by side, cut on a slant; one era fills the slide. */
function ground(eras) {
  if (eras.length < 2) return art(eras[0], 'opacity:1');
  const [left, right] = [eras[0], eras.at(-1)];
  return `${art(left, 'clip-path:polygon(0 0,62% 0,38% 100%,0 100%);background-size:auto 64%;background-repeat:no-repeat;background-position:-170px 0')}${art(right, 'clip-path:polygon(62% 0,100% 0,100% 100%,38% 100%);background-size:auto 64%;background-repeat:no-repeat;background-position:430px 0')}<div class="seam"></div>`;
}

/** "November 21, 2018" as a leaf of a tear-off calendar; any other label as a plain pill. */
function leaf(label) {
  const [, month, day, year] = /^(\p{L}+) (\d{1,2}), (\d{4})$/u.exec(label) ?? [];
  return day ? `<div class="leaf"><div class="month">${esc(month)}</div><div class="day">${day}</div><div class="year">${year}</div></div>` : kicker(label);
}

/** A strip of bars under the receipt, drawn from the count itself. It says nothing; a receipt has one. */
function bars(days) {
  let seed = days * 2654435761 % 4294967296;
  const next = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  let x = 0;
  const out = [];
  while (x < 620) {
    const w = 3 + Math.floor(next() * 4) * 3;
    out.push(`<rect x="${x}" y="0" width="${w}" height="74" fill="${INK}"/>`);
    x += w + 4 + Math.floor(next() * 3) * 4;
  }
  return `<svg class="bars" width="620" height="74" viewBox="0 0 620 74">${out.join('')}</svg>`;
}

const BODY = {
  cover(slide, { slides }) {
    const eras = erasOf(slides);
    const [number, rest] = [/^[\d,]+/.exec(slide.title)?.[0] ?? '', slide.title.replace(/^[\d,]+\s*/, '')];
    return `${ground(eras)}<div class="shade" style="background:linear-gradient(180deg,#0008 0%,#0002 24%,color-mix(in srgb,var(--bg) 55%,transparent) 44%,color-mix(in srgb,var(--bg) 92%,transparent) 66%,var(--bg) 84%)"></div>
      ${brand(eras.map((era) => era.shortName).join(' · '))}<div class="stack" style="bottom:230px;align-items:center">${slide.kicker ? kicker(slide.kicker).replace('class="kicker"', 'class="kicker" style="align-self:center"') : ''}${counter(number)}
      ${fit(words(rest), { max: 124, box: 150, style: `${FACE.serif};text-align:center` })}</div>`;
  },
  fact(slide) {
    const era = ERA.get(slide.eraId);
    return `${art(era)}<div class="shade" style="background:linear-gradient(180deg,#0006 0%,#0000 18%,color-mix(in srgb,var(--bg) 40%,transparent) 34%,color-mix(in srgb,var(--bg) 95%,transparent) 56%,var(--bg) 100%)"></div>
      ${brand(era.shortName)}<div class="stack" style="bottom:210px">${leaf(slide.kicker)}${fit(words(slide.title), { max: 118, box: slide.note ? 400 : 540, style: FACE[era.theme.font] })}${slide.note ? `<div class="note">${words(slide.note)}</div>` : ''}</div>`;
  },
  count(slide) {
    const era = ERA.get(slide.eraId);
    const [from, to] = slide.kicker.split(' to ');
    return `${art(era, 'filter:blur(7px) saturate(.9);transform:scale(1.08)')}<div class="shade" style="background:color-mix(in srgb,var(--bg) 74%,transparent)"></div>${brand(era.shortName)}
      <div class="stack" style="top:176px;align-items:center"><div class="lift"><div class="paper"><div class="when">${esc(from)}</div><div class="to">to</div><div class="when">${esc(to)}</div><div class="cut"></div>
      ${fit(`<span class="mark-up">${words(slide.title)}</span>`, { max: 168, min: 90, box: 190, cls: 'total' })}<div class="cut"></div><div class="small">${words(slide.note)}</div>${bars(slide.days)}</div></div></div>`;
  },
  end(slide) {
    const era = ERA.get(slide.eraId);
    return `${art(era)}<div class="shade" style="background:radial-gradient(circle at 50% 42%,color-mix(in srgb,var(--bg) 72%,transparent),var(--bg) 78%)"></div>${brand()}
      <div class="stack" style="top:300px;bottom:330px;justify-content:center">${fit(words(slide.title), { max: 150, box: 520, style: FACE.serif })}${slide.note ? `<div class="note">${words(slide.note)}</div>` : ''}<div class="pill">longlivets.com</div></div>`;
  },
};

const CSS = `
  .ruler{position:absolute;left:0;bottom:96px}.seam{position:absolute;inset:0;background:linear-gradient(104.5deg,#0000 49.6%,#fff 49.6% 50.4%,#0000 50.4%);opacity:.85}
  .odo{display:flex;align-items:flex-end;gap:14px;margin:10px 0 6px}
  .tile{position:relative;width:var(--w);height:calc(var(--w)*1.4);border-radius:calc(var(--w)*.13);display:flex;align-items:center;justify-content:center;font:800 calc(var(--w)*1.12)/1 Inter;letter-spacing:-.04em;color:${PAPER};
    background:linear-gradient(180deg,#2c2933 0%,#17151c 49.4%,#0a090d 50.6%,#1d1b23 100%);box-shadow:0 22px 54px #000a,inset 0 2px 0 #ffffff30,inset 0 -4px 0 #000a}
  .tile::after{content:'';position:absolute;left:0;right:0;top:50%;height:5px;margin-top:-2.5px;background:#000d}
  .tile::before{content:'';position:absolute;left:-5px;right:-5px;top:50%;height:26px;margin-top:-13px;border-left:10px solid #3a3742;border-right:10px solid #3a3742;border-radius:4px}
  .comma{align-self:flex-end;margin:0 -3px -20px;filter:drop-shadow(0 6px 10px #000b)}
  .leaf{align-self:flex-start;width:236px;border-radius:22px;overflow:hidden;background:${PAPER};color:${INK};text-align:center;box-shadow:0 18px 44px #0009;transform:rotate(-3deg);margin:0 0 14px 6px}
  .leaf .month{font:800 27px/1 Inter;letter-spacing:.14em;text-transform:uppercase;color:var(--fg);background:var(--accent);padding:19px 6px 18px}
  .leaf .day{font:800 138px/1 Inter;letter-spacing:-.05em;padding:14px 0 0}.leaf .year{font:700 33px/1 Inter;letter-spacing:.1em;padding:4px 0 22px;opacity:.72}
  .lift{filter:drop-shadow(0 26px 40px #000b);transform:rotate(-1.6deg)}
  .paper{width:828px;padding:64px 60px 92px;background:${PAPER};color:${INK};font-family:Type;text-align:center;
    -webkit-mask:conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg) 50%/36px 100%;mask:conic-gradient(from -45deg at bottom,#0000,#000 1deg 89deg,#0000 90deg) 50%/36px 100%}
  .when{font:400 54px/1.15 Type}.to{font:400 34px/1 Type;opacity:.6;margin:12px 0}.cut{border-top:4px dashed ${INK}66;margin:34px 0 26px}
  .total{font-family:Type;line-height:1.05;text-shadow:none;white-space:nowrap}.mark-up{background:linear-gradient(#0000 56%,color-mix(in srgb,var(--accent) 62%,#0000) 56% 93%,#0000 93%);padding:0 14px}
  .small{font:400 33px/1.42 Type;text-wrap:pretty;margin-bottom:38px}.bars{display:block;margin:0 auto;opacity:.86}`;

/** The page for slide `index` of a Day Math piece. */
export function dayMathPage(slides, index) {
  const slide = slides[index];
  return documentFor({ size: CAROUSEL_SIZE, theme: ERA.get(slide.eraId).theme, css: CSS, inner: `${BODY[slide.kind](slide, { slides, index })}${ruler(index, slides.length)}${foot}` });
}
