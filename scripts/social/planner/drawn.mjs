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

  const kinds = {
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

    /** The photo alone, edge to edge, moving: a close look at what matters in it. With `calm` it only drifts, at one speed, in the part above the words, so no face ends up behind them. */
    close(root, { photo, item, accent, bg, focus = [0.5, 0.4], from = 1.5, to = 1.15, seconds = 2, calm }) {
      el(root, `inset:0;background:${bg}`);
      const img = picture(calm ? el(root, 'left:0;top:0;width:100%;height:350px;overflow:hidden') : root, `left:0;top:0;width:100%;height:100%;object-fit:cover;object-position:${focus[0] * 100}% ${focus[1] * 100}%;transform-origin:${focus[0] * 100}% ${Math.min(0.5, focus[1]) * 100}%`, photo);
      img.dataset.llItem = item;
      el(root, `inset:0;background:linear-gradient(transparent 38%,${bg} 88%)`);
      const edge = el(root, `left:0;bottom:0;width:100%;height:60%;background:radial-gradient(ellipse at 50% 110%,${accent},transparent 62%);opacity:.3`);
      if (calm) return (t) => { img.style.transform = `scale(${from + (to - from) * (t / calm)})`; };
      return (t) => { const u = clamp(t / seconds); img.style.transform = `scale(${from + (to - from) * (0.45 * u + 0.55 * out(u))})`; edge.style.opacity = 0.22 + 0.12 * Math.sin(t * 3); };
    },

    /**
     * One story of the week: the photo drifts, its headline stands still under it with the telling words in colour. `calm` is
     * how many seconds the words stand; they come once the last card's are gone. Nothing of the photo reaches behind them.
     */
    card(root, { photo, item, accent, bg, focus = [0.5, 0.4], from = 1, to = 1.3, lines, size, label, mark, calm }) {
      el(root, `inset:0;background:${bg}`);
      const frame = el(root, `left:0;top:0;width:100%;height:350px;overflow:hidden`);
      const img = picture(frame, `left:0;top:0;width:100%;height:100%;object-fit:cover;object-position:${focus[0] * 100}% ${focus[1] * 100}%;transform-origin:${focus[0] * 100}% ${focus[1] * 100}%`, photo);
      if (item) img.dataset.llItem = item;
      el(root, `left:0;top:210px;width:100%;height:141px;background:linear-gradient(transparent,${bg})`);
      const block = el(root, 'left:28px;top:352px;width:352px');
      text(block, `position:relative;display:inline-block;padding:5px 10px 6px;background:${accent};color:#0b0b10;font:800 21px/1 Plain;letter-spacing:-.02em;border-radius:4px;margin-bottom:12px`, label);
      let n = 0;
      for (const said of lines) {
        const row = el(block, `position:relative;font:900 ${size}px/1.14 Display;letter-spacing:-.025em;color:#fff;white-space:pre`);
        for (const [i, word] of said.split(' ').entries()) {
          const node = document.createElement('span');
          node.textContent = i ? ` ${word}` : word;
          row.append(node);
          if (n >= mark[0] && n < mark[1]) node.style.color = accent;
          n += 1;
        }
      }
      return (t) => {
        img.style.transform = `scale(${from + (to - from) * (t / calm)})`;
        block.style.opacity = clamp((t - 0.2) / 0.3) * (1 - clamp((t - calm) / 0.2));
      };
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
