/* global document, window */
// The planner's own pictures. Each is a small page that is drawn for an instant `t` (seconds) and
// nothing else, so a film of it is exact and repeatable. Everything here runs in the browser:
// `installDrawn` is handed to it whole, so it may use nothing from this module.
export function installDrawn() {
  const W = 432;
  const H = 768;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const out = (u) => 1 - (1 - clamp(u)) ** 4;
  const back = (u) => { const x = clamp(u) - 1; return 1 + 2.4 * x ** 3 + 1.4 * x ** 2; };
  const el = (parent, css, html = '', tag = 'div') => {
    const node = document.createElement(tag);
    node.style.cssText = `position:absolute;${css}`;
    if (html) node.innerHTML = html;
    parent.append(node);
    return node;
  };
  const text = (parent, css, words) => { const node = el(parent, css); node.textContent = words; return node; };
  const picture = (parent, css, src) => { const img = el(parent, css, '', 'img'); img.src = src; return img; };

  /** The room every picture sits in: the era's own art out of focus, its colour as light. */
  const room = (root, { art, bg, accent, blur = 26, shade = 0.55, ground = 0 }) => {
    el(root, `inset:0;background:${bg}`);
    const back1 = art ? picture(root, `left:-15%;top:-10%;width:130%;height:120%;object-fit:cover;filter:blur(${blur}px) saturate(1.5)`, art) : null;
    el(root, `inset:0;background:${bg};opacity:${shade}`);
    // The darker floor that words stand on, part of the picture, so it stays while the lines change.
    if (ground) el(root, `inset:0;background:linear-gradient(transparent 46%,${bg} 66%);opacity:${ground}`);
    const light = el(root, `left:-60%;top:-30%;width:220%;height:120%;background:radial-gradient(ellipse at 50% 50%,${accent} 0%,transparent 58%);opacity:.34`);
    return (t) => {
      if (back1) back1.style.transform = `scale(${1.05 + t * 0.03}) translateX(${Math.sin(t * 0.7) * 10}px)`;
      light.style.transform = `translate(${Math.sin(t * 1.1) * 60}px,${Math.cos(t * 0.9) * 40}px)`;
    };
  };

  const leafOf = (root, { day, name, accent }) => {
    const sheet = el(root, `left:${W / 2 - 138}px;top:112px;width:276px;height:330px;background:#f7f3ea;border-radius:10px;overflow:hidden;box-shadow:0 26px 60px rgba(0,0,0,.6)`);
    const bar = el(sheet, `left:0;right:0;top:0;height:74px;background:${accent}`);
    text(bar, 'left:0;right:0;top:20px;text-align:center;font:800 34px/1 Plain;letter-spacing:.06em;color:#0b0b10', name);
    text(sheet, 'left:0;right:0;top:92px;text-align:center;font:900 208px/1 Display;letter-spacing:-.05em;color:#1b1713;font-variant-numeric:lining-nums', String(day));
    return sheet;
  };

  const kinds = {
    /** Years racing back to the one that matters. Lands at `land`. */
    years(root, { from, to, day, accent, land = 1.3, ...look }) {
      const light = room(root, { ...look, accent });
      const host = el(root, `left:0;right:0;top:0;height:${H}px;overflow:hidden`);
      const step = from > to ? -1 : 1;
      const years = Array.from({ length: Math.abs(from - to) + 1 }, (_, i) => from + i * step);
      const rows = years.map((year) => text(host, `left:0;width:${W}px;text-align:center;font:900 150px/1 Display;letter-spacing:-.05em;color:#fff`, String(year)));
      const tag = text(root, `left:0;width:${W}px;top:${H * 0.5 - 8}px;text-align:center;font:800 30px/1 Plain;letter-spacing:.02em;color:${accent};opacity:0`, day);
      const ticks = Array.from({ length: 44 }, (_, i) => el(root, `left:0;top:0;width:${i % 4 ? 18 : 34}px;height:2px;background:${accent};opacity:.7`));
      return (t) => {
        light(t);
        const u = clamp(t / land);
        const at = (years.length - 1) * (u < 1 ? 1 - (1 - u) ** 2.6 : 1);
        const speed = u < 1 ? 1 - u : 0;
        for (const [i, row] of rows.entries()) {
          const d = i - at;
          row.style.transform = `translateY(${H * 0.36 - 75 + d * 164}px) scale(${1 + (u >= 1 && d === 0 ? 0.06 * Math.exp(-(t - land) * 6) : 0)})`;
          row.style.opacity = clamp(1.15 - Math.abs(d) * (0.35 + 0.45 * (1 - speed)));
          row.style.color = u >= 1 && d === 0 ? accent : '#fff';
          row.style.filter = speed > 0.12 ? `blur(${(speed * 3).toFixed(1)}px)` : 'none';
        }
        tag.style.opacity = clamp((t - land) * 8);
        tag.style.transform = `translateY(${(1 - out((t - land) * 4)) * 20}px)`;
        for (const [i, tick] of ticks.entries()) tick.style.transform = `translateY(${(((i * 36 - at * 144) % 1584) + 1584) % 1584 - 60}px)`;
      };
    },

    /** One photo as a print that lands on the table, `at` the bottom of the top half, credit under it. */
    print(root, { photo, credit, item, accent, focus = [0.5, 0.4], ratio = 1, tilt = -3, label, push = 0.05, ...look }) {
      const light = room(root, { ...look, art: photo, accent, shade: 0.5, ground: 0.8 });
      const width = ratio > 1.15 ? 376 : 318;
      const height = Math.min(330, Math.max(240, width / ratio));
      const top = 400 - height;
      const card = el(root, `left:${(W - width - 20) / 2}px;top:${top}px;width:${width + 20}px;height:${height + 40}px;background:#f7f3ea;border-radius:5px;box-shadow:0 26px 60px rgba(0,0,0,.6)`);
      card.dataset.llItem = item;
      const window1 = el(card, `left:10px;top:10px;width:${width}px;height:${height}px;overflow:hidden;background:#111`);
      const img = picture(window1, `left:0;top:0;width:100%;height:100%;object-fit:cover;object-position:${focus[0] * 100}% ${focus[1] * 100}%;transform-origin:${focus[0] * 100}% ${focus[1] * 100}%`, photo);
      if (credit) text(card, `left:12px;right:12px;bottom:9px;font:800 9.5px/1.1 Plain;color:#4b463c;white-space:nowrap;overflow:hidden;text-overflow:ellipsis`, credit);
      const chip = label ? text(root, `left:${(W - width) / 2 - 6}px;top:${Math.max(62, top - 16)}px;padding:7px 13px 8px;background:${accent};color:#0b0b10;font:800 21px/1 Plain;letter-spacing:-.02em;border-radius:4px`, label) : null;
      const shine = el(window1, `left:-60%;top:-20%;width:40%;height:140%;background:linear-gradient(90deg,transparent,rgba(255,255,255,.5),transparent);transform:rotate(14deg)`);
      return (t) => {
        light(t);
        const u = back(t / 0.32);
        card.style.transform = `translateY(${(1 - out(t / 0.3)) * 90}px) rotate(${tilt + (1 - u) * 11 + t * 0.5}deg) scale(${1 + (1 - u) * 0.75 + t * 0.012})`;
        img.style.transform = `scale(${1.02 + t * push})`;
        shine.style.transform = `translateX(${out((t - 0.2) / 1.1) * 900}px) rotate(14deg)`;
        if (chip) { const c = back((t - 0.16) / 0.25); chip.style.opacity = t > 0.16 ? 1 : 0; chip.style.transform = `rotate(${-5 + (1 - c) * 20}deg) scale(${1 + (1 - c) * 0.8})`; }
      };
    },

    /** The photo alone, edge to edge, moving: a close look at what matters in it. */
    close(root, { photo, item, accent, bg, focus = [0.5, 0.4], from = 1.5, to = 1.15, seconds = 2 }) {
      el(root, `inset:0;background:${bg}`);
      const img = picture(root, `left:0;top:0;width:100%;height:100%;object-fit:cover;object-position:${focus[0] * 100}% ${focus[1] * 100}%;transform-origin:${focus[0] * 100}% ${Math.min(0.5, focus[1]) * 100}%`, photo);
      img.dataset.llItem = item;
      el(root, `inset:0;background:linear-gradient(transparent 38%,${bg} 88%)`);
      const edge = el(root, `left:0;bottom:0;width:100%;height:60%;background:radial-gradient(ellipse at 50% 110%,${accent},transparent 62%);opacity:.3`);
      return (t) => { img.style.transform = `scale(${from + (to - from) * out(t / seconds)})`; edge.style.opacity = 0.22 + 0.12 * Math.sin(t * 3); };
    },

    /** Prints dealt on to the table, one every `every` seconds: the opening of a round-up. */
    deal(root, { photos, accent, every = 0.25, focus = [], ...look }) {
      const light = room(root, { ...look, accent, shade: 0.4 });
      const spots = [[-88, -128, -9], [92, -84, 7], [-74, 60, 5], [84, 104, -6], [0, -10, 2]];
      const cards = photos.map((src, i) => {
        const card = el(root, `left:${W / 2 - 122}px;top:${H * 0.36 - 140}px;width:244px;height:280px;background:#f7f3ea;border-radius:5px;box-shadow:0 18px 44px rgba(0,0,0,.55)`);
        const at = focus[i] ?? [0.5, 0.4];
        picture(card, `left:9px;top:9px;width:226px;height:240px;object-fit:cover;object-position:${at[0] * 100}% ${at[1] * 100}%`, src);
        return card;
      });
      return (t) => {
        light(t);
        for (const [i, card] of cards.entries()) {
          const local = t + every * 0.55 - i * every;
          const [x, y, turn] = spots[(i + spots.length - cards.length) % spots.length] ?? spots[4];
          const u = out(local / 0.34);
          card.style.opacity = local > 0 ? 1 : 0;
          card.style.transform = `translate(${x * (0.9 + t * 0.06) + (1 - u) * (i % 2 ? 420 : -420)}px,${y * (0.9 + t * 0.06) + (1 - u) * 260}px) rotate(${turn + (1 - u) * (i % 2 ? 50 : -50)}deg)`;
        }
      };
    },

    /** One leaf of a calendar, for a story with no picture of its own. */
    leaf(root, { day, name, item, accent, tilt = -3, label, ...look }) {
      const light = room(root, { ...look, accent, shade: 0.35, blur: 12, ground: 0.8 });
      const sheet = leafOf(root, { day, name, accent });
      sheet.dataset.llItem = item;
      const chip = label ? text(root, `left:62px;top:88px;padding:7px 15px 8px;background:${accent};color:#0b0b10;font:800 24px/1 Plain;border-radius:4px`, label) : null;
      return (t) => {
        light(t);
        const u = back(t / 0.32);
        sheet.style.transform = `translateY(${(1 - out(t / 0.3)) * -160}px) rotate(${tilt + (1 - u) * 13 + t * 0.6}deg) scale(${1 + (1 - u) * 0.5 + t * 0.014})`;
        if (chip) chip.style.transform = `rotate(${-5 + (1 - back((t - 0.16) / 0.25)) * 20}deg)`;
      };
    },

    /** Leaves torn off one after another. */
    leaves(root, { days, every = 0.5, accent, ...look }) {
      const light = room(root, { ...look, accent, shade: 0.35, blur: 12, ground: 0.8 });
      const sheets = [...days].reverse().map((d) => leafOf(root, { ...d, accent })).reverse();
      return (t) => {
        light(t);
        for (const [i, sheet] of sheets.entries()) {
          const gone = i === sheets.length - 1 ? 0 : clamp((t - (i + 0.55) * every) / (every * 0.62));
          sheet.style.transform = `translate(${gone * gone * (i % 2 ? 560 : -560)}px,${-gone * 130 + gone * gone * 260}px) rotate(${[-2, 1.5, -1, 2, 0][i % 5] + gone * (i % 2 ? 48 : -48)}deg) scale(${1 + t * 0.012})`;
        }
      };
    },

    /** From the planted clue to its payoff: the line runs, the days count up. */
    gap(root, { start, end, days, accent, count: seconds = 1.6, ...look }) {
      const light = room(root, { ...look, accent });
      const y = H * 0.4;
      el(root, `left:48px;top:${y}px;width:${W - 96}px;height:3px;background:#fff;opacity:.22`);
      const line = el(root, `left:48px;top:${y - 1}px;width:${W - 96}px;height:5px;background:${accent};transform-origin:0 50%;box-shadow:0 0 24px ${accent}`);
      const dot = (x) => el(root, `left:${x - 11}px;top:${y - 10}px;width:22px;height:22px;border-radius:50%;background:${accent};box-shadow:0 0 30px ${accent}`);
      const [first, last] = [dot(48), dot(W - 48)];
      text(root, `left:38px;top:${y + 26}px;font:800 19px/1.15 Plain;color:#fff;width:150px`, start);
      const when = text(root, `right:38px;top:${y + 26}px;font:800 19px/1.15 Plain;color:#fff;width:150px;text-align:right`, end);
      const count = text(root, `left:0;width:${W}px;top:${y - 190}px;text-align:center;font:900 150px/1 Display;letter-spacing:-.05em;color:#fff`, '0');
      return (t) => {
        light(t);
        const u = clamp(t / seconds);
        const k = u < 0.5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2;
        line.style.transform = `scaleX(${k})`;
        count.textContent = String(Math.round(days * k));
        first.style.transform = `scale(${1 + 0.25 * Math.sin(t * 9) * (1 - k)})`;
        last.style.transform = `scale(${back((t - seconds) / 0.25) * (t > seconds ? 1 : 0)})`;
        when.style.opacity = clamp((t - seconds * 0.85) * 6);
        count.style.transform = `scale(${1 + 0.12 * Math.exp(-Math.max(0, t - seconds) * 7) * (t > seconds ? 1 : 0)})`;
      };
    },
  };

  window.drawn = {
    el, text, picture, room, clamp, out, back, W, H, kinds,
    mount({ kind, ...options }) {
      document.body.replaceChildren();
      document.body.style.cssText = `margin:0;background:${options.bg};overflow:hidden`;
      const root = el(document.body, `left:0;top:0;width:${W}px;height:${H}px;overflow:hidden`);
      window.drawn.paint = kinds[kind](root, options);
      window.drawn.paint(0);
    },
  };
}
