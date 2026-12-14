/* global document, window */
// Draws a reel. Each output frame is laid out as HTML by a headless browser
// (real type, real transforms) and averaged over several instants inside the
// shutter, so fast moves blur the way a camera's would.
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { createRequire } from 'node:module';
import { frameName } from './film.mjs';
import { FRAME, SAFE } from './camera.mjs';
import { decoded, fontsOf, onceMore } from './loads.mjs';
import { movement, stateAt } from './timeline.mjs';

const require = createRequire(import.meta.url);
const SHUTTER = 0.6;
const MOST_SAMPLES = 14;

const font = (pkg, file) =>
  pathToFileURL(path.join(path.dirname(require.resolve(`${pkg}/package.json`)), 'files', file))
    .href;
const face = (family, weight, style, pkg, file) =>
  `@font-face{font-family:'${family}';font-weight:${weight};font-style:${style};src:url('${font(pkg, file)}')}`;

const escape = (text) =>
  text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** One text block. `*word*` is set in the accent colour; `size`, `y`, `align`, `face` and `plate` come from the reel. */
export function textHtml(item, i) {
  const top = item.y ?? 420;
  const foot = top + item.lines.length * (item.size ?? 150);
  const ink = item.ink ?? '5,5,10';
  const scrim = {
    down: `top:${top - 230}px;bottom:0;background:linear-gradient(rgba(${ink},0),rgba(${ink},1) 200px)`,
    up: `top:0;height:${foot + 200}px;background:linear-gradient(rgba(${ink},1) ${foot + 40}px,rgba(${ink},0))`,
  }[item.scrim];
  const css = [
    `top:${item.y ?? 420}px`,
    `font-size:${item.size ?? 150}px`,
    `text-align:${item.align ?? 'left'}`,
    `color:${item.color ?? '#fff'}`,
    `--accent:${item.accent ?? '#ffd166'}`,
    item.align === 'center'
      ? `left:${FRAME.width - SAFE.right}px;right:${FRAME.width - SAFE.right}px`
      : `left:${SAFE.left}px;right:${FRAME.width - SAFE.right}px`,
  ].join(';');
  const lines = item.lines
    .map(
      (line) =>
        `<div class="line">${line
          .split(/\s+/)
          .map((word) => {
            const loud = /^\*.*\*[.,!?]?$/.test(word);
            return `<span class="word${loud ? ' loud' : ''}">${escape(word.replaceAll('*', ''))}</span>`;
          })
          .join(' ')}</div>`,
    )
    .join('');
  return `${scrim ? `<div class="scrim" id="scrim-${i}" style="${scrim}"></div>` : ''}<div class="text ${item.face ?? 'serif'}${item.plate ? ' plate' : ''}" id="text-${i}" style="${css}">${lines}</div>`;
}

const butterfly = (n) =>
  `<svg class="fly" id="fly-${n}" viewBox="-50 -40 100 80"><g class="wing"><path d="M0,-4 C10,-38 46,-40 47,-16 C48,2 22,6 0,4 Z"/><path d="M0,4 C20,4 36,12 30,28 C24,40 6,28 0,8 Z" opacity=".82"/></g><g class="wing"><path d="M0,-4 C-10,-38 -46,-40 -47,-16 C-48,2 -22,6 0,4 Z"/><path d="M0,4 C-20,4 -36,12 -30,28 C-24,40 -6,28 0,8 Z" opacity=".82"/></g><ellipse rx="2.2" ry="13" cy="3" fill="#3a1030"/></svg>`;

