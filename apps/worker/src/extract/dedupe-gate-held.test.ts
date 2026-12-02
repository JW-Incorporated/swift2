import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadDedupeCandidates, settleHeldMatch, type DedupeCandidateRow } from './dedupe-gate';

type Row = Record<string, unknown>;

const SUMMARY =
  'Taylor announced a new single today during a surprise livestream event watched by millions. Fans immediately began speculating about which upcoming album the single belongs to.';
const DETAIL =
  'The announcement came via her official Instagram account, posted shortly after midnight with a cryptic caption that fans quickly decoded using the same numerology and color-language techniques that have accompanied past album rollouts, drawing on nearly a decade of precedent across multiple prior eras, and echoing the exact visual motifs fans had already flagged earlier in the week as likely hints.';

/** In-memory current_item table: filters, update, maybeSingle and plain awaits, enough for the merge helpers. */
function tableDb(rows: Row[]): SupabaseClient {
  const from = () => {
    const filters: ((row: Row) => boolean)[] = [];
    let patch: Row | undefined;
    const matches = () => rows.filter((row) => filters.every((filter) => filter(row)));
    const query: Record<string, unknown> = {
      select: () => query,
      update: (next: Row) => { patch = next; return query; },
      eq: (column: string, value: unknown) => { filters.push((row) => row[column] === value); return query; },
      neq: (column: string, value: unknown) => { filters.push((row) => row[column] !== value); return query; },
      is: (column: string, value: unknown) => { filters.push((row) => (row[column] ?? null) === value); return query; },
      gte: () => query,
      gt: () => query,
      order: () => query,
      limit: () => query,
      maybeSingle: async () => ({ data: matches()[0] ?? null, error: null }),
      then: (resolve: (result: { data: Row[] | null; error: null }) => void) => {
        if (patch) {
          for (const row of matches()) Object.assign(row, patch);
          resolve({ data: null, error: null });
        } else resolve({ data: matches(), error: null });
      },
    };
    return query;
  };
  return { from } as unknown as SupabaseClient;
}

function heldRow(): Row {
  return {
    id: 'held-1', story_id: 'story-old', headline: 'New single announced', summary: SUMMARY, detail: DETAIL,
    sources: [{ name: 'Billboard', url: 'https://billboard.com/x', tier: 'established' }],
    image_url: null, redline_ok: false, quality_hold_reason: 'redline_failed', merged_into: null,
  };
}

function candidate(row: Row): DedupeCandidateRow {
  return {
    id: row.id as string, headline: row.headline as string, summary: row.summary as string, detail: row.detail as string,
    sources: [{ outletName: 'Billboard', url: 'https://billboard.com/x', tier: 'established' }],
    imageUrl: null, heat: 1, redlineOk: false, holdReason: row.quality_hold_reason as string,
  };
}

const NEW_SOURCES = [{ outletName: 'Variety', url: 'https://variety.com/y', tier: 'established' as const }];
const LOG_LINE = /^news-worker: dedupe: [a-z_]+( [a-z_]+=[A-Za-z0-9_:-]+)+$/;

afterEach(() => vi.restoreAllMocks());

describe('loadDedupeCandidates hold state', () => {
  it('marks held and retracted rows and keeps them as candidates', async () => {
    const db = tableDb([
      { id: 'a', era_id: 'tloas', headline: 'h', summary: 's', detail: 'd', sources: [], redline_ok: true, quality_hold_reason: null },
      { id: 'b', era_id: 'tloas', headline: 'h', summary: 's', detail: 'd', sources: [], redline_ok: false, quality_hold_reason: 'sighting_no_event' },
      {
        id: 'c', era_id: 'tloas', headline: 'h', summary: 's', detail: 'd', sources: [], redline_ok: false,
        quality_hold_reason: null, retracted_at: '2026-12-01T00:00:00Z',
      },
    ]);
    const rows = await loadDedupeCandidates(db, 'tloas');
    expect(rows.map((row) => [row.id, row.redlineOk, row.holdReason, row.retracted])).toEqual([
      ['a', true, null, false],
      ['b', false, 'sighting_no_event', false],
      ['c', false, null, true],
    ]);
  });
});

