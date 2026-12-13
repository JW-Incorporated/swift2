// @vitest-environment jsdom
import { createElement } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CURRENT_ITEM_STATUSES, type CurrentItem } from '@swift2/shared';
import { CURRENT_ITEM_STATUS_COPY, getEra, type FilterId } from '@swift2/experience';
import { HostProvider } from '../../host/context';
import type { HostAdapter, HostImageProps } from '../../host/types';
import { CurrentItemDetail } from './CurrentItemDetail';
import { ThisWeekNews } from './ThisWeekNews';

vi.mock('../store', () => ({ useAppActions: () => ({ goHome: () => {} }) }));

const RealImage = ({ src, alt, onError }: HostImageProps) => createElement('img', { src, alt, onError });
const adapter = { Image: RealImage } as unknown as HostAdapter;

const mk = (id: string, headline: string, observedOn: string, name = 'People'): CurrentItem =>
  ({
    id,
    eraId: 'tloas',
    observedOn,
    headline,
    summary: 's',
    status: 'reported',
    imageUrl: 'https://www.people.com/photo.jpg',
    sources: [{ name, url: 'https://www.people.com/story', tier: 'established' }],
  }) as unknown as CurrentItem;

const items = [mk('a', 'Newest headline', '2026-11-02'), mk('b', 'Second headline', '2026-10-31', '')];

function mount(props: { items?: CurrentItem[]; filters?: ReadonlySet<FilterId>; onOpen?: (i: CurrentItem) => void }) {
  return render(
    createElement(
      HostProvider,
      { adapter },
      createElement(ThisWeekNews, {
        items: props.items ?? items,
        filters: props.filters ?? new Set<FilterId>(),
        onOpen: props.onOpen ?? (() => {}),
      }),
    ),
  );
}

describe('ThisWeekNews', () => {
  it('collapsed: shows count and the newest headline only', () => {
    mount({});
    const toggle = screen.getByRole('button', { name: /This week's news/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(screen.getByText('2 stories')).toBeTruthy();
    expect(screen.getByText('Newest headline')).toBeTruthy();
    expect(screen.queryByText('Second headline')).toBeNull();
  });

  it('expands on click and lists rows with outlet (label derived from the URL when the name is empty)', () => {
    mount({});
    fireEvent.click(screen.getByRole('button', { name: /This week's news/ }));
    expect(screen.getByText('Second headline')).toBeTruthy();
    expect(screen.getByText(/^People · Nov 2$/)).toBeTruthy();
    expect(screen.getByText(/^People · Oct 31$/)).toBeTruthy();
  });

  it('row click calls the open handler with the item; Collapse closes', () => {
    const onOpen = vi.fn();
    mount({ onOpen });
    fireEvent.click(screen.getByRole('button', { name: /This week's news/ }));
    fireEvent.click(screen.getByRole('button', { name: /Second headline/ }));
    expect(onOpen).toHaveBeenCalledWith(items[1]);
    fireEvent.click(screen.getByRole('button', { name: /Collapse/ }));
    expect(screen.queryByText(/· Oct 31$/)).toBeNull();
  });

  it('is hidden under a non-All filter', () => {
    const { container } = mount({ filters: new Set<FilterId>(['Videos']) });
    expect(container.innerHTML).toBe('');
  });

  const LABELS = {
    rumor: 'Rumor — unconfirmed',
    reported: undefined,
    confirmed: undefined,
    debunked: 'Debunked',
    faded: 'Never confirmed or denied',
  } as const;

  it.each(CURRENT_ITEM_STATUSES)('a %s story wears the right label, collapsed and expanded', (status) => {
    const label = LABELS[status];
    const { container } = mount({ items: [{ ...items[0]!, status }] });
    const chips = () => [...container.querySelectorAll('[data-qualifier]')].map((el) => el.textContent);
    expect(chips()).toEqual(label ? [label] : []);
    fireEvent.click(screen.getByRole('button', { name: /This week's news/ }));
    expect(chips()).toEqual(label ? [label] : []);
    const name = `${label ? `${label} ` : ''}Newest headline`;
    expect(screen.getByRole('button', { name: /Newest headline/ }).textContent).toBe(`${name}People · Nov 2`);
  });

  it.each(CURRENT_ITEM_STATUSES)('a %s row and the story it opens use the same words', (status) => {
    const item = { ...items[0]!, status, detail: 'd', tags: [], entities: [] };
    const { container } = mount({ items: [item] });
    const chip = container.querySelector('[data-qualifier]')?.textContent;
    render(
      createElement(
        HostProvider,
        { adapter },
        createElement(CurrentItemDetail, { item, era: getEra('tloas'), onClose: () => {} }),
      ),
    );
    const opened = screen.getByRole('note').textContent;
    expect(opened).toBe(CURRENT_ITEM_STATUS_COPY[status].label);
    if (chip) expect(chip).toBe(opened);
  });

  it('a label has the full width of its row, above the picture and the text', () => {
    const { container } = mount({ items: [{ ...items[0]!, status: 'rumor' }] });
    fireEvent.click(screen.getByRole('button', { name: /This week's news/ }));
    const row = container.querySelector('li > button')!;
    expect(row.className).toContain('flex-wrap');
    expect(row.children).toHaveLength(3);
    expect(row.children[0]!.className).toContain('w-full');
    expect(row.children[0]!.querySelector('[data-qualifier]')).toBeTruthy();
    expect(row.children[1]!.querySelector('img')).toBeTruthy();
  });

  it('a row without a label has the markup it had before labels, and keeps its picture at any width', () => {
    const { container } = mount({});
    fireEvent.click(screen.getByRole('button', { name: /This week's news/ }));
    for (const row of container.querySelectorAll('li > button')) {
      expect(row.children).toHaveLength(2);
      expect(row.children[0]!.className).toBe('relative block h-14 w-14 shrink-0 overflow-hidden rounded-lg');
      expect(row.children[1]!.children).toHaveLength(2);
    }
  });

  it('is hidden when empty', () => {
    const { container } = mount({ items: [] });
    expect(container.innerHTML).toBe('');
  });
});
