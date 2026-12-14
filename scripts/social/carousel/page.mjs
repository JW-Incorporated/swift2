// The look of a carousel: one HTML page per slide, in the site's own era colors, fonts and era art.
// It draws exactly the words it is given (lib/carousel-facts.mjs checks those), the name of the era
// and the name and address of the site. Type is set as large as its box allows, in the browser.
import { readFileSync } from 'node:fs';
import { ERAS } from '../../../packages/experience/src/eras.ts';
import { CAROUSEL_SIZE } from '../lib/carousel-item.mjs';

const PUBLIC = new URL('../../../apps/web/public/', import.meta.url);
const dataUri = (file, type) => `data:${type};base64,${readFileSync(new URL(file, PUBLIC)).toString('base64')}`;
/** false = every slide stands on the plain colors of its era instead of the site's era art. */
export const ERA_ART = true;
export const ERA = new Map(ERAS.map((era) => [era.id, era]));
const FONTS = { Playfair: 'playfair-display.5d91eb5d', Inter: 'inter.c9407645', Type: 'special-elite.3cf06771', Script: 'dancing-script.5e08eb55' };
export const FACE = {
  serif: 'font-family:Playfair;font-weight:700;letter-spacing:-.018em;line-height:1.04',
  sans: 'font-family:Inter;font-weight:800;letter-spacing:-.04em;line-height:1.02',
  mono: 'font-family:Type;font-weight:400;letter-spacing:-.03em;line-height:1.1',
  script: 'font-family:Script;font-weight:700;letter-spacing:-.01em;line-height:1.06',
};
/** Where the subject of each era's art sits, so that a crop keeps it. */
const FOCUS = { debut: '62% 60%', fearless: '70% 30%', 'speak-now': '58% 55%', red: '45% 62%', 1989: '42% 62%', reputation: '50% 50%', lover: '50% 78%', folklore: '62% 62%', evermore: '34% 62%', midnights: '50% 40%', ttpd: '52% 55%', tloas: '50% 40%' };