describe('settleHeldMatch', () => {
  it('hides the held row behind a visible new item and carries nothing over', async () => {
    const held = heldRow();
    const fresh: Row = { id: 'ci-new', story_id: 'story-1', redline_ok: true, quality_hold_reason: null, merged_into: null };
    const db = tableDb([held, fresh]);
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    const result = await settleHeldMatch(db, 'story-1', candidate(held), { id: 'ci-new', redlineOk: true }, {
      sources: NEW_SOURCES, imageUrl: null,
    });

    expect(result).toBe('visible');
    expect(held.merged_into).toBe('ci-new');
    expect(held.sources).toHaveLength(1);
    expect(fresh).toMatchObject({ redline_ok: true, merged_into: null });
    const lines = log.mock.calls.map((call) => String(call[0]));
    expect(lines).toEqual([
      'news-worker: dedupe: held_match_bypassed story=story-1 held=held-1 hold=redline_failed result=visible',
      'news-worker: dedupe: held_row_hidden held=held-1 behind=ci-new',
    ]);
    for (const line of lines) expect(line).toMatch(LOG_LINE);
  });

  it('folds a held new item into the held row, which keeps its reason and gains the sources', async () => {
    const held = heldRow();
    const fresh: Row = { id: 'ci-new', story_id: 'story-1', redline_ok: false, quality_hold_reason: 'missing_image', merged_into: null };
    const db = tableDb([held, fresh]);
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    const result = await settleHeldMatch(db, 'story-1', candidate(held), { id: 'ci-new', redlineOk: false }, {
      sources: NEW_SOURCES, imageUrl: 'https://www.people.com/photo.jpg',
    });

    expect(result).toBe('held');
    expect(held).toMatchObject({ redline_ok: false, quality_hold_reason: 'redline_failed', merged_into: null });
    expect((held.sources as { url: string }[]).map((source) => source.url)).toEqual([
      'https://billboard.com/x', 'https://variety.com/y',
    ]);
    expect(fresh.merged_into).toBe('held-1');
    expect(rowsVisible([held, fresh])).toEqual([]);
    expect(log.mock.calls.map((call) => String(call[0]))).toEqual([
      'news-worker: dedupe: held_match_bypassed story=story-1 held=held-1 hold=redline_failed result=held',
    ]);
  });

  it('finds a significance-held new row by story when no id was returned', async () => {
    const held = heldRow();
    const fresh: Row = { id: 'ci-sig', story_id: 'story-1', redline_ok: false, quality_hold_reason: 'sighting_no_event', merged_into: null };
    const db = tableDb([held, fresh]);
    vi.spyOn(console, 'log').mockImplementation(() => undefined);

    const result = await settleHeldMatch(db, 'story-1', candidate(held), null, { sources: NEW_SOURCES, imageUrl: null });

    expect(result).toBe('held');
    expect(fresh.merged_into).toBe('held-1');
    expect(held).toMatchObject({ redline_ok: false, quality_hold_reason: 'redline_failed', merged_into: null });
  });

  it('logs hold=none for a held row without a stored reason', async () => {
    const held: Row = { ...heldRow(), quality_hold_reason: null };
    const db = tableDb([held]);
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);

    await settleHeldMatch(db, 'story-1', { ...candidate(held), holdReason: null }, null, { sources: NEW_SOURCES, imageUrl: null });

    const [line] = log.mock.calls.map((call) => String(call[0]));
    expect(line).toBe('news-worker: dedupe: held_match_bypassed story=story-1 held=held-1 hold=none result=held');
    expect(line).toMatch(LOG_LINE);
    expect(held.merged_into).toBeNull();
  });
});

function rowsVisible(rows: Row[]): string[] {
  return rows.filter((row) => row.redline_ok === true && !row.merged_into).map((row) => row.id as string);
}
