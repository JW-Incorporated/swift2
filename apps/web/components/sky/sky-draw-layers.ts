import { GOLD, NIGHT, bowed, diamond, rgba } from './sky-paint';
import type { Brush } from './sky-scene';

// The lines and marks of the Sky's layers (docs/specs/2026-12-23-the-sky.md): strings, a
// constellation, The Decode's arcs and diamonds, The Clue Web's links and rings.

const BLUE = '#9fc4f0';
const PICKED = '#fff6dc';
/** An unconfirmed egg: how faint its fill and its edge are, and the dashes of that edge. */
const THEORY_FILL = 0.3;
const THEORY_EDGE = 0.75;
const THEORY_DASH = [3, 2.5];

/** Lines go under the stars they join. Leaves the context adding light, for the stars. */
export function drawLines({ ctx, scene, at, cx, cy }: Brush): void {
  const { data } = scene;
  ctx.lineCap = 'round';
  ctx.globalCompositeOperation = 'lighter';
  if (scene.layer === 'strings') {
    ctx.strokeStyle = rgba(GOLD, 0.16);
    ctx.lineWidth = 0.8;
    const pairs = data.links.length / 2;
    const shown = Math.ceil(pairs * scene.grow);
    ctx.beginPath();
    for (let i = 0; i < shown; i++) {
      const a = data.stars[data.links[2 * i]!]!;
      const b = data.stars[data.links[2 * i + 1]!]!;
      bowed(ctx, ...at(a.x, a.y), ...at(b.x, b.y), cx, cy);
    }
    ctx.stroke();
  }
  if (scene.path && scene.path.length > 1) {
    const shown = Math.max(2, Math.ceil(scene.path.length * scene.grow));
    for (const [width, alpha] of [
      [5, 0.1],
      [1.3, 0.75],
    ] as const) {
      ctx.strokeStyle = rgba(GOLD, alpha);
      ctx.lineWidth = width;
      ctx.beginPath();
      for (let i = 0; i < shown; i++) {
        const star = data.stars[scene.path[i]!]!;
        const [x, y] = at(star.x, star.y);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  if (scene.layer === 'decode') {
    data.clues.forEach((clue, i) => {
      const picked = scene.pick?.kind === 'clue' && scene.pick.index === i;
      // Each arc starts a little after the one before, so the whole layer unrolls.
      const t = Math.min(1, Math.max(0, scene.grow * 1.7 - (i / data.clues.length) * 0.7));
      if (t <= 0) return;
      ctx.strokeStyle = picked ? PICKED : rgba(GOLD, scene.pick ? 0.22 : 0.62);
      ctx.lineWidth = picked ? 2.4 : 1.2;
      ctx.setLineDash(clue.confirmed ? [] : [5, 5]);
      ctx.beginPath();
      bowed(ctx, ...at(clue.plant.x, clue.plant.y), ...at(clue.payoff.x, clue.payoff.y), cx, cy, t);
      ctx.stroke();
    });
    ctx.setLineDash([]);
  }
  if (scene.layer === 'eggs') {
    data.eggLinks.forEach((link, i) => {
      if (i / data.eggLinks.length > scene.grow) return;
      const a = data.eggs[link.a]!;
      const b = data.eggs[link.b]!;
      const picked =
        scene.pick?.kind === 'egg' && (scene.pick.index === link.a || scene.pick.index === link.b);
      // A line to a fan theory is dashed, like the theory itself; between confirmed eggs it is solid.
      const theory = !a.confirmed || !b.confirmed;
      ctx.setLineDash(theory ? [2, 5] : []);
      ctx.strokeStyle = picked ? PICKED : rgba(GOLD, scene.pick ? 0.25 : theory ? 0.6 : 0.45);
      ctx.lineWidth = picked ? 2.2 : 1.3;
      ctx.beginPath();
      bowed(ctx, ...at(a.x, a.y), ...at(b.x, b.y), cx, cy);
      ctx.stroke();
    });
    ctx.setLineDash([]);
  }
  if (scene.selected >= 0 && scene.related.length > 0) {
    const from = data.stars[scene.selected]!;
    ctx.strokeStyle = rgba(PICKED, 0.7);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (const other of scene.related) {
      const to = data.stars[other]!;
      bowed(ctx, ...at(from.x, from.y), ...at(to.x, to.y), cx, cy);
    }
    ctx.stroke();
  }
}

/** The layer's own marks sit over the stars. */
export function drawMarks({ ctx, scene, at, scale }: Brush): void {
  const { data } = scene;
  if (scene.layer === 'decode') {
    data.clues.forEach((clue, i) => {
      const picked = scene.pick?.kind === 'clue' && scene.pick.index === i;
      ctx.globalAlpha = scene.pick && !picked ? 0.45 : 1;
      const r = (picked ? 6.5 : 4.5) * Math.min(1.6, Math.sqrt(scale));
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = GOLD;
      ctx.fillStyle = NIGHT;
      diamond(ctx, ...at(clue.plant.x, clue.plant.y), r);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = GOLD;
      diamond(ctx, ...at(clue.payoff.x, clue.payoff.y), r);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }
  if (scene.layer === 'eggs') {
    data.eggs.forEach((egg, i) => {
      const picked = scene.pick?.kind === 'egg' && scene.pick.index === i;
      const [x, y] = at(egg.x, egg.y);
      const colour = egg.kind === 'payoff' ? GOLD : BLUE;
      ctx.beginPath();
      ctx.arc(x, y, (picked ? 7 : 5) * Math.min(1.6, Math.sqrt(scale)), 0, 2 * Math.PI);
      // A fan theory is faded and its edge is dashed; a confirmed egg is solid.
      ctx.fillStyle =
        egg.kind !== 'payoff' ? NIGHT : egg.confirmed ? GOLD : rgba(GOLD, THEORY_FILL);
      ctx.strokeStyle = egg.confirmed ? colour : rgba(colour, THEORY_EDGE);
      ctx.setLineDash(egg.confirmed ? [] : THEORY_DASH);
      ctx.lineWidth = 1.8;
      ctx.fill();
      ctx.stroke();
    });
    ctx.setLineDash([]);
  }
}
