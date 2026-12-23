'use client';

import { useCallback, useEffect, useMemo, useRef, type PointerEvent, type RefObject } from 'react';
import {
  between,
  clampView,
  fitView,
  isZoomed,
  panBy,
  zoomAt,
  type Size,
  type View,
} from './sky-view';

// The Sky's camera in the browser: it owns the canvas's size, the view, and every gesture that
// moves it (drag, pinch, wheel, double tap, a flight to somewhere). All of it lives in refs: a
// frame of panning must not be a React render.

/** The canvas is never drawn sharper than this: a 3x phone would paint more than twice the pixels for no visible gain. */
const MAX_DENSITY = 2;
const TAP_SLOP = 9;
const TAP_MS = 450;

export interface CameraEvents {
  /** The view or the size changed: draw a frame. */
  onChange: () => void;
  /** A tap or click at a canvas point that was not a drag. */
  onTap: (sx: number, sy: number, touch: boolean) => void;
  /** The mouse is over a canvas point, or left (null). */
  onHover: (point: [number, number] | null) => void;
  /** The view crossed between "the whole galaxy" and "zoomed in". */
  onZoomed: (zoomed: boolean) => void;
  /** The visitor moved the view themselves: a drag, a pinch, the wheel, a double tap. Not a flight. */
  onHand: () => void;
}

export interface Camera {
  view: RefObject<View>;
  size: RefObject<Size>;
  density: RefObject<number>;
  flyTo: (target: View, ms?: number) => void;
  zoomBy: (factor: number) => void;
  reset: () => void;
  handlers: {
    onPointerDown: (e: PointerEvent<HTMLCanvasElement>) => void;
    onPointerMove: (e: PointerEvent<HTMLCanvasElement>) => void;
    onPointerUp: (e: PointerEvent<HTMLCanvasElement>) => void;
    onPointerCancel: (e: PointerEvent<HTMLCanvasElement>) => void;
    onPointerLeave: () => void;
    onDoubleClick: (e: { clientX: number; clientY: number }) => void;
  };
}

export function useSkyCamera(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  events: CameraEvents,
  still: boolean,
): Camera {
  const view = useRef<View>({ x: 0, y: 0, k: 0.2 });
  const size = useRef<Size>({ w: 0, h: 0 });
  const density = useRef(1);
  const flight = useRef(0);
  const wasZoomed = useRef(false);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const press = useRef({ at: 0, moved: 0, x: 0, y: 0, many: false });
  const handlers = useRef(events);
  useEffect(() => {
    handlers.current = events;
  });

  const moved = useCallback((next: View) => {
    view.current = next;
    const zoomed = isZoomed(next, size.current);
    if (zoomed !== wasZoomed.current) {
      wasZoomed.current = zoomed;
      handlers.current.onZoomed(zoomed);
    }
    handlers.current.onChange();
  }, []);

  const flyTo = useCallback(
    (target: View, ms = 650) => {
      cancelAnimationFrame(flight.current);
      const from = view.current;
      const to = clampView(target, size.current);
      if (still || ms <= 0) return moved(to);
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min(1, (now - start) / ms);
        moved(between(from, to, t));
        if (t < 1) flight.current = requestAnimationFrame(step);
      };
      flight.current = requestAnimationFrame(step);
    },
    [moved, still],
  );

  const zoomBy = useCallback(
    (factor: number) => {
      const s = size.current;
      flyTo(zoomAt(view.current, s, s.w / 2, s.h / 2, factor), 280);
    },
    [flyTo],
  );

  const reset = useCallback(() => flyTo(fitView(size.current)), [flyTo]);

  // The canvas follows its box. At the whole-galaxy view it stays the whole galaxy.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const fit = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      if (w === 0 || h === 0) return;
      const whole = size.current.w === 0 || !isZoomed(view.current, size.current);
      density.current = Math.min(MAX_DENSITY, window.devicePixelRatio || 1);
      size.current = { w, h };
      canvas.width = Math.round(w * density.current);
      canvas.height = Math.round(h * density.current);
      moved(whole ? fitView(size.current) : clampView(view.current, size.current));
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(canvas);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(flight.current);
    };
  }, [canvasRef, moved]);

  // The wheel zooms only when asked to (Ctrl or a trackpad pinch) or once zoomed in: over the
  // whole galaxy a plain scroll still scrolls the page.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      const pinch = e.ctrlKey || e.metaKey;
      if (!pinch && !isZoomed(view.current, size.current)) return;
      e.preventDefault();
      cancelAnimationFrame(flight.current);
      const box = canvas.getBoundingClientRect();
      const factor = Math.exp(-e.deltaY * (pinch ? 0.012 : 0.0018));
      handlers.current.onHand();
      moved(zoomAt(view.current, size.current, e.clientX - box.left, e.clientY - box.top, factor));
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [canvasRef, moved]);

  return useMemo(() => {
    const local = (e: { clientX: number; clientY: number }): [number, number] => {
      const box = canvasRef.current!.getBoundingClientRect();
      return [e.clientX - box.left, e.clientY - box.top];
    };
    const spread = () => {
      const [a, b] = [...pointers.current.values()];
      return a && b
        ? { gap: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
        : null;
    };
    const release = (e: PointerEvent<HTMLCanvasElement>) => {
      pointers.current.delete(e.pointerId);
    };
    return {
      view,
      size,
      density,
      flyTo,
      zoomBy,
      reset,
      handlers: {
        onPointerDown(e) {
          const [x, y] = local(e);
          cancelAnimationFrame(flight.current);
          pointers.current.set(e.pointerId, { x, y });
          e.currentTarget.setPointerCapture(e.pointerId);
          press.current =
            pointers.current.size === 1
              ? { at: performance.now(), moved: 0, x, y, many: false }
              : { ...press.current, many: true };
        },
        onPointerMove(e) {
          const [x, y] = local(e);
          const held = pointers.current.get(e.pointerId);
          if (!held) {
            if (e.pointerType === 'mouse') handlers.current.onHover([x, y]);
            return;
          }
          const before = spread();
          pointers.current.set(e.pointerId, { x, y });
          press.current.moved += Math.abs(x - held.x) + Math.abs(y - held.y);
          const after = spread();
          if (before && after && before.gap > 0) {
            const zoomedIn = zoomAt(
              view.current,
              size.current,
              after.x,
              after.y,
              after.gap / before.gap,
            );
            handlers.current.onHand();
            moved(panBy(zoomedIn, size.current, after.x - before.x, after.y - before.y));
          } else if (press.current.moved > TAP_SLOP || e.pointerType === 'mouse') {
            handlers.current.onHand();
            moved(panBy(view.current, size.current, x - held.x, y - held.y));
          }
        },
        onPointerUp(e) {
          const p = press.current;
          const tap =
            pointers.current.size === 1 &&
            !p.many &&
            p.moved <= TAP_SLOP &&
            performance.now() - p.at < TAP_MS;
          release(e);
          if (tap) handlers.current.onTap(p.x, p.y, e.pointerType !== 'mouse');
        },
        onPointerCancel: release,
        onPointerLeave() {
          handlers.current.onHover(null);
        },
        onDoubleClick(e) {
          const [x, y] = local(e);
          handlers.current.onHand();
          flyTo(zoomAt(view.current, size.current, x, y, 2.2), 320);
        },
      },
    };
  }, [canvasRef, flyTo, moved, reset, zoomBy]);
}
