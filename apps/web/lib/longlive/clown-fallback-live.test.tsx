import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';

import type { KnowledgeDataSource } from '@swift2/core';
import { CLOWN_ITEM_STATUSES, type ClownItemStatus, type ClownRetrievedItem } from '@swift2/shared';
import { ClownItemCard } from '@swift2/ui/reader/clown/ClownItemCard';

import { toolRecent, toolSearch } from './clown-agent-tools';
import { composeFallback } from './clown-fallback';

/**
 * #7687: a live news item's `reported` only means an outlet published it, so the fallback names
 * who reported it instead of "Reported, not confirmed". Rumors keep their hedge; vault stories
 * are untouched (clown-moment-status.test.tsx walks those).
 */

const THR = { name: 'The Hollywood Reporter', url: 'https://example.com/thr' };

const ANSWER: Record<ClownItemStatus, string> = {
  confirmed: 'Confirmed: ',
  debunked: 'Debunked: ',
  reported: 'Reported by The Hollywood Reporter: ',
  rumor: 'Rumor only, not confirmed: ',
};
const CARD: Record<ClownItemStatus, string> = {
  confirmed: '>Confirmed</span>',
  debunked: '>Debunked</span>',
  reported: '>Reported</span>',
  rumor: '>Rumor</span>',
};

const answerLine = (item: ClownRetrievedItem) =>
  composeFallback([item], 'degraded').text.split('\n')[2]!;
const card = (item: ClownRetrievedItem) =>
  renderToStaticMarkup(<ClownItemCard variant="source" item={item} />);

const currentRow = (status: ClownItemStatus) => ({
  id: `live-${status}`,
  headline: `A live ${status} item`,
  detail: 'Detail.',
  status,
  observedOn: '2026-12-13',
  sources: [THR],
});

const knowledgeRow = (status: ClownItemStatus, id = `current:live-${status}`) => ({
  id,
  kind: 'current',
  title: `A live ${status} item`,
  text: 'Detail.',
  status,
  date: '2026-12-13',
  recencyDate: '2026-12-13',
  open: true,
  sources: [THR],
  eraId: null,
});

async function fromRecent(): Promise<ClownRetrievedItem[]> {
  const client = {
    recent: async () => CLOWN_ITEM_STATUSES.map(currentRow),
  } as unknown as KnowledgeDataSource;
  return (await toolRecent(client, 7)).items;
}

async function fromSearch(rows: ReturnType<typeof knowledgeRow>[]): Promise<ClownRetrievedItem[]> {
  const client = { search: async () => rows } as unknown as KnowledgeDataSource;
  return (await toolSearch(client, 'anything')).items;
}

describe('a live item in the fallback answer and its card', () => {
  it.each([
    ['from the recent tool', fromRecent],
    [
      'from a search hit on its knowledge row',
      () => fromSearch(CLOWN_ITEM_STATUSES.map((s) => knowledgeRow(s))),
    ],
  ])('%s, for every status', async (_label, load) => {
    const items = await load();
    expect(items.map((item) => item.status)).toEqual([...CLOWN_ITEM_STATUSES]);
    for (const item of items) {
      expect(item.live).toBe(true);
      expect(answerLine(item)).toBe(
        `${ANSWER[item.status]}A live ${item.status} item. Detail. (The Hollywood Reporter, 2026-12-13)`,
      );
      expect(card(item)).toContain(CARD[item.status]);
    }
  });

  it('never says "not confirmed" about a reported live item', async () => {
    const reported = (await fromRecent()).find((item) => item.status === 'reported')!;
    expect(answerLine(reported)).not.toMatch(/not confirmed/);
  });

  it('says plain "Reported" when a reported live item names no outlet', () => {
    const item: ClownRetrievedItem = {
      id: 'live-reported',
      headline: 'A live reported item',
      detail: 'Detail.',
      status: 'reported',
      date: '2026-12-13',
      sources: [],
      live: true,
    };
    expect(answerLine(item)).toBe('Reported: A live reported item. Detail. (2026-12-13)');
  });

  it('leaves a reported row that is not a live item hedged', async () => {
    const [item] = await fromSearch([knowledgeRow('reported', 'theory:something')]);
    expect(item!.live).toBeUndefined();
    expect(answerLine(item!)).toMatch(/^Reported, not confirmed: /);
  });
});
