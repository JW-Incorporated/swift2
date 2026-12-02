// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from '@testing-library/react';
import { HostProvider } from '@swift2/ui';
import { useBackDismiss, waitForBackStackIdle } from '@swift2/ui/reader/lib/useBackDismiss';
import { useEraCurrentFeed } from '@swift2/ui/reader/lib/use-era-current-feed';
import { CURRENT_ERA_ID, getEra } from '@swift2/experience';
import type { CurrentItem } from '@swift2/shared';

import { createWebAdapter } from '../host-adapter';
import { CONTENT } from './content';
import { renderWithReader } from './render-with-reader';
import { AppProvider, useAppState } from './store';

const router = { push() {}, replace() {} };
const LIVE_ID = '3e793257-a7f7-4818-b3e1-a4afa8daae32';
const OTHER_ID = '11111111-2222-4333-8444-555555555555';
const era = getEra(CURRENT_ERA_ID);

function liveItem(id: string): CurrentItem {
  return {
    id,
    eraId: CURRENT_ERA_ID,
    observedOn: '2026-12-01',
    headline: `Headline ${id}`,
    summary: 'A summary',
    detail: 'A detail',
    status: 'rumor',
    sources: [],
  } as unknown as CurrentItem;
}

function Probe({ items }: { items: CurrentItem[] }) {
  const { openCurrentItem, setOpenCurrentItem } = useEraCurrentFeed(CURRENT_ERA_ID, era.start, era.end, items);
  useBackDismiss(openCurrentItem !== null, () => setOpenCurrentItem(null));
  const { openItemId } = useAppState();
  return (
    <>
      <span data-testid="live">{openCurrentItem?.id ?? ''}</span>
      <span data-testid="vault">{openItemId ?? ''}</span>
    </>
  );
}

function mount(items: CurrentItem[]) {
  const tree = (list: CurrentItem[]) => (
    <HostProvider adapter={createWebAdapter(router)}>
      <AppProvider>
        <Probe items={list} />
      </AppProvider>
    </HostProvider>
  );
  const r = renderWithReader(tree(items));
  const read = (id: 'live' | 'vault') => r.container.querySelector(`[data-testid="${id}"]`)!.textContent;
  return { read, feedArrives: (list: CurrentItem[]) => r.rerender(tree(list)) };
}

async function settle() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(10);
  });
}

describe('?item=<live uuid> deep link', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    window.history.replaceState(null, '', '/');
  });

  it('opens the live item once the feed arrives, then strips the key', async () => {
    window.history.replaceState({ marker: 1 }, '', `/?utm_source=a&item=${LIVE_ID}#h`);
    const m = mount([]);
    await settle();
    expect(m.read('live')).toBe('');
    expect(window.location.search).toBe(`?utm_source=a&item=${LIVE_ID}`);
    m.feedArrives([liveItem(OTHER_ID), liveItem(LIVE_ID)]);
    await settle();
    expect(m.read('live')).toBe(LIVE_ID);
    expect(window.location.search).toBe('?utm_source=a');
    expect(window.location.hash).toBe('#h');
  });

  it('an unknown uuid opens nothing, throws nothing and leaves the URL as is', async () => {
    window.history.replaceState(null, '', `/?item=${OTHER_ID}`);
    const m = mount([]);
    m.feedArrives([liveItem(LIVE_ID)]);
    await settle();
    expect(m.read('live')).toBe('');
    expect(m.read('vault')).toBe('');
    expect(window.location.search).toBe(`?item=${OTHER_ID}`);
  });

  it('a feed that never arrives opens nothing', async () => {
    window.history.replaceState(null, '', `/?item=${LIVE_ID}`);
    const m = mount([]);
    await settle();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000);
    });
    expect(m.read('live')).toBe('');
  });

  it('a vault id still opens the vault item and the live feed does not claim it', async () => {
    const id = CONTENT[0]!.id;
    window.history.replaceState(null, '', `/?item=${encodeURIComponent(id)}`);
    const m = mount([]);
    await settle();
    m.feedArrives([liveItem(LIVE_ID)]);
    await settle();
    expect(m.read('vault')).toBe(id);
    expect(m.read('live')).toBe('');
    expect(window.location.search).toBe('');
  });

  it('no ?item=: nothing opens and the URL is untouched', async () => {
    window.history.replaceState(null, '', '/?utm_source=a');
    const m = mount([]);
    m.feedArrives([liveItem(LIVE_ID)]);
    await settle();
    expect(m.read('live')).toBe('');
    expect(window.location.search).toBe('?utm_source=a');
  });

  it('Back closes the sheet and lands on the clean URL', async () => {
    window.history.replaceState(null, '', `/?item=${LIVE_ID}`);
    const m = mount([liveItem(LIVE_ID)]);
    await settle();
    expect(m.read('live')).toBe(LIVE_ID);
    expect(window.location.search).toBe('');
    const popped = new Promise<void>((r) => window.addEventListener('popstate', () => r(), { once: true }));
    window.history.back();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
      await popped;
    });
    expect(m.read('live')).toBe('');
    await waitForBackStackIdle();
    expect(window.location.search).toBe('');
  });
});
