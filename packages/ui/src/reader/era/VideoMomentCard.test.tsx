// @vitest-environment jsdom
import { createElement } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { WatchableVideoNote } from '@swift2/content-enrichment';
import { HostProvider } from '../../host/context';
import type { HostAdapter, HostImageProps } from '../../host/types';
import { VideoMomentCard } from './VideoMomentCard';

afterEach(cleanup);

// #6267 / WCAG 2.5.3: the watch-link's accessible name must contain its
// visible text ("Watch on {platform}").
describe('VideoMomentCard watch link accessible name', () => {
  it('contains the visible text and still names the video, with no aria-label', () => {
    const video = {
      slug: 'v1',
      title: 'Cruel Summer (Official Video)',
      kind: 'music-video',
      platform: 'Vevo',
      watchUrl: 'https://example.com/watch',
    } as unknown as WatchableVideoNote;
    render(
      createElement('ul', null,
        createElement(VideoMomentCard, {
          video,
          eraId: 'lover' as never,
          sortDate: '2019-08-23',
          displayDate: '2019-08-23',
        }),
      ),
    );
    const link = screen.getByRole('link', { name: /^Watch on Vevo/ });
    expect(link.hasAttribute('aria-label')).toBe(false);
    expect(link.textContent).toContain('Watch on Vevo');
    expect(link.textContent).toContain('Cruel Summer (Official Video)');
  });
});

const Img = ({ src, alt, onError }: HostImageProps) => createElement('img', { src, alt, onError });

function mountLinkOut(posterVideoId?: string) {
  const video = {
    slug: 'miss-americana',
    title: 'Miss Americana',
    kind: 'documentary',
    youtubeId: null,
    platform: 'Netflix',
    watchUrl: 'https://www.netflix.com/title/81028336',
    posterVideoId,
  } as unknown as WatchableVideoNote;
  return render(
    createElement(
      HostProvider,
      { adapter: { Image: Img } as unknown as HostAdapter },
      createElement('ul', null,
        createElement(VideoMomentCard, { video, eraId: 'lover' as never, sortDate: '2020-01-31', displayDate: '2020-01-31' }),
      ),
    ),
  );
}

describe('VideoMomentCard link-out poster still (#7378)', () => {
  it('shows the trailer thumbnail above the text link, both pointing at the watch page, with no play button', () => {
    const { container } = mountLinkOut('q07_k5VKuaQ');
    const img = container.querySelector('img');
    expect(img?.getAttribute('src')).toBe('https://i.ytimg.com/vi/q07_k5VKuaQ/hqdefault.jpg');
    expect(img?.getAttribute('alt')).toBe('');
    const anchors = [...container.querySelectorAll('a')];
    expect(anchors).toHaveLength(2);
    for (const a of anchors) {
      expect(a.getAttribute('href')).toBe('https://www.netflix.com/title/81028336');
      expect(a.getAttribute('target')).toBe('_blank');
      expect(a.getAttribute('rel')).toBe('noopener noreferrer');
    }
    expect(anchors[0]?.contains(img)).toBe(true);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getAllByRole('link')).toHaveLength(1);
  });

  it('falls back to the text-only link when the thumbnail fails to load', () => {
    const { container } = mountLinkOut('q07_k5VKuaQ');
    fireEvent.error(container.querySelector('img')!);
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.aspect-video')).toBeNull();
    expect(container.querySelectorAll('a')).toHaveLength(1);
  });

  it('renders no still for a link-out record without a poster id', () => {
    const { container } = mountLinkOut();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelectorAll('a')).toHaveLength(1);
  });
});