export function tableHtml(reel) {
  const flies = reel.butterflies
    ? Array.from({ length: reel.butterflies.count ?? 34 }, (_, n) => butterfly(n)).join('')
    : '';
  return `<!doctype html><meta charset="utf-8"><style>
${face('Display', 900, 'normal', '@fontsource/playfair-display', 'playfair-display-latin-900-normal.woff2')}
${face('Display', 900, 'italic', '@fontsource/playfair-display', 'playfair-display-latin-900-italic.woff2')}
${face('Plain', 800, 'normal', '@fontsource/inter', 'inter-latin-800-normal.woff2')}
*{margin:0;box-sizing:border-box}html,body{width:${FRAME.width}px;height:${FRAME.height}px;overflow:hidden;background:${reel.backdrop ?? '#07070b'}}
#shots{position:absolute;inset:0;z-index:0}.shot,.cam,.shade,#flash,#vignette{position:absolute;inset:0}.shot{overflow:hidden;transform-origin:50% 50%}.cam{transform-origin:0 0}
.cam.framed{border-radius:72px;overflow:hidden;box-shadow:0 0 0 10px #0c0c10,0 0 0 13px #3b3b45,0 60px 140px rgba(0,0,0,.7)}
.glow{position:absolute;inset:0;overflow:hidden;background:#000}.glow img{position:absolute;left:-20%;top:-20%;width:140%;height:140%;filter:blur(90px) saturate(1.9) brightness(1.05)}
.scrim{position:absolute;left:0;right:0;opacity:0}
.line{white-space:nowrap}
.cell{position:absolute;overflow:hidden}.cell img{position:absolute;display:block}
.shade{background:#05050a}#flash{opacity:0}
#vignette{background:radial-gradient(ellipse at 50% 46%,transparent 52%,rgba(0,0,0,.42) 100%)}
.text{position:absolute;line-height:.98;letter-spacing:-.025em;opacity:0;transform-origin:20% 50%}
.serif{font-family:Display;font-weight:900}.italic{font-family:Display;font-weight:900;font-style:italic}.plain{font-family:Plain;font-weight:800;letter-spacing:-.045em}
.word{display:inline-block;will-change:transform;text-shadow:0 4px 14px rgba(0,0,0,.75),0 0 60px rgba(0,0,0,.65),0 0 120px rgba(0,0,0,.5)}.loud{color:var(--accent)}
.plate .line{width:max-content;padding:.06em .2em .14em;margin:0 0 .07em -.04em;background:var(--accent);color:#0b0b10}.plate .word{text-shadow:none}.plate .loud{color:inherit}
.fly{position:absolute;left:0;top:0;width:130px;opacity:0;overflow:visible}
</style><body><div id="shots"></div>${flies}<div id="vignette"></div>${reel.text.map(textHtml).join('')}<div id="flash"></div></body>`;
}

