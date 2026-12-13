import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  confidenceLabel,
  confidenceQualifier,
  getEra,
  momentShareCopy,
  threadPointsIn,
  type ContentItem,
  type SearchResult,
} from '@swift2/experience';
import { ClusterCard } from '@swift2/ui/reader/era/ClusterCard';
import { MomentMeta } from '@swift2/ui/reader/era/MomentCardButton';
import { RelatedMomentsRail } from '@swift2/ui/reader/moment/RelatedMomentsRail';
import { ResultRow } from '@swift2/ui/reader/search/SearchResultRow';
import { ScrubberPreview } from '@swift2/ui/reader/shell/ScrubberPreview';
import { FromTheEras } from '@swift2/ui/reader/threads/FromTheEras';
import { ProposalThread } from '@swift2/ui/reader/threads/proposal/ProposalThread';

import { text, unlabelled } from '@/lib/label-walk';
import { docToRetrievedItem, formatItem, momentStatusNote } from '@/lib/longlive/clown-fallback';
import { buildClownDocs } from '@/lib/longlive/clown-index';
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

  // "Where threads cross": the label is all the dot (its tooltip and its name for a screen reader),
  // the crossing list and the era feed's thread card print. It is text, so the word goes first in it.
  it('carries the qualifier in a point of the Proposal thread, and none for a fact', () => {
    const onThread = (item: ContentItem): ContentItem => ({ ...item, threadIds: ['the-proposal'] });
    const made: ContentItem[] = (['plausible', 'disproven'] as const).map((confidence) => ({
      ...SUB_CONFIRMED[0]!,
      id: `made-${confidence}`,
      confidence,
      title: `A ${confidence} claim on test`,
    }));
    const all = [...SUB_CONFIRMED, ...made, CONFIRMED].map(onThread);
    const corpus = { content: () => all } as unknown as Parameters<typeof threadPointsIn>[0];
    const labels = threadPointsIn(corpus, 'the-proposal').map((point) => point.label);
    expect(labels).toHaveLength(all.length);
    for (const item of [...SUB_CONFIRMED, ...made]) {
      expect(labels, item.id).toContain(`${confidenceQualifier(item.confidence)}: ${item.title}`);
      expect(labels, item.id).not.toContain(item.title);
    }
    expect(labels).toContain(CONFIRMED.title);
  });

  // The era feed. A compact card has room for the warning mark only: the word is still in the
  // card, for a screen reader. A release-day cluster names its first stories in one line of text.
  it('carries the word on a compact card and in a cluster’s summary line', () => {
    for (const confidence of ['plausible', 'disproven'] as const) {
      const qualifier = confidenceQualifier(confidence)!;
      const claim: ContentItem = { ...SUB_CONFIRMED[0]!, confidence, title: 'A claim on test' };
      const compact = render(<MomentMeta item={claim} seen={false} size="compact" />);
      expect(compact).toContain(`<span class="sr-only">${qualifier}</span>`);
      expect(render(<MomentMeta item={claim} seen={false} />)).toContain(`${qualifier}</span>`);

      const cluster = render(
        <ul>
          <ClusterCard
            items={[CONFIRMED, claim]}
            sortDate={claim.date}
            eraId={claim.eraId}
            tiers={new Map()}
            videoOwnerIds={new Set()}
            imageHiddenIds={new Set()}
            onOpenItem={noop}
          />
        </ul>,
      );
      expect(cluster).toContain(`${text(CONFIRMED.title)}, ${qualifier}: A claim on test`);
    }
    const fact = render(<MomentMeta item={CONFIRMED} seen={false} size="compact" />);
    expect(fact).not.toContain('Unconfirmed');
    expect(fact).not.toContain('Debunked');
  });

  // Clownbot answers from the same vault. Its answer leads each item with the item's status
  // ("Confirmed: …"), and the model is shown the same status, so the status must be the story's own.
  it('is never handed to Clownbot as confirmed', () => {
    const docs = buildClownDocs();
    for (const item of SUB_CONFIRMED) {
      // The topic filter drops some moments altogether; one that is absent cannot be misstated.
      const doc = docs.find((candidate) => candidate.id === `moment:${item.id}`);
      if (!doc) continue;
      expect(doc.status, item.id).not.toBe('confirmed');
      expect(formatItem(docToRetrievedItem(doc)), item.id).not.toMatch(/^Confirmed:/);
      // The line of the prompt that names it to the model says so too.
      expect(momentStatusNote(doc.id, doc.status), item.id).toMatch(/not confirmed|debunked/);
    }
    const fact = docs.find((candidate) => candidate.id === `moment:${CONFIRMED.id}`);
    if (fact) {
      expect(fact.status).toBe('confirmed');
      expect(momentStatusNote(fact.id, fact.status)).toBe('');
    }
    expect(momentStatusNote('moment:x', 'rumor')).toBe(', rumor only, not confirmed');
    expect(momentStatusNote('moment:x', 'reported')).toBe(', reported, not confirmed');
    expect(momentStatusNote('moment:x', 'debunked')).toBe(', debunked');
    // A rumor note's headline is its moment's, so its line says so too; lore hedges in its own prose.
    expect(momentStatusNote('rumor:x:0', 'rumor')).toBe(', rumor only, not confirmed');
    expect(momentStatusNote('rumor:x:0', 'confirmed')).toBe('');
    expect(momentStatusNote('lore:x', 'rumor')).toBe('');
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

  // The body leaves the site with no banner beside it, so it carries the story's own full label.
  it('carries the story’s own label in the share sheet’s body', () => {
    for (const item of SUB_CONFIRMED) {
      const { text: body } = momentShareCopy(item, getEra(item.eraId));
      expect(body, item.id).toContain(`[${confidenceLabel(item.confidence)!.toLowerCase()}]`);
    }
    const era = getEra(CONFIRMED.eraId);
    const body = (confidence: ContentItem['confidence']) =>
      momentShareCopy({ ...CONFIRMED, confidence }, era).text;
    expect(body('reputable_reporting')).toContain(' [reported — not confirmed] — ');
    expect(body('plausible')).toContain(' [rumor — unconfirmed] — ');
    expect(body('disproven')).toContain(' [debunked] — ');
    expect(body('disproven')).not.toContain('reported');
    expect(body(undefined)).not.toContain('[');
    expect(body('official')).not.toContain('[');
  });
});
