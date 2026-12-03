import { describe, expect, it } from 'vitest';
import { feedCardStill, needsPosterStill, youtubePosterUrl } from './card-still';
import { buildEraStreamViewModel } from './era-stream';
import { ERAS } from './eras';
import type { ContentItem } from './types';

const moment = (id: string, date: string, over: Partial<ContentItem> = {}): ContentItem =>
  ({
    id,
    eraId: 'tloas',
    date,
    dateLabel: date,
    title: id,
    summary: '',
    tags: [],
    body: [],
    images: [{ url: '/eras/tloas.png', kind: 'primary' }],
    ...over,
  }) as unknown as ContentItem;

const video = { youtubeId: 'abcdefghijk', title: 'T' };
const era = ERAS.find((e) => e.id === 'tloas')!;

describe('card still fallback', () => {
  it('uses the one poster url', () => {
    expect(youtubePosterUrl('abcdefghijk')).toBe('https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg');
  });

  it('prefers the card’s own photo, then the poster, never for the playing card', () => {
    const photo = { url: 'https://upload.wikimedia.org/a.png', kind: 'primary' as const };
    expect(feedCardStill(moment('a', '2026-01-02', { video, images: [photo] }), false, false)).toEqual(photo);
    expect(feedCardStill(moment('a', '2026-01-02', { video }), false, false)?.url).toBe(youtubePosterUrl('abcdefghijk'));
    expect(needsPosterStill(moment('a', '2026-01-02', { video }), true)).toBe(false);
  });
});

describe('view-model tiers for a deferring card with only a video', () => {
  it('floors it at media (the poster still needs an image tier), while the owner plays', () => {
    const owner = moment('owner', '2026-03-02', { video });
    const deferrer = moment('deferrer', '2026-02-02', { video });
    const vm = buildEraStreamViewModel({
      era,
      items: [owner, deferrer],
      videoFeed: [],
      filters: new Set(),
      imageHiddenFor: () => false,
    });
    expect([...vm.videoOwnerIds]).toEqual(['owner']);
    expect(vm.tiers.get('deferrer')).toBe('media');
    expect(vm.tiers.get('owner')).toBe('media');
  });
});
