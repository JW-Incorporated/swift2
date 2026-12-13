/* global window */
// The clue itself, drawn: a door that opens, a button that gets pressed, letters that fall into
// place. One picture per sort of clue; which clue gets which is data, in clue-props.mjs. Runs in
// the browser after `installDrawn`.
export function installProps() {
  const { el, text, room, clamp, out, back, W, H, kinds } = window.drawn;
  const CX = W / 2;

  /** A closed door; light under it; it opens and the light takes the room. */
  kinds.door = (root, { accent, open = 0.9, ...look }) => {
    const light = room(root, { ...look, accent, shade: 0.86 });
    const glow = el(root, `left:${CX - 260}px;top:60px;width:520px;height:600px;background:radial-gradient(ellipse,${accent},transparent 66%)`);
    el(root, `left:${CX - 108}px;top:128px;width:216px;height:372px;background:#fff3df;box-shadow:0 0 90px ${accent},0 0 0 11px #1a1310`);
    const inside = el(root, `left:${CX - 108}px;top:128px;width:216px;height:372px;background:linear-gradient(${accent},#fff1d6)`);
    const hinge = el(root, `left:${CX - 108}px;top:128px;width:216px;height:372px;perspective:900px`);
    const leaf = el(hinge, `inset:0;background:${accent};transform-origin:0 50%;box-shadow:inset 0 0 50px rgba(0,0,0,.35)`);
    for (const [x, y, w, h] of [[22, 24, 78, 136], [116, 24, 78, 136], [22, 186, 78, 158], [116, 186, 78, 158]]) el(leaf, `left:${x}px;top:${y}px;width:${w}px;height:${h}px;box-shadow:inset 0 0 0 3px rgba(0,0,0,.2),inset 4px 5px 10px rgba(0,0,0,.3)`);
    el(leaf, 'right:13px;top:176px;width:17px;height:17px;border-radius:50%;background:#ffe9b8;box-shadow:0 2px 5px rgba(0,0,0,.6)');
    const spill = el(root, `left:${CX - 108}px;top:500px;width:216px;height:270px;background:linear-gradient(${accent},transparent);transform-origin:50% 0`);
    return (t) => {
      light(t);
      const u = t < open ? 0.07 * clamp(t / open) + 0.012 * Math.sin(t * 26) * (t > open - 0.35) : 0.07 + 0.93 * out((t - open) / 0.9);
      leaf.style.transform = `rotateY(${-u * 104}deg)`;
      glow.style.opacity = 0.25 + u * 0.6;
      inside.style.opacity = 0.5 + u * 0.5;
      spill.style.opacity = 0.2 + u * 0.7;
      spill.style.transform = `perspective(300px) rotateX(-38deg) scaleX(${0.35 + u * 1.1})`;
    };
  };

  /** A lift button, pressed again and again. `press` lists the moments. */
  kinds.button = (root, { label, accent, press = [0.3, 0.8, 1.3, 1.8], ...look }) => {
    const light = room(root, { ...look, accent, shade: 0.7 });
    el(root, `left:${CX - 150}px;top:78px;width:300px;height:440px;border-radius:26px;background:linear-gradient(115deg,#8d949b,#d9dee2 38%,#8a9197 62%,#b9bfc4);box-shadow:0 30px 80px rgba(0,0,0,.6),inset 0 0 0 2px rgba(255,255,255,.35)`);
    const ring = el(root, `left:${CX - 104}px;top:194px;width:208px;height:208px;border-radius:50%;background:#23282d;box-shadow:inset 0 6px 16px #000,0 2px 0 rgba(255,255,255,.5)`);
    const face = el(ring, 'left:14px;top:14px;width:180px;height:180px;border-radius:50%;background:radial-gradient(circle at 42% 34%,#f4f6f7,#aeb5ba)');
    const word = text(face, 'left:0;right:0;top:44px;text-align:center;font:900 88px/1 Plain;letter-spacing:-.05em;color:#22272b', label);
    return (t) => {
      light(t);
      const down = press.reduce((most, at) => Math.max(most, t >= at ? Math.exp(-(t - at) * 9) : 0), 0);
      const lit = press.reduce((most, at) => Math.max(most, t >= at ? Math.exp(-(t - at) * 1.6) : 0), 0);
      face.style.transform = `scale(${1 - down * 0.09})`;
      ring.style.boxShadow = `inset 0 6px 16px #000,0 0 ${20 + lit * 90}px ${8 + lit * 22}px ${accent}`;
      word.style.color = lit > 0.25 ? accent : '#22272b';
      word.style.textShadow = lit > 0.25 ? `0 0 ${lit * 26}px ${accent}` : 'none';
    };
  };

  /** A clock face of figures counting down to the minute that was the clue. */
  kinds.countdown = (root, { label, accent, zero = 1.6, ...look }) => {
    const light = room(root, { ...look, accent, shade: 0.62 });
    const ring = el(root, `left:${CX - 170}px;top:120px;width:340px;height:340px;border-radius:50%`);
    const word = text(root, `left:0;width:${W}px;top:${290 - 56}px;text-align:center;font:900 112px/1 Display;letter-spacing:-.04em;color:#fff;font-variant-numeric:lining-nums tabular-nums`, label);
    const marks = Array.from({ length: 60 }, (_, i) => el(ring, `left:168px;top:0;width:4px;height:${i % 5 ? 12 : 24}px;background:#fff;transform-origin:2px 170px;transform:rotate(${i * 6}deg)`));
    return (t) => {
      light(t);
      const u = clamp(t / zero);
      for (const [i, mark] of marks.entries()) { const on = i / 60 <= u; mark.style.background = on ? accent : '#fff'; mark.style.opacity = on ? 1 : 0.28; mark.style.boxShadow = on ? `0 0 14px ${accent}` : 'none'; }
      const beat = Math.exp(-((t * 2) % 1) * 5);
      word.style.transform = `scale(${1 + beat * 0.04 + (t > zero ? 0.18 * Math.exp(-(t - zero) * 5) : 0)})`;
      word.style.color = t > zero ? accent : '#fff';
    };
  };

  /** Loose letters that find their places and spell the answer. Order comes from the letters, so it never changes. */
  kinds.letters = (root, { label, accent, settle = 1.5, ...look }) => {
    const light = room(root, { ...look, accent, shade: 0.66 });
    const rows = label.split('\n');
    const size = Math.min(84, (W - 52) / Math.max(...rows.map((row) => row.length)) - 5);
    const tiles = rows.flatMap((row, r) => [...row].map((letter, i) => ({ letter, x: CX + (i - row.length / 2) * (size + 5), y: 290 + (r - rows.length / 2) * (size + 12) }))).filter(({ letter }) => letter !== ' ');
    const nodes = tiles.map(({ letter }) => { const tile = el(root, `left:0;top:0;width:${size}px;height:${size * 1.14}px;border-radius:7px;background:#f5efe2;box-shadow:0 8px 20px rgba(0,0,0,.5)`); text(tile, `left:0;right:0;top:${size * 0.16}px;text-align:center;font:900 ${size * 0.76}px/1 Display;color:#1b1713`, letter); return tile; });
    return (t) => {
      light(t);
      for (const [i, node] of nodes.entries()) {
        const home = tiles[i];
        const a = i * 2.39996;
        const far = [CX - size / 2 + Math.cos(a + t * 0.9) * (90 + (i * 37) % 90), 290 + Math.sin(a + t * 0.9) * (120 + (i * 53) % 110)];
        const u = out((t - settle * 0.35 - (i / nodes.length) * settle * 0.5) / 0.42);
        node.style.transform = `translate(${far[0] + (home.x - far[0]) * u}px,${far[1] + (home.y - far[1]) * u}px) rotate(${(1 - u) * Math.sin(a * 3 + t * 2) * 42}deg)`;
        node.style.background = t > settle ? accent : '#f5efe2';
      }
    };
  };

  /** A neon word that stutters and comes on. */
  kinds.neon = (root, { label, accent, on = 0.5, ...look }) => {
    room(root, { ...look, accent, shade: 0.9 })(0);
    for (let r = 0; r < 20; r++) for (let c = -1; c < 6; c++) el(root, `left:${c * 84 + (r % 2) * 42}px;top:${r * 40}px;width:80px;height:36px;background:rgba(255,255,255,.035);border-radius:2px`);
    const halo = el(root, `left:-40px;top:60px;width:${W + 80}px;height:460px;background:radial-gradient(ellipse,${accent},transparent 64%)`);
    const word = text(root, `left:0;width:${W}px;top:${300 - 74}px;text-align:center;font:italic 900 ${Math.min(148, 600 / label.length)}px/1 Display;letter-spacing:-.02em;color:#fff`, label);
    return (t) => {
      const flicker = t < on ? [0.12, 1, 0.1, 0.85, 0.2, 1, 0.35][Math.floor((t / on) * 7)] : 0.94 + 0.06 * Math.sin(t * 31);
      word.style.opacity = 0.2 + 0.8 * flicker;
      word.style.textShadow = `0 0 10px ${accent},0 0 34px ${accent},0 0 90px ${accent}`;
      halo.style.opacity = flicker * 0.5;
      word.style.transform = `scale(${1 + t * 0.02})`;
    };
  };

  /** A wall of posts that empties until nothing is left. */
  kinds.blackout = (root, { accent, gone = 1.6, ...look }) => {
    room(root, { ...look, accent, shade: 0.82 })(0);
    const tiles = Array.from({ length: 15 }, (_, i) => el(root, `left:${30 + (i % 3) * 126}px;top:${96 + Math.floor(i / 3) * 92}px;width:120px;height:86px;border-radius:5px;background:linear-gradient(${35 + i * 29}deg,hsl(${(i * 47) % 360} 42% 62%),hsl(${(i * 47 + 60) % 360} 46% 34%))`));
    return (t) => {
      for (const [i, tile] of tiles.entries()) {
        const left = t - ((i * 7) % 15) / 15 * gone;
        tile.style.opacity = left > 0 ? 0 : 1;
        tile.style.transform = `scale(${left > -0.12 ? 0.8 : 1})`;
        tile.style.filter = left > -0.12 ? 'brightness(3)' : 'none';
      }
    };
  };

  const flyer = (root, size, color) => el(root, `left:0;top:0;width:${size}px`, `<svg viewBox="-50 -42 100 84" style="display:block;overflow:visible;fill:${color}"><g class="w"><path d="M0,-4 C10,-38 46,-40 47,-16 C48,2 22,6 0,4 Z"/><path d="M0,4 C20,4 36,12 30,28 C24,40 6,28 0,8 Z" opacity=".8"/></g><g class="w"><path d="M0,-4 C-10,-38 -46,-40 -47,-16 C-48,2 -22,6 0,4 Z"/><path d="M0,4 C-20,4 -36,12 -30,28 C-24,40 -6,28 0,8 Z" opacity=".8"/></g><ellipse rx="2.4" ry="14" cy="3" fill="#2a1030"/></svg>`);
  /** One butterfly, very close, wings beating; then many. */
  kinds.butterflies = (root, { accent, burst = 1.1, ...look }) => {
    const light = room(root, { ...look, accent, shade: 0.4 });
    const one = flyer(root, 330, '#fff');
    const many = Array.from({ length: 34 }, (_, i) => flyer(root, 44 + ((i * 31) % 60), ['#fff', accent, '#ffd6ec', '#c9b8ff'][i % 4]));
    const flap = (node, t, rate) => { for (const wing of node.querySelectorAll('.w')) wing.setAttribute('transform', `scale(${(0.3 + 0.7 * Math.abs(Math.cos(t * rate))).toFixed(3)},1)`); };
    return (t) => {
      light(t);
      flap(one, t, 5.2);
      one.style.transform = `translate(${CX - 165}px,${150 + Math.sin(t * 3) * 14}px) rotate(${Math.sin(t * 2) * 7}deg) scale(${1 + t * 0.05})`;
      one.style.opacity = t > burst + 0.15 ? clamp(1 - (t - burst - 0.15) * 4) : 1;
      for (const [i, node] of many.entries()) {
        const s = t - burst - (i % 7) * 0.02;
        const a = i * 2.39996;
        const r = out(s / 1.4) * (90 + ((i * 61) % 300));
        node.style.opacity = clamp(s * 9);
        node.style.transform = `translate(${CX - 30 + Math.cos(a) * r}px,${270 + Math.sin(a) * r * 1.25 - Math.max(0, s) * 26}px) rotate(${Math.cos(a) * 40 + Math.sin(t * 2 + i) * 14}deg)`;
        flap(node, t + i, 9 + (i % 4));
      }
    };
  };

  /** Tall palms against a low sun, counted one by one. */
  kinds.palms = (root, { count, accent, every = 0.2, ...look }) => {
    const light = room(root, { ...look, accent, shade: 0.3 });
    el(root, `left:${CX - 120}px;top:230px;width:240px;height:240px;border-radius:50%;background:radial-gradient(circle,#fff2d8,${accent});box-shadow:0 0 120px ${accent}`);
    const frond = Array.from({ length: 9 }, (_, i) => `<path d="M0,0 Q${Math.cos((i / 8) * Math.PI) * 34},${-30 - Math.sin((i / 8) * Math.PI) * 16} ${Math.cos((i / 8) * Math.PI) * 62},${-Math.sin((i / 8) * Math.PI) * 26 + 16}" stroke-width="7" fill="none"/>`).join('');
    const trees = Array.from({ length: count }, (_, i) => el(root, `left:${(W / (count + 1)) * (i + 1) - 45}px;top:${150 + ((i * 47) % 90)}px;width:90px;transform-origin:50% 100%`, `<svg viewBox="-62 -50 124 560" style="display:block;overflow:visible" stroke="#160d1d" stroke-linecap="round">${frond}<path d="M0,0 Q${i % 2 ? 9 : -9},250 0,560" stroke-width="8" fill="none"/></svg>`));
    el(root, `left:0;right:0;top:530px;bottom:0;background:#160d1d`);
    return (t) => { light(t); for (const [i, tree] of trees.entries()) tree.style.transform = `translateY(${(1 - back((t + 0.2 - i * every) / 0.35)) * 480}px) rotate(${Math.sin(t * 1.5 + i) * 1.3}deg)`; };
  };

  /** A case that snaps open on its light. */
  kinds.briefcase = (root, { label, accent, shell = '#a9dcc6', open = 1.1, ...look }) => {
    const light = room(root, { ...look, accent, shade: 0.7 });
    const beam = el(root, `left:-20px;top:30px;width:${W + 40}px;height:320px;background:radial-gradient(ellipse at 50% 100%,#fff3df,${accent} 28%,transparent 68%)`);
    const lid = el(root, `left:${CX - 160}px;top:190px;width:320px;height:130px;background:${shell};border-radius:18px 18px 4px 4px;transform-origin:50% 100%;box-shadow:inset 0 0 0 5px rgba(0,0,0,.14)`);
    const base = el(root, `left:${CX - 160}px;top:320px;width:320px;height:130px;background:${shell};border-radius:4px 4px 18px 18px;box-shadow:inset 0 0 0 5px rgba(0,0,0,.14),0 34px 70px rgba(0,0,0,.6)`);
    for (const x of [58, 238]) el(base, `left:${x}px;top:-9px;width:26px;height:24px;border-radius:4px;background:#e8c46a`);
    text(base, `left:0;right:0;top:34px;text-align:center;font:900 54px/1 Display;color:${accent}`, label);
    return (t) => {
      light(t);
      const shake = t < open ? Math.sin(t * 46) * clamp((t - open + 0.5) * 2) * 2.4 : 0;
      const u = back((t - open) / 0.4);
      lid.style.transform = `translateX(${shake}px) perspective(700px) rotateX(${t > open ? u * 68 : 0}deg)`;
      base.style.transform = `translateX(${shake}px)`;
      beam.style.opacity = t > open ? 0.95 : 0.1;
    };
  };

  /** A target with a number in its eye; the arrow arrives. */
  kinds.target = (root, { label, accent, hit = 0.7, ...look }) => {
    const light = room(root, { ...look, accent, shade: 0.5 });
    const board = el(root, `left:${CX - 165}px;top:120px;width:330px;height:330px`);
    for (const [i, size] of [330, 262, 194, 126].entries()) el(board, `left:${(330 - size) / 2}px;top:${(330 - size) / 2}px;width:${size}px;height:${size}px;border-radius:50%;background:${i % 2 ? '#fff' : accent};box-shadow:0 0 0 2px rgba(0,0,0,.12)`);
    text(board, 'left:0;right:0;top:112px;text-align:center;font:900 100px/1 Plain;color:#1d1126', label);
    const arrow = el(root, `left:${CX}px;top:262px;width:330px;height:8px;background:#f3e3c3;transform-origin:0 50%;box-shadow:0 12px 14px rgba(0,0,0,.35)`);
    for (const y of [-13, 8]) el(arrow, `right:0;top:${y}px;width:66px;height:13px;background:#1d1126;transform:skewX(${y < 0 ? 40 : -40}deg)`);
    return (t) => {
      light(t);
      const u = clamp((t - hit + 0.14) / 0.14);
      const shake = t > hit ? Math.exp(-(t - hit) * 7) * Math.sin((t - hit) * 60) : 0;
      arrow.style.transform = `translate(${44 + (1 - u) * 420}px,${-22 - (1 - u) * 190}px) rotate(${-24 + shake * 5}deg)`;
      board.style.transform = `scale(${1 + t * 0.02}) rotate(${shake * 2.5}deg)`;
    };
  };

  /** A round vault door: the wheel turns, the bolts draw back, the light comes out. */
  kinds.vault = (root, { accent, open = 1.2, ...look }) => {
    const light = room(root, { ...look, accent, shade: 0.75 });
    const glow = el(root, `left:${CX - 270}px;top:20px;width:540px;height:540px;background:radial-gradient(circle,#fff,${accent} 34%,transparent 68%)`);
    const door = el(root, `left:${CX - 160}px;top:126px;width:320px;height:320px;border-radius:50%;background:radial-gradient(circle at 36% 30%,#7fb2d6,#2d5f86 60%,#173952);box-shadow:inset 0 0 0 16px rgba(255,255,255,.14),0 30px 70px rgba(0,0,0,.6);transform-origin:0 50%`);
    const bolts = Array.from({ length: 12 }, (_, i) => el(door, `left:151px;top:20px;width:18px;height:18px;border-radius:50%;background:#dcecf6;transform-origin:9px 140px;transform:rotate(${i * 30}deg)`));
    const wheel = el(door, 'left:75px;top:75px;width:170px;height:170px;border-radius:50%;border:14px solid #dcecf6;box-sizing:border-box');
    for (let i = 0; i < 3; i++) el(wheel, `left:-14px;top:64px;width:170px;height:13px;background:#dcecf6;transform:rotate(${i * 60}deg)`);
    return (t) => {
      light(t);
      const turn = out(t / open);
      const u = out((t - open) / 0.8);
      wheel.style.transform = `rotate(${turn * 300}deg)`;
      for (const bolt of bolts) bolt.style.opacity = 1 - turn * 0.6;
      door.style.transform = `perspective(900px) rotateY(${-u * 76}deg)`;
      glow.style.opacity = 0.1 + u * 0.85;
    };
  };
}
