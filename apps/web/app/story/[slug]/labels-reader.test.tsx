import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  confidenceQualifier,
  getEra,
  momentShareCopy,
  type ContentItem,
  type SearchResult,
} from '@swift2/experience';
import { RelatedMomentsRail } from '@swift2/ui/reader/moment/RelatedMomentsRail';
import { ResultRow } from '@swift2/ui/reader/search/SearchResultRow';
import { ScrubberPreview } from '@swift2/ui/reader/shell/ScrubberPreview';
import { FromTheEras } from '@swift2/ui/reader/threads/FromTheEras';
import { ProposalThread } from '@swift2/ui/reader/threads/proposal/ProposalThread';

import { text, unlabelled } from '@/lib/label-walk';
import { CONTENT } from '@/lib/longlive/content';
import { WebReaderSnapshotProvider } from '@/lib/longlive/reader-snapshot-provider';
import { AppProvider } from '@/lib/longlive/store';
import { TestHostProvider } from '@/lib/test-host';

// The reader's half of labels.test.tsx: the places inside the time machine that print a moment's
// headline away from the moment itself. Each is walked with every sub-confirmed story in the
// vault, then with a made-up unconfirmed claim and a made-up debunked one, so no place depends on
// today's content. A new place that prints a headline belongs in SLOTS.

// The Proposal thread reads its beats from the reader's snapshot; `beats.current` swaps them.
const beats = vi.hoisted(() => ({ current: null as unknown[] | null }));
vi.mock('@swift2/ui', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@swift2/ui')>();
  return {
    ...actual,
    useReader: () => {
      const q = actual.useReader();
      return beats.current ? { ...q, contentForThread: () => beats.current } : q;
    },
  };
});

const SUB_CONFIRMED = CONTENT.filter((item) => confidenceQualifier(item.confidence));
const CONFIRMED = CONTENT.find((item) => !confidenceQualifier(item.confidence))!;

const render = (node: React.ReactNode) =>
  renderToStaticMarkup(
    <TestHostProvider>
      <WebReaderSnapshotProvider>
        <AppProvider>{node}</AppProvider>
      </WebReaderSnapshotProvider>
    </TestHostProvider>,
  );

const noop = () => undefined;
const resultOf = (item: ContentItem) =>
  ({
    score: 1,
    doc: {
      key: `moment:${item.id}`,
      type: 'moment',
      title: item.title,
      snippet: item.summary,
      eraId: item.eraId,
      target: { kind: 'moment', itemId: item.id },
    },
  }) as unknown as SearchResult;

/** A place a headline is printed: its name, how to print `item` there, and the element that is one row or card. */
const SLOTS: [name: string, print: (item: ContentItem) => string, tags: string[]][] = [
  [
    'the related rail (Keep reading)',
    (item) => render(<RelatedMomentsRail related={[{ item, eraId: item.eraId }]} onOpen={noop} />),
    ['li'],
  ],
  ['From the Eras, in a thread', (item) => render(<FromTheEras items={[item]} />), ['button']],
  [
    'the timeline rail’s hover card',
    (item) =>
      render(
        <aside>
          <ScrubberPreview item={item} />
        </aside>,
      ),
    ['aside'],
  ],
  [
    'a beat of the Proposal thread',
    (item) => {
      beats.current = [item];
      try {
        return render(<ProposalThread />);
      } finally {
        beats.current = null;
      }
    },
    ['button'],
  ],
];

describe('a sub-confirmed story is labelled wherever the reader prints its headline', () => {
  it('has such stories in the vault to check', () => {
    expect(SUB_CONFIRMED.length).toBeGreaterThan(0);
  });

  it.each(SLOTS)('carries the qualifier in %s, for every such story', (_name, print, tags) => {
    for (const item of SUB_CONFIRMED) {
      const html = print(item);
      expect(html, item.id).toContain(text(item.title));
      expect(
        unlabelled(html, item.title, confidenceQualifier(item.confidence)!, tags),
        item.id,
      ).toEqual([]);
    }
  });

  it.each(SLOTS)('carries the right word in %s, and none for a fact', (_name, print, tags) => {
    for (const confidence of ['plausible', 'disproven'] as const) {
      const claim: ContentItem = { ...SUB_CONFIRMED[0]!, confidence, title: 'A claim on test' };
      const html = print(claim);
      expect(html).toContain('A claim on test');
      expect(unlabelled(html, claim.title, confidenceQualifier(confidence)!, tags)).toEqual([]);
      expect(html.split('data-qualifier=').length - 1).toBe(1);
    }
    const fact = print(CONFIRMED);
    expect(fact).toContain(text(CONFIRMED.title));
    expect(fact).not.toContain('data-qualifier=');
    // The walk itself: a fact has no qualifier beside it, so it must be reported as unlabelled.
    expect(unlabelled(fact, CONFIRMED.title, 'Unconfirmed', tags).length).toBeGreaterThan(0);
  });

  // A search row looks its moment up in the reader's snapshot, so it is walked with real stories.
  it('carries the qualifier in a search result, before the headline, for every such story', () => {
    for (const item of SUB_CONFIRMED) {
      const qualifier = confidenceQualifier(item.confidence)!;
      const html = render(
        <ResultRow
          result={resultOf(item)}
          isActive={false}
          index={0}
          onHover={noop}
          onSelect={noop}
        />,
      );
      expect(unlabelled(html, item.title, qualifier, ['button']), item.id).toEqual([]);
      // First, so the row's two-line clamp cannot cut it off.
      expect(html.indexOf(`data-qualifier="${qualifier}"`), item.id).toBeLessThan(
        html.indexOf(text(item.title)),
      );
    }
    const fact = render(
      <ResultRow
        result={resultOf(CONFIRMED)}
        isActive={false}
        index={0}
        onHover={noop}
        onSelect={noop}
      />,
    );
    expect(fact).toContain(text(CONFIRMED.title));
    expect(fact).not.toContain('data-qualifier=');
  });

  it('says so first in the share sheet’s title, and leaves a fact unmarked', () => {
    for (const item of SUB_CONFIRMED) {
      const { title } = momentShareCopy(item, getEra(item.eraId));
      expect(title, item.id).toMatch(new RegExp(`^${confidenceQualifier(item.confidence)}: `));
      expect(title).toContain(item.title);
    }
    expect(
      momentShareCopy(CONFIRMED, getEra(CONFIRMED.eraId)).title.startsWith(CONFIRMED.title),
    ).toBe(true);
  });
});