/** Runs in the browser: puts one state on the table and waits until every picture in it is decoded. */
async function layOut({ state, films, frame, swarm }) {
  const host = document.getElementById('shots');
  const pool = (window.pool ??= new Map());
  const live = new Set();
  const waits = [];
  for (const [depth, layer] of state.layers.entries()) {
    const key = `shot-${layer.id}`;
    live.add(key);
    let el = pool.get(key);
    if (!el) {
      el = document.createElement('div');
      el.className = 'shot';
      el.innerHTML = `<div class="glow"><img></div><div class="cam">${layer.cells.map(() => '<div class="cell"><img></div>').join('')}</div><div class="shade"></div>`;
      host.append(el);
      pool.set(key, el);
    }
    el.style.zIndex = depth;
    el.style.transform = `translate(${layer.shiftX}px,${layer.shiftY}px) scale(${layer.scale})`;
    el.style.clipPath = layer.clip;
    el.style.opacity = layer.opacity;
    const [glow, cam, shade] = el.children;
    glow.style.display = layer.framed ? 'block' : 'none';
    cam.className = layer.framed ? 'cam framed' : 'cam';
    cam.style.transform = `translate(${layer.x}px,${layer.y}px) scale(${layer.zoom}) translate(${frame.width / 2}px,${frame.height / 2}px) rotate(${layer.tilt}deg) translate(${-frame.width / 2}px,${-frame.height / 2}px)`;
    cam.style.filter =
      layer.grade === 1
        ? 'none'
        : `brightness(${layer.grade}) saturate(${1 + (layer.grade - 1) / 3})`;
    shade.style.opacity = layer.dim;
    const n = layer.cells.length;
    const cover = (cell, w, h) => {
      const tall = frame.height / frame.width;
      const full = Math.max(w / cell.crop.w, h / (cell.crop.h * tall));
      return `width:${full}px;left:${-cell.crop.x * full - (cell.crop.w * full - w) * cell.focus}px;top:${-cell.crop.y * full * tall}px`;
    };
    for (const [i, cell] of layer.cells.entries()) {
      const box = cam.children[i];
      const img = box.firstChild;
      const src = `${films[cell.scene]}/f-${String(cell.frame).padStart(5, '0')}.png`;
      const show = (picture) => {
        if (picture.dataset.src !== src) {
          picture.dataset.src = src;
          waits.push(window.decoded(picture, src));
        }
      };
      show(img);
      if (layer.framed && i === 0) show(glow.firstChild);
      if (layer.kind === 'strips') {
        const w = frame.width / n;
        const rise = (1 - cell.show) * frame.height * (i % 2 ? 1 : -1);
        box.style.cssText = `left:${i * w}px;top:0;width:${w + 0.6}px;height:100%;transform:translateY(${rise}px)`;
        img.style.cssText = cell.crop
          ? cover(cell, w + 0.6, frame.height)
          : `height:100%;width:${frame.width}px;left:${w / 2 - frame.width / 2}px`;
      } else if (layer.kind === 'wall') {
        const rows = Math.ceil(n / layer.cols);
        const [w, h] = [frame.width / layer.cols, frame.height / rows];
        box.style.cssText = `left:${(i % layer.cols) * w + 3}px;top:${Math.floor(i / layer.cols) * h + 3}px;width:${w - 6}px;height:${h - 6}px;border-radius:16px;opacity:${Math.min(1, cell.show * 1.4)};transform:scale(${0.7 + 0.3 * cell.show})`;
        img.style.cssText = cell.crop ? cover(cell, w - 6, h - 6) : 'width:100%;left:0;top:0';
      } else {
        box.style.cssText = 'inset:0';
        img.style.cssText = 'width:100%;height:100%';
      }
    }
  }
  for (const [key, el] of pool) el.style.display = live.has(key) ? 'block' : 'none';
  const on = new Map(state.texts.map((t) => [`text-${t.id}`, t]));
  for (const el of document.querySelectorAll('.text')) {
    const t = on.get(el.id);
    el.style.opacity = t ? t.opacity : 0;
    const scrim = document.getElementById(el.id.replace('text', 'scrim'));
    if (scrim) scrim.style.opacity = t ? t.opacity * t.scrim : 0;
    if (!t) continue;
    el.style.transform = `scale(${t.drift})`;
    el.querySelectorAll('.word').forEach((word, i) => {
      const u = t.parts[i] ?? 1;
      word.style.opacity = Math.min(1, u * 1.6);
      word.style.transform = `translateY(${(1 - u) * 55}px) scale(${1 + (1 - u) * 0.35})`;
    });
  }
  const flash = document.getElementById('flash');
  flash.style.background = state.flash.color;
  flash.style.opacity = state.flash.opacity > 0.01 ? state.flash.opacity : 0;
  document.querySelectorAll('.fly').forEach((fly, n) => {
    const t = state.swarm - (n % 9) * 0.035;
    if (t <= 0) {
      fly.style.opacity = 0;
      return;
    }
    const angle = n * 2.39996;
    const speed = 420 + ((n * 137) % 430);
    const reach = speed * (1 - Math.exp(-t * 1.5)) * 1.5;
    const x = swarm.x * frame.width + Math.cos(angle) * reach * 0.8 + Math.sin(t * 2.2 + n) * 34;
    const y =
      swarm.y * frame.height +
      Math.sin(angle) * reach -
      t * t * 60 +
      Math.cos(t * 2.7 + n * 2) * 26;
    const size = 0.45 + ((n * 53) % 100) / 80;
    fly.style.opacity = Math.min(1, t * 9) * Math.max(0, Math.min(1, (swarm.seconds - t) * 1.6));
    fly.style.transform = `translate(${x - 65}px,${y - 50}px) rotate(${Math.sin(t * 1.9 + n) * 28 + Math.cos(angle) * 30}deg) scale(${size})`;
    fly.style.fill = swarm.colors[n % swarm.colors.length];
    const flap = 0.25 + 0.75 * Math.abs(Math.cos(t * (11 + (n % 5)) + n));
    for (const wing of fly.querySelectorAll('.wing')) wing.style.transform = `scaleX(${flap})`;
  });
  await Promise.all(waits);
}

