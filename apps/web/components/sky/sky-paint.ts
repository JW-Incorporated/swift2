import type { SkyData } from '@/lib/longlive/sky-data';
import { FRAME } from './sky-view';

// The Sky's paint box: the things drawn once and reused every frame (a glow sprite per era, the
// arm's haze), and the small canvas helpers the scene shares. Browser-only.

export const GOLD = '#f3cf7a';
export const INK = '#f3efe6';
export const NIGHT = '#07070d';

const SPRITE = 64;
/** How much of a sprite's radius is the star's bright core. */
export const CORE = 0.22;
const HAZE = 640;

function hexRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgba(hex: string, alpha: number): string {
  const [r, g, b] = hexRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** The colour part of the way to white: an era's accent, light enough to read as text on the night. */
export function lighten(hex: string, amount: number): string {
  const [r, g, b] = hexRgb(hex).map((c) => Math.round(c + (255 - c) * amount)) as [
    number,
    number,
    number,
  ];
  return `rgb(${r}, ${g}, ${b})`;
}

function blank(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  return [canvas, canvas.getContext('2d')!];
}

const sprites = new WeakMap<SkyData, HTMLCanvasElement[]>();

/** One star sprite per era: a white core in a halo of the era's colour. */
export function eraSprites(data: SkyData): HTMLCanvasElement[] {
  let made = sprites.get(data);
  if (!made) {
    made = data.eras.map((era) => {
      const [canvas, ctx] = blank(SPRITE);
      const half = SPRITE / 2;
      const glow = ctx.createRadialGradient(half, half, 0, half, half, half);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(CORE * 0.7, lighten(era.color, 0.7));
      glow.addColorStop(CORE * 1.5, rgba(era.color, 0.5));
      glow.addColorStop(0.62, rgba(era.color, 0.1));
      glow.addColorStop(1, rgba(era.color, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, SPRITE, SPRITE);
      return canvas;
    });
    sprites.set(data, made);
  }
  return made;
}

const hazes = new WeakMap<SkyData, HTMLCanvasElement>();

/** The arm's haze, each stretch in its era's colour, drawn once over the whole frame. */
export function armHaze(data: SkyData): HTMLCanvasElement {
  let made = hazes.get(data);
  if (!made) {
    const [canvas, ctx] = blank(HAZE);
    const scale = HAZE / (2 * FRAME);
    ctx.globalCompositeOperation = 'lighter';
    const blob = (x: number, y: number, r: number, color: string, alpha: number) => {
      const cx = (x + FRAME) * scale;
      const cy = (y + FRAME) * scale;
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * scale);
      glow.addColorStop(0, rgba(color, alpha));
      glow.addColorStop(1, rgba(color, 0));
      ctx.fillStyle = glow;
      ctx.fillRect(cx - r * scale, cy - r * scale, 2 * r * scale, 2 * r * scale);
    };
    for (const era of data.eras) {
      for (let i = 0; i + 2 < era.glow.length; i += 3) {
        blob(era.glow[i]!, era.glow[i + 1]!, era.glow[i + 2]!, era.color, 0.1);
      }
    }
    // The bright middle every spiral has.
    blob(0, 0, 230, '#ffe9c4', 0.2);
    made = canvas;
    hazes.set(data, made);
  }
  return made;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Draws a line of text with a dark edge so it reads over stars, unless it would sit on one
 * already drawn this frame (`taken`). Returns whether it was drawn.
 */
/** `text`, cut with an ellipsis to the longest start of it that fits `width` in `font`. */
export function fitted(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: string,
  width: number,
): string {
  ctx.font = font;
  if (ctx.measureText(text).width <= width) return text;
  let cut = text.length - 1;
  while (cut > 1 && ctx.measureText(`${text.slice(0, cut).trimEnd()}…`).width > width) cut--;
  return `${text.slice(0, cut).trimEnd()}…`;
}

export function label(
  ctx: CanvasRenderingContext2D,
  taken: Box[],
  text: string,
  x: number,
  y: number,
  font: string,
  color: string,
  align: CanvasTextAlign = 'center',
): boolean {
  ctx.font = font;
  const w = ctx.measureText(text).width;
  const h = parseFloat(/(\d+(\.\d+)?)px/.exec(font)?.[1] ?? '12') * 1.25;
  const box = {
    x: (align === 'center' ? x - w / 2 : align === 'right' ? x - w : x) - 3,
    y: y - h / 2 - 1,
    w: w + 6,
    h: h + 2,
  };
  if (
    taken.some(
      (t) => box.x < t.x + t.w && box.x + box.w > t.x && box.y < t.y + t.h && box.y + box.h > t.y,
    )
  ) {
    return false;
  }
  taken.push(box);
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(7, 7, 13, 0.82)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  return true;
}

/** A diamond: The Decode's mark for a clue's two ends. */
export function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.lineTo(x + r, y);
  ctx.lineTo(x, y + r);
  ctx.lineTo(x - r, y);
  ctx.closePath();
}

/**
 * The first `t` of a curve from a to b that bows toward (cx, cy): a string across the galaxy
 * leans to the middle, so two strings between the same turns do not lie on top of each other.
 */
export function bowed(
  ctx: CanvasRenderingContext2D,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  t = 1,
): void {
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  const kx = mx + (cx - mx) * 0.32;
  const ky = my + (cy - my) * 0.32;
  const qx = ax + (kx - ax) * t;
  const qy = ay + (ky - ay) * t;
  const rx = kx + (bx - kx) * t;
  const ry = ky + (by - ky) * t;
  ctx.moveTo(ax, ay);
  ctx.quadraticCurveTo(qx, qy, qx + (rx - qx) * t, qy + (ry - qy) * t);
}
