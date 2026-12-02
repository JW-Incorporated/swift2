// @vitest-environment jsdom
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { HostProvider } from '../../host/context';
import type { HostAdapter } from '../../host/types';
import { MomentVideo } from './MomentVideo';

const adapter = { Image: () => null } as unknown as HostAdapter;
const video = { youtubeId: 'abc123', title: 'Taylor Swift on The Tonight Show' } as never;

// Each render is unmounted before returning, as in youtube-embed-components.test.tsx.
const captionOf = (caption?: string | null) => {
  const { container, unmount } = render(
    <HostProvider adapter={adapter}>
      {caption === undefined ? (
        <MomentVideo video={video} />
      ) : (
        <MomentVideo video={video} caption={caption} />
      )}
    </HostProvider>,
  );
  const text = container.querySelector('figcaption')?.textContent ?? null;
  unmount();
  return text;
};

describe('MomentVideo caption', () => {
  it('defaults to a label that is true of any official upload, not only music videos', () => {
    expect(captionOf()).toBe('Official video · Taylor Swift on The Tonight Show · YouTube');
    expect(captionOf()).not.toContain('music video');
  });

  it('keeps a caller’s own caption, and renders none for null', () => {
    expect(captionOf('YouTube — GRAMMYS')).toBe('YouTube — GRAMMYS');
    expect(captionOf(null)).toBeNull();
  });
});
