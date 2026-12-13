import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';

import { mapKnowledgeDoc, type KnowledgeDataSource } from '@swift2/core';
import { CONFIRMED_TIER, type Confidence, type ContentItem } from '@swift2/experience';
import type { ClownRetrievedItem, KnowledgeDoc } from '@swift2/shared';
import { ClownItemCard } from '@swift2/ui/reader/clown/ClownItemCard';

import { buildMomentDoc } from '../../../../scripts/lib/knowledge-rows.mjs';
import { buildAll } from '../../../../scripts/sync-clown-knowledge.mjs';
import { formatToolResultForPrompt } from './clown-agent-prompt';
import { toolSearch } from './clown-agent-tools';
import { screenTopic } from './clown-blocklist';
import { composeFallback, docToRetrievedItem } from './clown-fallback';
import { buildClownDocs } from './clown-index';
import { CONTENT } from './content';
import { STORY_GONE } from './story-ledger.generated';

/**
 * What Clownbot says about EVERY vault story: from a stored `knowledge_doc` row and from the
 * compile-time index, in the model's prompt and in the answer and card a reader gets without it.
 * The expected word comes from the story's own `confidence`, never from the code under test.
 *
 * Stored rows are walked twice: as the repo's row builder makes them now, and as it made the rows
 * that are in the database until somebody runs the sync (any open rumor note meant 'reported',
 * and the story's own confidence was ignored).
 */

const MADE_UP: ContentItem[] = (['plausible', 'disproven', 'official'] as const).map((confidence) => ({
  id: `vault-lover-made-up-${confidence}`,
  slug: `made-up-${confidence}`,
  eraId: 'lover',
  date: '2026-01-01',
  dateLabel: 'January 2026',
  title: `A made-up ${confidence} story`,
  summary: 'Made up for this test.',
  body: ['Body.'],
  tags: [],
  confidence,
  images: [],
  rumors: (['unconfirmed', 'debunked', 'confirmed'] as const).map((status) => ({
    claim: `A claim that is ${status}.`,
    reportedBy: 'Outlet',
    reportedOn: '2026-01-02',
    status,
    url: 'https://example.com/rumor',
  })),
}));

CONTENT.push(...MADE_UP);

type Row = Parameters<typeof mapKnowledgeDoc>[0];
type Word = 'confirmed' | 'unconfirmed' | 'debunked';

const wordFor = (confidence: Confidence | undefined): Word => {
  if (!confidence || CONFIRMED_TIER.has(confidence)) return 'confirmed';
  return confidence === 'disproven' ? 'debunked' : 'unconfirmed';
};

const PROMPT: Record<Word, RegExp> = {
  confirmed: /^\[[^\]]+\] \([^,)]+\) /,
  unconfirmed: /^\[[^\]]+\] \([^,)]+, (reported|rumor only), not confirmed\) /,
  debunked: /^\[[^\]]+\] \([^,)]+, debunked\) /,
};
const ANSWER: Record<Word, RegExp> = {
  confirmed: /^Confirmed: /,
  unconfirmed: /^(Reported|Rumor only), not confirmed: /,
  debunked: /^Debunked: /,
};
const CARD: Record<Word, RegExp> = {
  confirmed: />Confirmed<\/span>/,
  unconfirmed: />(Reported|Rumor)<\/span>/,
  debunked: />Debunked<\/span>/,
};

const promptLine = (item: ClownRetrievedItem) =>
  formatToolResultForPrompt({ items: [item], summary: 'summary' }).split('\n')[1]!;
const answerLine = (item: ClownRetrievedItem) => composeFallback([item], 'degraded').text.split('\n')[2]!;
const card = (item: ClownRetrievedItem) =>
  renderToStaticMarkup(<ClownItemCard variant="source" item={item} />);

/** The ids whose prompt line, answer line or card does not carry `word`. */
function misstated(items: readonly ClownRetrievedItem[], word: (id: string) => Word): string[] {
  return items.flatMap((item) => {
    const expected = word(item.id);
    const wrong = [
      PROMPT[expected].test(promptLine(item)) ? null : promptLine(item).slice(0, 160),
      ANSWER[expected].test(answerLine(item)) ? null : answerLine(item).slice(0, 80),
      CARD[expected].test(card(item)) ? null : 'card',
    ].filter(Boolean);
    return wrong.length > 0 ? [`${expected} expected: ${wrong.join(' | ')}`] : [];
  });
}

const storyWord = (id: string): Word =>
  wordFor(CONTENT.find((story) => `moment:${story.id}` === id)!.confidence);

async function fromDatabase(rows: readonly Row[]): Promise<ClownRetrievedItem[]> {
  const client = {
    search: async (): Promise<KnowledgeDoc[]> => rows.map(mapKnowledgeDoc),
  } as unknown as KnowledgeDataSource;
  return (await toolSearch(client, 'anything')).items;
}

const asStoredBefore = (row: Row): Row => ({ ...row, status: row.open ? 'reported' : 'confirmed' });

