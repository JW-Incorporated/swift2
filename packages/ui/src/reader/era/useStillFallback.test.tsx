// @vitest-environment jsdom
import { createElement } from 'react';
import { act, fireEvent, render, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ContentItem, ImageRef } from '@swift2/experience';
import { HostProvider } from '../../host/context';
import type { HostAdapter, HostImageProps } from '../../host/types';
import { MomentCardButton } from './MomentCardButton';
import { useStillFallback } from './useStillFallback';

vi.mock('../store', () => ({ useProgress: () => ({ progress: { moments: new Set() } }) }));

const a: ImageRef = { url: 'https://img.example/a.jpg', kind: 'primary' };
const b: ImageRef = { url: 'https://img.example/b.jpg', kind: 'reference' };

describe('useStillFallback', () => {
  it('shows the first candidate while it loads', () => {
    const { result } = renderHook(() => useStillFallback([a, b]));
    expect(result.current.still).toBe(a);
  });

  it('moves to the next candidate when the first fails, then to none', () => {
    const { result } = renderHook(() => useStillFallback([a, b]));
    act(() => result.current.onError());
    expect(result.current.still).toBe(b);
    act(() => result.current.onError());
    expect(result.current.still).toBeUndefined();
  });

  it('never retries a URL that already failed, even when it is listed again', () => {
    const { result } = renderHook(() => useStillFallback([a, b, { ...a, kind: 'archival' }]));
    act(() => result.current.onError());
    act(() => result.current.onError());
    expect(result.current.still).toBeUndefined();
  });

  it('shows a new item’s good first image after the previous item’s image failed', () => {
    const c: ImageRef = { url: 'https://img.example/c.jpg', kind: 'primary' };
    const { result, rerender } = renderHook(({ stills }) => useStillFallback(stills), {
      initialProps: { stills: [a, b] },
    });
    act(() => result.current.onError());
    rerender({ stills: [c, b] });
    expect(result.current.still).toBe(c);
  });

  it('keeps a failed URL skipped for a new item that shares it (intended: once per mount)', () => {
    const c: ImageRef = { url: 'https://img.example/c.jpg', kind: 'primary' };
    const { result, rerender } = renderHook(({ stills }) => useStillFallback(stills), {
      initialProps: { stills: [a, b] },
    });
    act(() => result.current.onError());
    rerender({ stills: [a, c] });
    expect(result.current.still).toBe(c);
  });
});

const Img = ({ src, alt, onError }: HostImageProps) => createElement('img', { src, alt, onError });

const item = {
  id: 'm1',
  eraId: 'tloas',
  date: '2026-01-02',
  dateLabel: 'Jan 2',
  title: 'A moment',
  summary: 'What happened.',
  tags: [],
  body: [],
  images: [a, b],
  video: { youtubeId: 'abcdefghijk', title: 'T' },
} as unknown as ContentItem;

function mount() {
  return render(
    createElement(
      HostProvider,
      { adapter: { Image: Img } as unknown as HostAdapter },
      createElement(MomentCardButton, { item, tier: 'media', hideImage: false, ownsVideo: false, onOpen: () => {} }),
    ),
  );
}

describe('MomentCardButton still fallback', () => {
  it('renders the first still unchanged when it loads', () => {
    const { container } = mount();
    expect(container.querySelectorAll('img')).toHaveLength(1);
    expect(container.querySelector('img')?.getAttribute('src')).toBe(a.url);
  });

  it('walks photos, then the video poster, then drops to the no-image card', () => {
    const { container, getByText } = mount();
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')?.getAttribute('src')).toBe(b.url);
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg');
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.aspect-\\[16\\/10\\]')).toBeNull();
    expect(getByText('A moment')).toBeTruthy();
  });
});
