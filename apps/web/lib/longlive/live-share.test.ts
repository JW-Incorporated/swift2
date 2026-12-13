import { describe, expect, it, vi } from 'vitest';

vi.mock('next/cache', () => ({ unstable_cache: <T>(fn: T) => fn }));
const { loadCurrentItems } = vi.hoisted(() => ({ loadCurrentItems: vi.fn() }));
vi.mock('@/lib/current', () => ({ loadCurrentItems }));
vi.mock('@/lib/longlive/content', () => ({
  getContentItemByIdOrSlug: (id: string) =>
    id === 'interrupted-speech' ? { id, eraId: 'fearless', title: 'The interrupted speech', dateLabel: 'September 2009', summary: 'A turning point.' } : undefined,
}));

import { CURRENT_ITEM_STATUSES, type CurrentItemStatus } from '@swift2/shared';
import { loadLiveShareItems, resolveShareTargetWithLive, safeShareImage, type LiveShareItem } from './live-share';

const LIVE_ID = '3e793257-a7f7-4818-b3e1-a4afa8daae32';
const live: LiveShareItem = {
  id: LIVE_ID,
  headline: 'Spotify Wrapped 2026: Taylor ranks second globally',
  summary: 'Taylor lands second on the global list. '.repeat(10),
  status: 'reported',
  imageUrl: 'https://www.billboard.com/wp-content/a.jpg?w=1&#038;h=2',
};
const loader = (items: LiveShareItem[]) => async () => items;

describe('resolveShareTargetWithLive', () => {
  it('resolves a live id to its headline, trimmed summary and decoded image', async () => {
    const t = await resolveShareTargetWithLive({ item: LIVE_ID }, loader([live]));
    expect(t?.title).toBe(live.headline);
    expect(t?.description.length).toBeLessThanOrEqual(161);
    expect(t?.description.startsWith('Taylor lands second')).toBe(true);
    expect(t?.imageUrl).toBe('https://www.billboard.com/wp-content/a.jpg?w=1&h=2');
    expect(t?.path).toBe(`/?item=${LIVE_ID}`);
  });

  const LABELS: Record<CurrentItemStatus, string | undefined> = {
    rumor: 'Rumor — unconfirmed',
    reported: undefined,
    confirmed: undefined,
    debunked: 'Debunked',
    faded: 'Never confirmed or denied',
  };

  it.each(CURRENT_ITEM_STATUSES)('a %s item says so first in the title, the description and the picture text', async (status) => {
    const label = LABELS[status];
    const item = { ...live, status, summary: 'Short summary.' };
    const t = await resolveShareTargetWithLive({ item: LIVE_ID }, loader([item]));
    expect(t?.title).toBe(label ? `${label}: ${live.headline}` : live.headline);
    expect(t?.description).toBe(label ? `${label}. Short summary.` : 'Short summary.');
    expect(t?.imageAlt).toBe(`Long Live card: ${label ? `${label}. ` : ''}${live.headline}`);
  });

  it('keeps the label when a long headline is cut', async () => {
    const item: LiveShareItem = { ...live, status: 'faded', headline: 'word '.repeat(28).trim() };
    const t = await resolveShareTargetWithLive({ item: LIVE_ID }, loader([item]));
    expect(t?.title).toMatch(/^Never confirmed or denied: word .*…$/);
    expect(t!.title.length).toBeLessThanOrEqual(101);
  });

  it('reads the status from the live feed row', async () => {
    loadCurrentItems.mockResolvedValue([{ ...live, status: 'rumor', detail: 'not needed' }]);
    expect(await loadLiveShareItems()).toEqual([{ ...live, status: 'rumor' }]);
  });

  it('falls back to generic for an unknown uuid', async () => {
    expect(await resolveShareTargetWithLive({ item: '11111111-2222-4333-8444-555555555555' }, loader([live]))).toBeNull();
  });

  it('falls back to generic when the loader throws', async () => {
    const boom = async () => {
      throw new Error('db down');
    };
    expect(await resolveShareTargetWithLive({ item: LIVE_ID }, boom)).toBeNull();
    expect(await resolveShareTargetWithLive({ item: LIVE_ID, era: 'fearless' }, boom)).toMatchObject({ param: 'era=fearless' });
  });

  it('never calls the loader for a vault id, a non-uuid item or no item', async () => {
    const spy = vi.fn(loader([live]));
    const vault = await resolveShareTargetWithLive({ item: 'interrupted-speech' }, spy);
    expect(vault?.title).toBe('The interrupted speech');
    expect(vault?.imageUrl).toBeUndefined();
    await resolveShareTargetWithLive({ item: 'some-video-slug' }, spy);
    await resolveShareTargetWithLive({}, spy);
    expect(spy).not.toHaveBeenCalled();
  });

  it('omits the image for an http, malformed or off-allowlist url', async () => {
    for (const imageUrl of ['http://www.billboard.com/a.jpg', 'not a url', 'https://evil.example/a.jpg', undefined]) {
      const t = await resolveShareTargetWithLive({ item: LIVE_ID }, loader([{ ...live, imageUrl }]));
      expect(t?.title).toBe(live.headline);
      expect(t?.imageUrl).toBeUndefined();
    }
  });
});

describe('safeShareImage', () => {
  it('decodes &amp; and &#038;', () => {
    expect(safeShareImage('https://www.billboard.com/a.jpg?x=1&amp;y=2')).toBe('https://www.billboard.com/a.jpg?x=1&y=2');
    expect(safeShareImage('https://www.billboard.com/a.jpg?x=1&#038;y=2')).toBe('https://www.billboard.com/a.jpg?x=1&y=2');
  });
});
