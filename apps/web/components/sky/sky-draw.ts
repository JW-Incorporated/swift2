import { drawLines, drawMarks } from './sky-draw-layers';
import {
  CORE,
  GOLD,
  INK,
  NIGHT,
  armHaze,
  eraSprites,
  fitted,
  label,
  lighten,
  rgba,
  type Box,
} from './sky-paint';
import { CORE_RADIUS, brushFor, type Scene } from './sky-scene';
import { FRAME, fitScale } from './sky-view';

export { starRadius, type Scene, type SkyPick } from './sky-scene';

// One frame of the Sky (docs/specs/2026-12-23-the-sky.md). Everything the canvas shows is drawn
// here from a `Scene`; the same function draws the saved picture. The context is in CSS pixels
// (the caller scales it for the screen's density).

export function drawScene(ctx: CanvasRenderingContext2D, scene: Scene): void {
  const { data, view, size } = scene;
  const brush = brushFor(ctx, scene);
  const { at, scale } = brush;
  const zoom = view.k / fitScale(size);

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.setLineDash([]);
  ctx.fillStyle = NIGHT;
  ctx.fillRect(0, 0, size.w, size.h);
  const [hx, hy] = at(-FRAME, -FRAME);
  ctx.globalAlpha = scene.dim ? 0.7 : 1;
  ctx.drawImage(armHaze(data), hx, hy, 2 * FRAME * view.k, 2 * FRAME * view.k);
  ctx.globalAlpha = 1;

  drawLines(brush);

  // The stars.
  const sprites = eraSprites(data);
  const taken: Box[] = [];
  const named: number[] = [];
  const related = new Set(scene.related);
  for (let i = 0; i < data.stars.length; i++) {
    const star = data.stars[i]!;
    const [x, y] = at(star.x, star.y);
    const r = (CORE_RADIUS[star.m] * scale) / CORE;
    if (x < -r || y < -r || x > size.w + r || y > size.h + r) continue;
    const on =
      i === scene.selected || related.has(i) || (scene.lit ? scene.lit[i] === 1 : !scene.dim);
    // The brightest stars twinkle; the faintest differ a little from each other, as real ones do.
    const twinkle =
      scene.time && star.m === 0 ? 0.84 + 0.16 * Math.sin(scene.time / 620 + i * 1.7) : 1;
    const own = star.m === 2 ? 0.62 + 0.38 * (((i * 2654435761) >>> 0) / 0xffffffff) : 1;
    ctx.globalAlpha = on ? twinkle * own : scene.lit ? 0.2 : 0.4;
    const grown = on && scene.lit ? (scene.layer === 'day' ? 1.7 : 1.25) : 1;
    ctx.drawImage(sprites[star.e]!, x - r * grown, y - r * grown, 2 * r * grown, 2 * r * grown);
    if (on && star.m === 0) {
      // Four fine rays, so a milestone reads as a star and not a dot.
      const ray = r * 0.78 * grown;
      ctx.globalAlpha = 0.34 * twinkle;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - ray, y - 0.4, 2 * ray, 0.8);
      ctx.fillRect(x - 0.4, y - ray, 0.8, 2 * ray);
    }
    if (on && (star.m === 0 ? zoom >= 2.4 : star.m === 1 ? zoom >= 5 : zoom >= 8.5)) named.push(i);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';

  drawMarks(brush);

  // Rings: the newest star, the one under the pointer, the picked one.
  const ring = (index: number, extra: number, color: string, width: number) => {
    const star = data.stars[index]!;
    const [x, y] = at(star.x, star.y);
    ctx.beginPath();
    ctx.arc(x, y, CORE_RADIUS[star.m] * scale + extra, 0, 2 * Math.PI);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  const newest = data.stars.length - 1;
  if (newest >= 0 && scene.layer === 'none' && scene.selected !== newest) {
    const beat = scene.time ? (scene.time % 2400) / 2400 : 0.35;
    ring(newest, 4 + beat * 14, rgba(INK, 0.75 * (1 - beat)), 1.4);
  }
  if (scene.hover >= 0 && scene.hover !== scene.selected) ring(scene.hover, 5, rgba(INK, 0.6), 1);
  if (scene.selected >= 0) {
    ring(scene.selected, 6, INK, 1.6);
    ring(scene.selected, 11, rgba(INK, 0.35), 1);
  }

  // Names: the eras first, newest first, then as many bright stars as fit.
  const eraPx = Math.round(Math.min(15, Math.max(10.5, 11 * Math.min(scale, 1.35))));
  for (let e = data.eras.length - 1; e >= 0; e--) {
    const era = data.eras[e]!;
    const [x, y] = at(era.cx, era.cy);
    if (x < -40 || y < -10 || x > size.w + 40 || y > size.h + 10) continue;
    label(
      ctx,
      taken,
      era.short.toUpperCase(),
      x,
      y,
      `700 ${eraPx}px ${scene.headingFont}`,
      lighten(era.color, 0.45),
    );
  }
  // A day's constellation is the same day in different years: each of its stars says which.
  if (scene.layer === 'day' && scene.path && scene.grow >= 1) {
    for (const i of scene.path) {
      const star = data.stars[i]!;
      const [x, y] = at(star.x, star.y);
      label(
        ctx,
        taken,
        star.d.slice(0, 4),
        x + CORE_RADIUS[star.m] * scale * 1.7 + 6,
        y,
        `600 11px ${scene.bodyFont}`,
        GOLD,
        'left',
      );
    }
  }
  let names = 0;
  for (const i of named) {
    if (names >= 16) break;
    const star = data.stars[i]!;
    const [x, y] = at(star.x, star.y);
    const gap = CORE_RADIUS[star.m] * scale + 7;
    const room = Math.min(260, size.w - x - gap - 6);
    if (x < 0 || y < 12 || room < 70 || y > size.h - 12) continue;
    const font = `500 11px ${scene.bodyFont}`;
    const shown = fitted(ctx, star.q ? `${star.q}: ${star.t}` : star.t, font, room);
    if (label(ctx, taken, shown, x + gap, y, font, rgba(INK, 0.82), 'left')) {
      names++;
    }
  }
  if (scene.hover >= 0 && scene.hover !== scene.selected) {
    const star = data.stars[scene.hover]!;
    const [x, y] = at(star.x, star.y);
    const flip = x > size.w / 2;
    const gap = CORE_RADIUS[star.m] * scale + 9;
    const font = `600 12px ${scene.bodyFont}`;
    const room = Math.min(340, (flip ? x : size.w - x) - gap - 8);
    const text = fitted(ctx, star.q ? `${star.q}: ${star.t}` : star.t, font, room);
    label(ctx, [], text, flip ? x - gap : x + gap, y, font, INK, flip ? 'right' : 'left');
  }
}
