/* global window */
// Pictures of what a story is about, for the many that have no photo of the moment itself: an
// award, a film, a stage, a chart, a record. They say nothing the headline does not. Added to the
// drawn pictures (drawn.mjs) in the browser, so installEmblems may use nothing from this module.
const ABOUT = [
  ['globe', /\bgolden globe/i],
  ['cup', /\b(?:awards?|nominat\w+|nominees?|nod|wins?|won|honou?r\w*|grammys?|oscars?|critics choice|hall of fame)\b/i],
  ['reel', /\b(?:films?|movies?|documentary|video|trailer|toy story|netflix|disney)\b/i],
  ['chart', /\b(?:no\. ?\d+|number one|tops?|charts?|records?|stream\w*|airplay|certified|sales|sells|list)\b/i],
  ['mic', /\b(?:shows?|sings?|sang|stage|concerts?|tour|perform\w*|live|duet|guests?)\b/i],
  ['vinyl', /\b(?:songs?|albums?|singles?|tracks?|music|listen\w*)\b/i],
];
export const emblemFor = (title) => ABOUT.find(([, words]) => words.test(title))?.[0] ?? null;
export const EMBLEMS = ABOUT.map(([name]) => name);

export function installEmblems() {
  const { el, text, room, clamp, out, back, W, kinds } = window.drawn;
  const CX = W / 2;
  const svg = (body) => `<svg viewBox="-160 -170 320 340" width="352" height="374" style="display:block;overflow:visible">
    <defs><linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset=".45" stop-color="#e9b949"/><stop offset="1" stop-color="#8a5a12"/></linearGradient>
    <radialGradient id="ball" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff6d2"/><stop offset=".5" stop-color="#e8b443"/><stop offset="1" stop-color="#7a4c0d"/></radialGradient>
    <linearGradient id="steel" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5d6068"/><stop offset=".4" stop-color="#f2f3f5"/><stop offset="1" stop-color="#4b4e56"/></linearGradient></defs>${body}</svg>`;

  /** Each returns `{ body, move(node, t) }`. */
  const draw = {
    globe: () => ({
      body: `<rect x="-62" y="112" width="124" height="46" rx="5" fill="#f1ece0"/><rect x="-48" y="98" width="96" height="18" rx="4" fill="url(#gold)"/><path d="M-16,100 L-8,62 H8 L16,100Z" fill="url(#gold)"/>
        <circle r="104" cy="-34" fill="url(#ball)"/><g class="lines" transform="translate(0 -34)" fill="none" stroke="#6d430a" stroke-opacity=".55" stroke-width="3">${[0, 1, 2, 3, 4].map(() => '<ellipse ry="104" rx="50"/>').join('')}<path d="M-104,0H104M-90,-52H90M-90,52H90"/></g>`,
      move: (node, t) => [...node.querySelectorAll('ellipse')].forEach((e, i) => { const a = ((i / 5 + t * 0.16) % 1) * Math.PI; e.setAttribute('rx', Math.abs(Math.cos(a)) * 104); }),
    }),
    cup: () => ({
      body: `<path d="M-70,-120 H70 C70,-10 40,34 0,40 C-40,34 -70,-10 -70,-120Z" fill="url(#gold)"/><path d="M-70,-100 C-132,-104 -124,-14 -50,-8 M70,-100 C132,-104 124,-14 50,-8" fill="none" stroke="url(#gold)" stroke-width="13"/>
        <path d="M-12,38 H12 L18,94 H-18Z" fill="url(#gold)"/><rect x="-56" y="92" width="112" height="20" rx="5" fill="url(#gold)"/><rect x="-68" y="112" width="136" height="42" rx="5" fill="#f1ece0"/><path class="star" d="M0,-92 L12,-60 46,-58 19,-37 29,-4 0,-23 -29,-4 -19,-37 -46,-58 -12,-60Z" fill="#fff8dd"/>`,
      move: (node, t) => node.querySelector('.star').setAttribute('transform', `translate(0 -48) rotate(${Math.sin(t * 2.6) * 9}) scale(${1 + 0.07 * Math.sin(t * 5)}) translate(0 48)`),
    }),
    reel: (accent) => ({
      body: `<path class="strip" d="M-190,118 C-90,168 60,66 200,128" fill="none" stroke="#17130f" stroke-width="52"/><path class="holes" d="M-190,118 C-90,168 60,66 200,128" fill="none" stroke="${accent}" stroke-width="34" stroke-dasharray="46 10"/>
        <g class="wheel" transform="translate(0 -30)"><circle r="122" fill="url(#steel)"/><circle r="108" fill="#22242a"/>${[0, 1, 2, 3, 4].map((i) => `<circle cx="${Math.cos(i * 1.2566) * 64}" cy="${Math.sin(i * 1.2566) * 64}" r="30" fill="${accent}"/>`).join('')}<circle r="20" fill="url(#steel)"/></g>`,
      move: (node, t) => { node.querySelector('.wheel').setAttribute('transform', `translate(0 -30) rotate(${t * 95})`); node.querySelector('.holes').setAttribute('stroke-dashoffset', -t * 120); },
    }),
    mic: () => ({
      body: `<rect x="-7" y="-20" width="14" height="178" fill="url(#steel)"/><ellipse cy="160" rx="74" ry="13" fill="url(#steel)"/><g class="head"><path d="M-20,-34 H20 L12,44 H-12Z" fill="#1c1d22"/><rect x="-32" y="-46" width="64" height="16" rx="7" fill="url(#steel)"/><circle cy="-92" r="55" fill="url(#steel)"/><g stroke="#3a3c43" stroke-opacity=".7" stroke-width="2.5" fill="none">${[-36, -18, 0, 18, 36].map((y) => `<path d="M${-Math.sqrt(3025 - y * y)},${y - 92} H${Math.sqrt(3025 - y * y)}"/><path d="M${y},${-92 - Math.sqrt(3025 - y * y)} V${-92 + Math.sqrt(3025 - y * y)}"/>`).join('')}</g></g>`,
      move: (node, t) => node.querySelector('.head').setAttribute('transform', `rotate(${Math.sin(t * 2) * 5} 0 40)`),
    }),
    chart: (accent) => ({
      body: `${[0.34, 0.5, 0.44, 0.7, 1].map((_h, i) => `<rect class="bar" x="${-140 + i * 58}" width="44" rx="6" fill="${i === 4 ? accent : '#f1ece0'}" fill-opacity="${i === 4 ? 1 : 0.35 + i * 0.1}"/>`).join('')}<path class="line" d="M-118,42 L-60,0 -2,16 56,-58 114,-132" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="420"/>`,
      move: (node, t) => {
        [0.34, 0.5, 0.44, 0.7, 1].forEach((h, i) => { const tall = 270 * h * out((t - i * 0.09) / 0.5) * (1 + 0.015 * Math.sin(t * 4 + i)); const bar = node.querySelectorAll('.bar')[i]; bar.setAttribute('height', tall); bar.setAttribute('y', 150 - tall); });
        node.querySelector('.line').setAttribute('stroke-dashoffset', 420 * (1 - out((t - 0.3) / 0.8)));
      },
    }),
    vinyl: (accent) => ({
      body: `<g class="disc"><circle r="150" fill="#131217"/>${[138, 124, 110, 96, 82, 68].map((r) => `<circle r="${r}" fill="none" stroke="#34323c" stroke-width="2"/>`).join('')}<path d="M0,0 L-60,-137 A150,150 0 0 1 10,-149Z" fill="#fff" fill-opacity=".12"/><path d="M0,0 L60,137 A150,150 0 0 1 -10,149Z" fill="#fff" fill-opacity=".08"/><circle r="54" fill="${accent}"/><path d="M-34,-12H34M-24,14H24" stroke="#131217" stroke-width="5"/><circle r="7" fill="#f1ece0"/></g>`,
      move: (node, t) => node.querySelector('.disc').setAttribute('transform', `rotate(${t * 130})`),
    }),
  };

  kinds.emblem = (root, { name, item, accent, label, ...look }) => {
    const light = room(root, { ...look, accent, shade: 0.5, ground: 0.8 });
    const beams = [-1, 1].map((side) => el(root, `left:${CX - 70}px;top:-120px;width:140px;height:640px;background:linear-gradient(#fff,transparent 88%);opacity:.16;clip-path:polygon(38% 0,62% 0,100% 100%,0 100%);transform-origin:50% 0`, '', 'div')).map((node, i) => [node, i ? 1 : -1]);
    const { body, move } = draw[name](accent);
    const host = el(root, `left:${CX - 176}px;top:56px;width:352px;height:374px;filter:drop-shadow(0 24px 34px rgba(0,0,0,.55))`, svg(body));
    if (item) host.dataset.llItem = item;
    const chip = label ? text(root, `left:28px;top:104px;padding:8px 15px 9px;background:${accent};color:#0b0b10;font:800 25px/1 Plain;border-radius:4px`, label) : null;
    return (t) => {
      light(t);
      for (const [node, side] of beams) node.style.transform = `translateX(${side * 110}px) rotate(${side * (15 + Math.sin(t * 1.9 + side) * 9)}deg)`;
      const u = back(t / 0.34);
      host.style.transform = `translateY(${(1 - out(t / 0.3)) * 150}px) rotate(${(1 - u) * -14 + Math.sin(t * 1.4) * 2}deg) scale(${0.55 + 0.4 * clamp(u, 0, 1.2) + t * 0.016})`;
      move(host, t);
      if (chip) chip.style.transform = `rotate(${-5 + (1 - back((t - 0.1) / 0.25)) * 20}deg)`;
    };
  };
}