let rows: Row[] = [];
beforeAll(async () => {
  const { knowledgeDocs } = await buildAll();
  rows = [
    ...knowledgeDocs.filter((doc: { kind: string }) => doc.kind === 'moment'),
    ...MADE_UP.map((story) => buildMomentDoc(story, story.eraId, [])),
  ] as unknown as Row[];
});

describe('what Clownbot says about every vault story', () => {
  it('has a row for every story, with every word among them', () => {
    expect(rows.map((row) => row.id).sort()).toEqual(CONTENT.map((story) => `moment:${story.id}`).sort());
    expect(new Set(CONTENT.map((story) => wordFor(story.confidence))).size).toBe(3);
    expect(rows.some((row) => row.open && storyWord(row.id) === 'confirmed')).toBe(true);
  });

  it('from the rows the sync writes now', async () => {
    expect(misstated(await fromDatabase(rows), storyWord)).toEqual([]);
    expect(rows.filter((row) => (row.status === 'confirmed') !== (storyWord(row.id) === 'confirmed'))).toEqual([]);
  });

  it('from the rows stored before this change', async () => {
    expect(misstated(await fromDatabase(rows.map(asStoredBefore)), storyWord)).toEqual([]);
  });

  it('from the compile-time index, when there is no database', () => {
    const docs = buildClownDocs().filter((doc) => doc.kind === 'moment');
    expect(misstated(docs.map(docToRetrievedItem), storyWord)).toEqual([]);
    const listed = new Set(docs.map((doc) => doc.id));
    const left = CONTENT.filter((story) => !listed.has(`moment:${story.id}`));
    expect(left.filter((s) => !screenTopic(`${s.title} ${s.summary} ${s.body[0] ?? ''}`))).toEqual([]);
  });

  it('says the wedding is confirmed, whatever rumors it carries', async () => {
    const wedding = rows.find((row) => row.title === 'Taylor and Travis marry at Madison Square Garden')!;
    expect(wedding.open).toBe(true);
    for (const row of [wedding, asStoredBefore(wedding)]) {
      const [item] = await fromDatabase([row]);
      expect(promptLine(item!)).toContain('(2026-07-03) Taylor and Travis marry at Madison Square Garden');
      expect(answerLine(item!)).toMatch(/^Confirmed: Taylor and Travis marry/);
    }
  });
});

describe('a stored row whose id is not a story’s own', () => {
  const row = () => asStoredBefore(rows[0]!);

  it('takes the story’s word when the id is one the story used to have', async () => {
    const renamed = CONTENT.filter((story) => story.aliases?.length);
    expect(renamed.length).toBeGreaterThan(0);
    const word = new Map(renamed.map((s) => [`moment:${s.aliases![0]}`, wordFor(s.confidence)]));
    for (const status of ['confirmed', 'reported']) {
      const items = await fromDatabase([...word.keys()].map((id) => ({ ...row(), id, status })));
      expect(misstated(items, (id) => word.get(id)!)).toEqual([]);
    }
  });

  it('is never confirmed when the vault has no such story', async () => {
    const id = 'moment:vault-tloas-a-tented-lawn-in-rhode-island-two-weeks-before-the-wedding';
    expect(CONTENT.some((story) => `moment:${story.id}` === id)).toBe(false);
    for (const status of ['confirmed', 'reported', 'rumor']) {
      expect(misstated(await fromDatabase([{ ...row(), id, status }]), () => 'unconfirmed')).toEqual([]);
    }
    expect(misstated(await fromDatabase([{ ...row(), id, status: 'debunked' }]), () => 'debunked')).toEqual([]);
  });

  it('keeps its own status when it is not a moment', async () => {
    const [track] = await fromDatabase([{ ...row(), id: 'track:lover:x', kind: 'track', status: 'confirmed' }]);
    expect(track!.status).toBe('confirmed');
  });
});

describe('a rumor note', () => {
  it('names the rumor, not the story, as what is debunked or unconfirmed', () => {
    const notes = buildClownDocs().filter((doc) => doc.kind === 'rumor');
    expect(new Set(notes.map((doc) => doc.status))).toEqual(new Set(['rumor', 'reported', 'debunked', 'confirmed']));
    for (const note of notes) {
      const item = docToRetrievedItem(note);
      const about = `A rumor about “${note.title}”`;
      expect(item.headline).toBe(about);
      expect(promptLine(item)).toContain(`) ${about} — `);
      expect(answerLine(item)).toContain(`: ${about}. `);
      expect(card(item)).toContain('>A rumor about “');
    }
  });
});

describe('a story taken down for good', () => {
  const row = (id: string): KnowledgeDoc =>
    mapKnowledgeDoc(buildMomentDoc({ ...MADE_UP[2]!, id, rumors: [] }, 'lover', []) as unknown as Row);

  it('is never told from a row the sync left behind, under any of its names', async () => {
    const names = Object.keys(STORY_GONE);
    expect(names.length).toBeGreaterThan(0);
    const client = { search: async () => [...names.map(row), row(MADE_UP[2]!.id)] } as unknown as KnowledgeDataSource;
    const { items } = await toolSearch(client, 'anything');
    expect(items.map((item) => item.id)).toEqual([`moment:${MADE_UP[2]!.id}`]);
  });
});
