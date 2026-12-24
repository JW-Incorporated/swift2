// The Sky's camera (docs/specs/2026-12-23-the-sky.md): pure arithmetic between the model's square
// and the canvas, so panning, zooming and picking can be tested without a browser.

/** The model point at the middle of the canvas, and how many canvas pixels one model unit is. */
export interface View {
  x: number;
  y: number;
  k: number;
}

export interface Size {
  w: number;
  h: number;
}

/** Half the side of the square the whole galaxy fits in, with room for the outer arm's edge. */
export const FRAME = 1090;
/** How far in a visitor can go, as a multiple of the whole-galaxy view. */
export const MAX_ZOOM = 16;

export function fitScale(size: Size): number {
  return Math.max(0.01, Math.min(size.w, size.h) / (2 * FRAME));
}

export function fitView(size: Size): View {
  return { x: 0, y: 0, k: fitScale(size) };
}

/** True once the visitor has zoomed in: from then on a drag pans the sky and not the page. */
export function isZoomed(view: View, size: Size): boolean {
  return view.k > fitScale(size) * 1.04;
}

export function toScreen(view: View, size: Size, x: number, y: number): [number, number] {
  return [(x - view.x) * view.k + size.w / 2, (y - view.y) * view.k + size.h / 2];
}

export function toModel(view: View, size: Size, sx: number, sy: number): [number, number] {
  return [(sx - size.w / 2) / view.k + view.x, (sy - size.h / 2) / view.k + view.y];
}

/** Keeps the zoom between the whole galaxy and MAX_ZOOM, and the galaxy from leaving the canvas. */
export function clampView(view: View, size: Size): View {
  const fit = fitScale(size);
  const k = Math.min(fit * MAX_ZOOM, Math.max(fit, view.k));
  // At the whole-galaxy view the middle is pinned; zoomed in, the middle may travel to the frame's edge.
  const reachX = Math.max(0, FRAME - size.w / 2 / k);
  const reachY = Math.max(0, FRAME - size.h / 2 / k);
  return {
    x: Math.min(reachX, Math.max(-reachX, view.x)),
    y: Math.min(reachY, Math.max(-reachY, view.y)),
    k,
  };
}

/** Zooms by `factor`, keeping the model point under the canvas point (sx, sy) where it is. */
export function zoomAt(view: View, size: Size, sx: number, sy: number, factor: number): View {
  const fit = fitScale(size);
  const k = Math.min(fit * MAX_ZOOM, Math.max(fit, view.k * factor));
  const [mx, my] = toModel(view, size, sx, sy);
  return clampView({ x: mx - (sx - size.w / 2) / k, y: my - (sy - size.h / 2) / k, k }, size);
}

export function panBy(view: View, size: Size, dx: number, dy: number): View {
  return clampView({ x: view.x - dx / view.k, y: view.y - dy / view.k, k: view.k }, size);
}

/** A view with the model point (x, y) in the middle, at `zoom` times the whole-galaxy view. */
export function viewOn(size: Size, x: number, y: number, zoom: number): View {
  return clampView({ x, y, k: fitScale(size) * zoom }, size);
}

/** The view part of the way from `a` to `b`: the zoom moves by ratio, so a flight feels even. */
export function between(a: View, b: View, t: number): View {
  const ease = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
  return {
    x: a.x + (b.x - a.x) * ease,
    y: a.y + (b.y - a.y) * ease,
    k: a.k * (b.k / a.k) ** ease,
  };
}

/** True when the model point is on the canvas with `margin` pixels to spare. */
export function isOnScreen(view: View, size: Size, x: number, y: number, margin = 0): boolean {
  const [sx, sy] = toScreen(view, size, x, y);
  return sx >= margin && sx <= size.w - margin && sy >= margin && sy <= size.h - margin;
}

/**
 * The index of the point nearest the canvas point (sx, sy), or -1 when none is within `reach`
 * pixels. `allowed`, when given, limits the search to the points it marks.
 */
export function nearestPoint(
  points: readonly { x: number; y: number }[],
  view: View,
  size: Size,
  sx: number,
  sy: number,
  reach: number,
  allowed?: Uint8Array | null,
): number {
  const [mx, my] = toModel(view, size, sx, sy);
  let best = -1;
  let bestGap = (reach / view.k) ** 2;
  for (let i = 0; i < points.length; i++) {
    if (allowed && !allowed[i]) continue;
    const p = points[i]!;
    const gap = (p.x - mx) ** 2 + (p.y - my) ** 2;
    if (gap <= bestGap) {
      bestGap = gap;
      best = i;
    }
  }
  return best;
}
