// @vitest-environment jsdom
// Every place in the reader that prints a live item's headline away from its own
// page, walked with every status. "This week's news" has its own file
// (ThisWeekNews.test.tsx); the link preview is in apps/web's live-share.test.ts.
import { cleanup, render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { CURRENT_ITEM_STATUSES, type CurrentItem, type CurrentItemStatus } from '@swift2/shared';
import { currentItemSearchDocs, getEra } from '@swift2/experience';
import { HostProvider } from '../../host/context';
import type { HostAdapter, HostImageProps } from '../../host/types';
import { ResultRow } from '../search/SearchResultRow';
import { CountdownBanner } from './CountdownBanner';
import { CurrentItemCard } from './CurrentItemCard';
import { CurrentItemDetail } from './CurrentItemDetail';

vi.mock('../store', () => ({ useAppActions: () => ({ goHome: () => {} }) }));
vi.mock('../lib/use-live-theories', () => ({ useLiveTheories: () => ({ theories: [], signals: [] }) }));
vi.mock('../../snapshot/context', () => ({ useReader: () => ({ getContentItem: () => undefined }) }));

const LABELS: Record<CurrentItemStatus, string | undefined> = {
  rumor: 'Rumor — unconfirmed',
  reported: undefined,
  confirmed: undefined,
  debunked: 'Debunked',
  faded: 'Never confirmed or denied',
};
const HEADLINE = 'Taylor spotted at the diner';
const NOW = Date.now();

const itemOf = (status: CurrentItemStatus, extra: Partial<CurrentItem> = {}): CurrentItem => ({
  id: 'ci-1',
  eraId: 'tloas',
  observedOn: '2026-10-01',
  category: 'sighting',
  tags: [],
  headline: HEADLINE,
  summary: 'A notable thing happened. '.repeat(8),
  detail: 'One more sentence of real detail about it. '.repeat(12),
  status,
  confidence: 'plausible',
  sourceTier: 'established',
  sources: [{ name: 'People', url: 'https://people.com/x', tier: 'established' }],
  imageUrl: 'https://www.people.com/photo.jpg',
  symbols: [],
  entities: [],
  heat: 1,
  lastCheckedOn: '2026-10-01',
  expiresAt: '2026-12-31T00:00:00.000Z',
  updatedAt: '2026-10-01T12:00:00.000Z',
  redlineOk: true,
  ...extra,
});
const VIDEO: Partial<CurrentItem> = {
  mediaKind: 'video',
  embed: { provider: 'youtube', videoId: 'dQw4w9WgXcQ' },
};

const adapter = {
  Image: ({ src, alt, onError }: HostImageProps) => <img src={src} alt={alt} onError={onError} />,
} as unknown as HostAdapter;
const mount = (node: ReactNode) => render(<HostProvider adapter={adapter}>{node}</HostProvider>).container;

const card = (item: CurrentItem) =>
  mount(
    <CurrentItemCard
      item={item}
      eraId="tloas"
      sortDate={item.observedOn}
      displayDate={item.observedOn}
      onOpen={() => {}}
    />,
  );
const row = (item: CurrentItem, isActive = false) =>
  mount(
    <ResultRow
      result={{ doc: currentItemSearchDocs([item])[0]!, score: 1 }}
      isActive={isActive}
      index={0}
      onHover={() => {}}
      onSelect={() => {}}
    />,
  );
const banner = (item: CurrentItem) =>
  mount(
    <CountdownBanner
      currentItems={[{ ...item, countdownTargetAt: new Date(NOW + 76.5 * 3_600_000).toISOString() }]}
    />,
  );
const detail = (item: CurrentItem) =>
  mount(<CurrentItemDetail item={item} era={getEra('tloas')} onClose={() => {}} />);

const PLACES: [string, (item: CurrentItem) => HTMLElement][] = [
  ['feed card', card],
  ['feed card of a video', (item) => card({ ...item, ...VIDEO })],
  ['search result', row],
  ['highlighted search result', (item) => row(item, true)],
  ['countdown banner', banner],
];
const spoken = (status: CurrentItemStatus) =>
  LABELS[status] ? `${LABELS[status]}: ${HEADLINE}` : HEADLINE;

describe.each(CURRENT_ITEM_STATUSES)('a %s live item', (status) => {
  const label = LABELS[status];

  it.each(PLACES)('wears the right label before its headline: %s', (_name, print) => {
    const container = print(itemOf(status));
    const chips = [...container.querySelectorAll('[data-qualifier]')];
    expect(chips.map((chip) => chip.textContent)).toEqual(label ? [label] : []);
    const headline = within(container)
      .getAllByText(HEADLINE)
      .find((el) => !el.closest('[role="status"]'))!;
    for (const chip of chips) {
      expect(chip.compareDocumentPosition(headline) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(chip.closest('.line-clamp-2')).toBeNull();
      expect(chip.className).toContain('text-[color:var(--era-ink)]');
      expect(chip.className).not.toContain('text-[color:var(--era-accent-text)]');
    }
  });

  it.each([
    ['card', card],
    ['opened item', detail],
  ])('has a line that does not contradict the label: %s', (_name, print) => {
    const item = itemOf(status);
    const line = label ? 'Live · source: People' : 'Live · reported by People';
    expect(within(print(item)).getByText(line)).toBeTruthy();
    cleanup();
    expect(within(print({ ...item, sources: [] })).getByText('Live')).toBeTruthy();
    if (label) expect(print(item).textContent).not.toContain(`reported by ${item.sources[0]!.name}`);
  });

  it('is announced by the banner with its label first', () => {
    banner(itemOf(status));
    expect(screen.getByRole('status').textContent).toBe(`${spoken(status)} · 3d 4h 29m left`);
  });

  it('names its picture, its dialog and an untitled video with the label first', () => {
    card(itemOf(status));
    expect(screen.getByRole('img').getAttribute('alt')).toBe(spoken(status));
    cleanup();
    detail(itemOf(status));
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toBe(spoken(status));
    expect(screen.getByRole('img').getAttribute('alt')).toBe(spoken(status));
    cleanup();
    detail(itemOf(status, VIDEO));
    expect(screen.getByRole('button', { name: `Play video: ${spoken(status)}` })).toBeTruthy();
  });

  it('uses the words the opened item shows', () => {
    detail(itemOf(status));
    const opened = screen.getByRole('note').textContent;
    if (label) expect(opened).toBe(label);
  });
});

describe('a live item without a label', () => {
  it.each(PLACES)('prints nothing extra, whatever its status: %s', (_name, print) => {
    const reported = print(itemOf('reported')).innerHTML;
    cleanup();
    expect(print(itemOf('confirmed')).innerHTML).toBe(reported);
    expect(reported).not.toMatch(/data-qualifier|max-\[20em\]/);
  });
});