/** The table, with its fonts and what layOut() needs. */
async function openTable(browser, tableFile) {
  const page = await browser.newPage({
    viewport: { width: FRAME.width, height: FRAME.height },
    deviceScaleFactor: 1,
  });
  await onceMore(async () => {
    await page.goto(pathToFileURL(tableFile).href);
    await fontsOf(page, ['Display', 'Plain']);
  }, 'the table');
  await page.evaluate(`window.decoded = ${decoded}`);
  return page;
}

/** Lines that run past the safe area, measured in the real type. */
export async function overlongLines(browser, tableFile) {
  const page = await openTable(browser, tableFile);
  const found = await page.evaluate(
    ({ left, right }) =>
      [...document.querySelectorAll('.text .line')].flatMap((line) => {
        const words = [...line.children].map((word) => word.getBoundingClientRect());
        const [from, to] = [words[0].left, words.at(-1).right];
        return from < left - 1 || to > right + 1
          ? [
              `"${line.textContent}" runs from ${Math.round(from)} to ${Math.round(to)}px, outside ${left}-${right}px`,
            ]
          : [];
      }),
    SAFE,
  );
  await page.close();
  return found;
}

/** Renders frame numbers from `next()` until it returns undefined. Run several side by side. */
export async function cutFrames(
  browser,
  reel,
  films,
  { tableFile, outDir, next, name = frameName, blur = true },
) {
  const page = await openTable(browser, tableFile);
  const session = await page.context().newCDPSession(page);
  const urls = Object.fromEntries(
    Object.entries(films).map(([id, film]) => [id, pathToFileURL(film.dir).href]),
  );
  const swarm = {
    x: 0.5,
    y: 0.5,
    seconds: 4,
    colors: ['#ff8ac6', '#ffb3dd', '#f7a6ff', '#ffd1ea'],
    ...reel.butterflies,
  };
  const shoot = async (seconds, filmSeconds) => {
    await page.evaluate(layOut, {
      state: stateAt(reel, films, seconds, filmSeconds),
      films: urls,
      frame: FRAME,
      swarm,
    });
    const { data } = await session.send('Page.captureScreenshot', {
      format: 'png',
      optimizeForSpeed: true,
    });
    return Buffer.from(data, 'base64');
  };
  for (let n = next(); n !== undefined; n = next()) {
    const at = n / FRAME.fps;
    const open = SHUTTER / FRAME.fps;
    const moved = movement(stateAt(reel, films, at), stateAt(reel, films, at + open));
    const samples = !blur || moved < 5 ? 1 : Math.min(MOST_SAMPLES, Math.ceil(moved / 9) + 2);
    const file = path.join(outDir, name(n));
    if (samples === 1) await writeFile(file, await shoot(at, at));
    else {
      const sum = new Float32Array(FRAME.width * FRAME.height * 3);
      for (let s = 0; s < samples; s++) {
        const raw = await sharp(await shoot(at + (open * s) / samples, at))
          .removeAlpha()
          .raw()
          .toBuffer();
        for (let i = 0; i < sum.length; i++) sum[i] += raw[i];
      }
      await sharp(Buffer.from(Uint8Array.from(sum, (v) => Math.round(v / samples))), {
        raw: { width: FRAME.width, height: FRAME.height, channels: 3 },
      })
        .png({ compressionLevel: 1 })
        .toFile(file);
    }
  }
  await page.close();
}
