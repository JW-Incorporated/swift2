// @vitest-environment jsdom
/**
 * Scripted two-finger pinch check for the photo viewer (#6699).
 *
 * The launch:photo-viewer day-0 gate needs proof that the viewer pinch-zooms
 * under touch. An automated Tree run has no phone, so this check stands in for
 * the hand test: it mounts the real `ZoomableImage` (the photo surface of both
 * the inline item photo and the fullscreen `MomentLightbox`), drives two touch
 * pointers apart and together, and reads the transform the component writes.
 *
 * How Tree runs it (exit 0 = pinch-zoom works; non-zero names what broke):
 *
 *   npx vitest run packages/ui/src/reader/moment/ZoomableImage.pinch.test.tsx
 */
import { createElement } from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { HostProvider } from '../../host/context';
import type { HostAdapter, HostImageProps } from '../../host/types';
import { ZoomableImage } from './ZoomableImage';

const Img = ({ src, alt }: HostImageProps) => createElement('img', { src, alt });

beforeAll(() => {
  // jsdom implements neither pointer capture nor layout.
  if (!HTMLElement.prototype.setPointerCapture) {
    HTMLElement.prototype.setPointerCapture = () => {};
  }
});

afterEach(cleanup);

function mountViewer() {
  const { container } = render(
    createElement(
      HostProvider,
      { adapter: { Image: Img } as unknown as HostAdapter },
      createElement(ZoomableImage, { src: 'https://img.example/photo.jpg', alt: 'A photo' }),
    ),
  );
  const frame = container.firstElementChild as HTMLDivElement;
  const content = frame.firstElementChild as HTMLDivElement;
  frame.getBoundingClientRect = () =>
    ({ left: 0, top: 0, right: 400, bottom: 300, width: 400, height: 300, x: 0, y: 0 }) as DOMRect;
  return { frame, content };
}

/** The scale the viewer last wrote to the photo's transform (1 before any gesture). */
function scaleOf(content: HTMLElement): number {
  const m = /scale\(([\d.]+)\)/.exec(content.style.transform);
  return m ? Number(m[1]) : 1;
}

const touch = (pointerId: number, x: number, y: number) => ({
  pointerId,
  pointerType: 'touch',
  isPrimary: pointerId === 1,
  clientX: x,
  clientY: y,
});

/** Two fingers down at `from` apart, moved in steps to `to` apart, then lifted. */
function pinch(frame: HTMLElement, from: number, to: number, steps = 5) {
  const cx = 200;
  const cy = 150;
  fireEvent.pointerDown(frame, touch(1, cx - from / 2, cy));
  fireEvent.pointerDown(frame, touch(2, cx + from / 2, cy));
  for (let i = 1; i <= steps; i++) {
    const d = from + ((to - from) * i) / steps;
    fireEvent.pointerMove(frame, touch(1, cx - d / 2, cy));
    fireEvent.pointerMove(frame, touch(2, cx + d / 2, cy));
  }
  fireEvent.pointerUp(frame, touch(1, cx - to / 2, cy));
  fireEvent.pointerUp(frame, touch(2, cx + to / 2, cy));
}

describe('ZoomableImage — scripted touch pinch (#6699)', () => {
  it('zooms in when two fingers spread apart', () => {
    const { frame, content } = mountViewer();
    expect(scaleOf(content), 'photo viewer did not start at 1x').toBe(1);
    pinch(frame, 100, 200);
    expect(scaleOf(content), 'pinch-out did not zoom the photo in').toBeGreaterThan(1);
    expect(scaleOf(content), 'pinch-out zoom did not follow the fingers (expected 2x)').toBeCloseTo(2, 5);
    expect(frame.style.touchAction, 'zoomed photo did not claim touch for panning').toBe('none');
  });

  it('clamps a very wide spread to the 4x maximum', () => {
    const { frame, content } = mountViewer();
    pinch(frame, 50, 380, 10);
    expect(scaleOf(content), 'pinch-out zoom was not clamped to 4x').toBe(4);
  });

  it('pinching back in returns the photo to 1x and hands vertical swipes back to the page', () => {
    const { frame, content } = mountViewer();
    pinch(frame, 100, 300);
    expect(scaleOf(content), 'pinch-out did not zoom the photo in').toBeGreaterThan(1);
    pinch(frame, 300, 40);
    expect(scaleOf(content), 'pinch-in did not return the photo to 1x').toBe(1);
    expect(content.style.transform, 'photo did not re-centre at 1x').toMatch(/^translate3d\(0px, 0px, 0(px)?\)/);
    expect(frame.style.touchAction, 'unzoomed photo did not release vertical swipes').toBe('pan-y');
  });
});
