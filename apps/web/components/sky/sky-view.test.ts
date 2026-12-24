import { describe, expect, it } from 'vitest';
import {
  FRAME,
  MAX_ZOOM,
  between,
  clampView,
  fitScale,
  fitView,
  isOnScreen,
  isZoomed,
  nearestPoint,
  panBy,
  toModel,
  toScreen,
  viewOn,
  zoomAt,
} from './sky-view';

// The Sky's camera (docs/specs/2026-12-23-the-sky.md), without a browser.

const phone = { w: 390, h: 390 };
const desk = { w: 860, h: 690 };

describe('the whole-galaxy view', () => {
  it('fits the frame into the shorter side, centred', () => {
    for (const size of [phone, desk]) {
      const view = fitView(size);
      expect(toScreen(view, size, 0, 0)).toEqual([size.w / 2, size.h / 2]);
      const [, top] = toScreen(view, size, 0, -FRAME);
      const [, bottom] = toScreen(view, size, 0, FRAME);
      expect(bottom - top).toBeCloseTo(Math.min(size.w, size.h), 6);
      expect(isZoomed(view, size)).toBe(false);
    }
  });

  it('survives a canvas with no size yet', () => {
    expect(fitScale({ w: 0, h: 0 })).toBeGreaterThan(0);
  });
});

describe('zooming', () => {
  it('keeps the point under the finger where it is', () => {
    const view = fitView(phone);
    const before = toModel(view, phone, 300, 120);
    const zoomed = zoomAt(view, phone, 300, 120, 3);
    const after = toModel(zoomed, phone, 300, 120);
    expect(after[0]).toBeCloseTo(before[0], 6);
    expect(after[1]).toBeCloseTo(before[1], 6);
    expect(isZoomed(zoomed, phone)).toBe(true);
  });

  it('stops at the whole galaxy on the way out and at the limit on the way in', () => {
    const fit = fitScale(phone);
    expect(zoomAt(fitView(phone), phone, 10, 10, 0.2).k).toBeCloseTo(fit, 9);
    expect(zoomAt(fitView(phone), phone, 10, 10, 1000).k).toBeCloseTo(fit * MAX_ZOOM, 9);
  });

  it('returns to the centred galaxy when zoomed all the way back out', () => {
    const away = zoomAt(fitView(phone), phone, 380, 20, 6);
    const back = zoomAt(away, phone, 195, 195, 0.01);
    expect(back.x).toBeCloseTo(0, 6);
    expect(back.y).toBeCloseTo(0, 6);
  });
});

describe('panning', () => {
  it('does nothing at the whole-galaxy view, so a drag there can scroll the page', () => {
    const dragged = panBy(fitView(phone), phone, 120, -80);
    expect(dragged.x).toBeCloseTo(0, 9);
    expect(dragged.y).toBeCloseTo(0, 9);
    expect(dragged.k).toBe(fitView(phone).k);
  });

  it('moves the sky with the finger once zoomed in, and never loses the galaxy', () => {
    const zoomed = viewOn(phone, 0, 0, 4);
    const moved = panBy(zoomed, phone, 50, 0);
    expect(toScreen(moved, phone, 0, 0)[0]).toBeCloseTo(phone.w / 2 + 50, 6);
    const far = panBy(zoomed, phone, 1e6, 1e6);
    expect(isOnScreen(far, phone, -FRAME, -FRAME)).toBe(true);
    expect(clampView({ x: 9e9, y: -9e9, k: zoomed.k }, phone).x).toBeLessThanOrEqual(FRAME);
  });
});

describe('a flight', () => {
  it('starts where it was and ends where it was sent', () => {
    const from = fitView(desk);
    const to = viewOn(desk, 400, -300, 5);
    expect(between(from, to, 0)).toEqual(from);
    const end = between(from, to, 1);
    expect(end.x).toBeCloseTo(to.x, 9);
    expect(end.k).toBeCloseTo(to.k, 9);
    const mid = between(from, to, 0.5);
    expect(mid.k).toBeGreaterThan(from.k);
    expect(mid.k).toBeLessThan(to.k);
  });
});

describe('picking', () => {
  const points = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: -500, y: 400 },
  ];

  it('finds the nearest point within reach of the tap, and none when the tap is far from all', () => {
    const view = fitView(phone);
    const [sx, sy] = toScreen(view, phone, 90, 5);
    expect(nearestPoint(points, view, phone, sx, sy, 30)).toBe(1);
    expect(nearestPoint(points, view, phone, sx + 2, sy + 100, 20)).toBe(-1);
  });

  it('reaches less of the sky as the visitor zooms in: the reach is in pixels', () => {
    const wide = fitView(phone);
    const close = viewOn(phone, 0, 0, 8);
    const [wx, wy] = toScreen(wide, phone, 60, 0);
    expect(nearestPoint(points, wide, phone, wx, wy, 20)).toBeGreaterThanOrEqual(0);
    const [cx, cy] = toScreen(close, phone, 50, 0);
    expect(nearestPoint(points, close, phone, cx, cy, 20)).toBe(-1);
  });

  it('keeps to the points it is allowed', () => {
    const view = fitView(phone);
    const [sx, sy] = toScreen(view, phone, 5, 0);
    expect(nearestPoint(points, view, phone, sx, sy, 40, new Uint8Array([0, 1, 0]))).toBe(1);
    expect(nearestPoint(points, view, phone, sx, sy, 5, new Uint8Array([0, 1, 0]))).toBe(-1);
  });
});