const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** Straight quotes are for code; on a poster they look like a mistake. */
const curly = (text) => String(text).replace(/(^|[\s([—–-])"/g, '$1“').replace(/"/g, '”').replace(/(^|[\s([—–“-])'(?=\S)/g, '$1‘').replace(/'/g, '’');
/** Only while drawing: a dash stays with the word before it, "No. 1" stays together, and a word with a hyphen stays whole. */
export const words = (text) => esc(curly(text)).replace(/ ([—–-]) /g, '&nbsp;$1 ').replace(/\b(No\.) (?=\d)/gi, '$1&nbsp;').replace(/[\p{L}\p{N}]+(?:-[\p{L}\p{N}]+)+/gu, (w) => `<span class="whole">${w}</span>`).replace(/ ([^\s<>]{1,9})$/, '&nbsp;$1');

/** Slides of one era after another show other parts of the same picture: [size, focus]. */
const erasOf = (slides) => [...new Set(slides.filter((s) => s.story).map((s) => s.eraId))];
const CROPS = [null, ['225% auto', '88% 22%'], ['190% auto', '8% 20%'], ['230% auto', '50% 92%'], ['200% auto', '96% 70%'], ['260% auto', '40% 45%']];
const cropFor = (slides, index) => {
  // With one or two eras the cover shows the whole picture already.
  const crop = CROPS[slides.slice(erasOf(slides).length > 2 ? 1 : 0, index).filter((s) => s.eraId === slides[index].eraId).length % CROPS.length];
  return crop ? `background-size:${crop[0]};background-position:${crop[1]}` : '';
};

const ground = (era) => (ERA_ART ? `background-image:url(${dataUri(era.image.slice(1), 'image/png')});background-position:${FOCUS[era.id] ?? '50% 50%'}` : `background-image:linear-gradient(160deg,${era.theme.accent},${era.theme.bg})`);
export const art = (era, style = '') => `<div class="art" style="${ground(era)};${style}"></div>`;
export const fit = (html, { max, box, min = 40, cls = '', style = '' }) => `<div class="fit ${cls}" data-max="${max}" data-min="${min}" style="max-height:${box}px;${style}">${html}</div>`;

/** The site's timeline, laid on its side: one line through the whole carousel, a dot for every story. */
function timeline(slides, at) {
  const dots = slides.map((slide, i) => ({ slide, x: 540 + (i - at) * 1080 })).filter(({ slide, x }) => slide.story && x > -1200 && x < 2300);
  const color = (i) => ERA.get(slides[Math.min(Math.max(i, 0), slides.length - 1)].eraId).theme.accent;
  const from = at === 0 ? 540 : 0;
  const to = at === slides.length - 1 ? 540 : 1080;
  return `<svg class="line" width="1080" height="120" viewBox="0 0 1080 120"><defs><linearGradient id="l" gradientUnits="userSpaceOnUse" x1="0" x2="1080" y1="0" y2="0"><stop offset="0" stop-color="${color(at - 1)}"/><stop offset=".5" stop-color="${color(at)}"/><stop offset="1" stop-color="${color(at + 1)}"/></linearGradient></defs>
    <rect x="${from}" y="58" width="${to - from}" height="4" fill="url(#l)" opacity=".75"/>${Array.from({ length: 23 }, (_, i) => 45 * (i + 0.5)).filter((x) => Math.abs(x - 540) > 60 && x > from && x < to).map((x) => `<circle cx="${x}" cy="60" r="4.5" fill="#fff" opacity=".5"/>`).join('')}
    ${dots.filter(({ x }) => x === 540).map(() => `<circle cx="540" cy="60" r="30" fill="${color(at)}" opacity=".25"/><circle cx="540" cy="60" r="15" fill="${color(at)}" stroke="#fff" stroke-width="4"/>`).join('')}</svg>`;
}

/** A headline with its number set as large as the slide allows; the words keep their order. */
function headline(slide, face, room) {
  const at = slide.big ? slide.title.indexOf(slide.big) : -1;
  if (at < 0) return fit(words(slide.title), { max: 148, box: room, style: face });
  const [before, after] = [slide.title.slice(0, at).trim(), slide.title.slice(at + slide.big.length).trim()];
  const small = (text) => (text ? fit(words(text), { max: 82, box: room * 0.34, style: face }) : '');
  return `${small(before)}${fit(words(slide.big), { max: 470, min: 150, box: room * 0.62, cls: 'big', style: `${face};line-height:.98;white-space:nowrap` })}${small(after)}`;
}

const brand = (era, right = '') => `<div class="top"><span class="mark">Long Live</span><span class="right">${esc(right)}</span></div>`;
const foot = '<div class="foot">Fan-made · longlivets.com</div>';
export const kicker = (text) => `<div class="kicker">${esc(text)}</div>`;
const strips = (eras) => eras.map((era, i) => {
  const w = 1080 / eras.length;
  const skew = 70;
  const [l, r] = [i * w, (i + 1) * w];
  return art(era, `clip-path:polygon(${i ? l + skew : -10}px 0,${i === eras.length - 1 ? 1090 : r + skew}px 0,${i === eras.length - 1 ? 1090 : r - skew}px 100%,${i ? l - skew : -10}px 100%);background-size:auto 62%;background-repeat:no-repeat;background-position:${l + w / 2 - 420}px 0;filter:saturate(1.1)`);
}).join('');

const BODY = {
  cover(slide, { slides }) {
    const eras = erasOf(slides).map((id) => ERA.get(id));
    return `${eras.length > 2 ? `<div class="strips">${strips(eras)}</div>` : art(ERA.get(slide.eraId), 'opacity:1')}<div class="shade" style="background:linear-gradient(180deg,#0006 0%,#0000 22%,color-mix(in srgb,var(--bg) 45%,transparent) 42%,var(--bg) 60%)"></div>
      ${brand(ERA.get(slide.eraId))}<div class="stack" style="bottom:190px">${fit(words(slide.title), { max: 176, box: 560, style: FACE.serif })}${slide.note ? `<div class="note">${words(slide.note)}</div>` : ''}</div>`;
  },
  fact(slide, { slides, index }) {
    const era = ERA.get(slide.eraId);
    const face = FACE[era.theme.font];
    return `${art(era, cropFor(slides, index))}<div class="shade" style="background:linear-gradient(180deg,#0005 0%,#0000 20%,color-mix(in srgb,var(--bg) 35%,transparent) 38%,color-mix(in srgb,var(--bg) 94%,transparent) 62%,var(--bg) 100%)"></div>
      ${brand(era, era.shortName)}<div class="stack" style="bottom:200px">${kicker(slide.kicker)}${headline(slide, face, slide.note ? 480 : 620)}${slide.note ? `<div class="note">${words(slide.note)}</div>` : ''}</div>`;
  },
  end(slide) {
    const era = ERA.get(slide.eraId);
    return `${art(era)}<div class="shade" style="background:radial-gradient(circle at 50% 42%,color-mix(in srgb,var(--bg) 72%,transparent),var(--bg) 78%)"></div>${brand(era)}
      <div class="stack" style="top:300px;bottom:330px;justify-content:center">${fit(words(slide.title), { max: 150, box: 520, style: FACE.serif })}${slide.note ? `<div class="note">${words(slide.note)}</div>` : ''}<div class="pill">longlivets.com</div></div>`;
  },
};

/** One page in the colors of `theme`; the daily stories (story/page.mjs) use it too. */
export function documentFor({ size: { width, height }, theme, css = '', inner }) {
  return `<!doctype html><meta charset="utf-8"><style>
    ${Object.entries(FONTS).map(([name, file]) => `@font-face{font-family:${name};src:url(${dataUri(`fonts/${file}.woff2`, 'font/woff2')}) format('woff2');font-weight:100 900}`).join('')}
    *{box-sizing:border-box;margin:0}body{width:${width}px;height:${height}px;overflow:hidden;position:relative;--bg:${theme.bg};--ink:${theme.ink};--soft:${theme.inkSoft};--accent:${theme.accent};--small:${theme.accentText ?? theme.accent};--fg:${theme.accentFg ?? '#000'};background:var(--bg);color:var(--ink);font-family:Inter}
    .art,.shade,.strips{position:absolute;inset:0}.art{background-size:cover}.top{position:absolute;left:72px;right:72px;top:60px;display:flex;justify-content:space-between;align-items:center;text-shadow:0 2px 16px #000a}
    .mark{font:700 44px/1 Playfair;color:#fff}.right{font:700 27px/1 Inter;letter-spacing:.16em;text-transform:uppercase;color:#fff}
    .stack{position:absolute;left:72px;right:72px;display:flex;flex-direction:column;gap:22px}.fit{width:100%;text-wrap:balance;font-variant-numeric:lining-nums;text-shadow:0 0 40px var(--bg),0 2px 10px var(--bg)}.whole{white-space:nowrap}.big{color:var(--accent);margin:-6px 0 2px -6px}
    .kicker{align-self:flex-start;font:800 31px/1 Inter;letter-spacing:.02em;color:var(--fg);background:var(--accent);padding:15px 24px 16px;border-radius:999px}
    .note{font:500 37px/1.38 Inter;color:var(--soft);text-wrap:pretty}.pill{align-self:flex-start;margin-top:20px;font:800 44px/1 Inter;color:var(--fg);background:var(--accent);padding:28px 46px 30px;border-radius:999px}
    .line{position:absolute;left:0;bottom:78px}.foot{position:absolute;left:0;right:0;bottom:40px;text-align:center;font:600 25px/1 Inter;letter-spacing:.05em;color:var(--soft)}${css}
  </style><body>${inner}</body>`;
}

/** The page for slide `index`. */
export function pageFor(slides, index) {
  const slide = slides[index];
  return documentFor({ size: CAROUSEL_SIZE, theme: ERA.get(slide.eraId).theme, inner: `${BODY[slide.kind](slide, { slides, index })}${timeline(slides, index)}${foot}` });
}

/** Runs in the page: sets every `.fit` as large as its box allows. Returns the texts that do not fit, or stand outside `area`. */
export function fitType({ top = 110, bottom = Infinity } = {}) {
  const bad = [];
  for (const node of globalThis.document.querySelectorAll('.fit')) {
    const box = Number.parseFloat(node.style.maxHeight);
    let size = Number(node.dataset.max);
    const over = () => node.scrollHeight > box + 2 || node.scrollWidth > node.clientWidth + 1;
    for (node.style.fontSize = `${size}px`; over() && size > Number(node.dataset.min); node.style.fontSize = `${size}px`) size -= 2;
    if (over()) bad.push(node.textContent);
  }
  for (const node of globalThis.document.querySelectorAll('.stack')) {
    const box = node.getBoundingClientRect();
    if (box.top < top || box.bottom > bottom) bad.push(`too tall: ${node.textContent.slice(0, 60)}`);
  }
  return bad;
}
