import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { recordExtractOutcome, sameEventHoldCode, sanitizeOutcomeDetail, type ExtractOutcome } from './extract-outcome';
import { emptyResult } from './extract-stage-result';

function fakeDb(response: { error: { message: string; code?: string } | null } | Error) {
  const calls: { table: string; row: Record<string, unknown>; id: unknown }[] = [];
  const db = {
    from: (table: string) => ({
      update: (row: Record<string, unknown>) => ({
        eq: async (_column: string, id: unknown) => {
          calls.push({ table, row, id });
          if (response instanceof Error) throw response;
          return response;
        },
      }),
    }),
  } as unknown as SupabaseClient;
  return { db, calls };
}

const SOURCES = [
  { url: 'https://people.com/a' },
  { url: 'https://www.people.com/b' },
  { url: 'https://billboard.com/c' },
];

describe('recordExtractOutcome', () => {
  afterEach(() => vi.restoreAllMocks());

  const outcomes: ExtractOutcome[] = [
    'item_written', 'merged', 'held', 'skipped', 'below_tier_floor', 'deferred', 'attached_to_video', 'discarded',
  ];

  it.each(outcomes)('writes the full row shape for %s', async (outcome) => {
    const { db, calls } = fakeDb({ error: null });
    const result = emptyResult();
    await recordExtractOutcome(db, result, 'story-1', outcome, 'single_fan_source', { sources: SOURCES, mergedIntoItem: 'item-1' });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ table: 'news_story', id: 'story-1' });
    expect(calls[0]?.row).toEqual({
      extract_outcome: outcome,
      extract_detail: 'single_fan_source',
      merged_into_item: 'item-1',
      extract_sources: 3,
      extract_hosts: 2,
      extract_at: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/),
    });
    expect(result.errors).toEqual([]);
    expect(result.outcomeRecordFailed).toBe(0);
  });

  it('clears the optional columns so a later decision overwrites an earlier one', async () => {
    const { db, calls } = fakeDb({ error: null });
    await recordExtractOutcome(db, emptyResult(), 'story-1', 'deferred');
    expect(calls[0]?.row).toMatchObject({
      extract_detail: null, merged_into_item: null, extract_sources: null, extract_hosts: null,
    });
  });

  it('skips and counts as schema-pending when the columns do not exist yet', async () => {
    const { db } = fakeDb({ error: { message: "Could not find the 'extract_outcome' column of 'news_story' in the schema cache", code: 'PGRST204' } });
    const result = emptyResult();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await recordExtractOutcome(db, result, 'story-1', 'held', 'x');
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toMatch(/does not exist/);
    expect(result.outcomeRecordFailed).toBe(0);
    expect(warn).not.toHaveBeenCalled();
  });

  it('never throws on a database error: one log line, counted, nothing in errors', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    for (const response of [{ error: { message: 'violates check constraint', code: '23514' } }, new Error('network down')]) {
      const { db } = fakeDb(response);
      const result = emptyResult();
      await expect(recordExtractOutcome(db, result, 'story-1', 'merged')).resolves.toBeUndefined();
      expect(result.outcomeRecordFailed).toBe(1);
      expect(result.errors).toEqual([]);
    }
    expect(warn).toHaveBeenCalledTimes(2);
    expect(String(warn.mock.calls[0]?.[0])).toMatch(/^news-worker: extract outcome not recorded story=story-1 outcome=merged: /);
  });
});

describe('sanitizeOutcomeDetail', () => {
  it('keeps codes, strips everything outside [a-z0-9_:] and caps at 80', () => {
    expect(sanitizeOutcomeDetail('not_notable:rule_x')).toBe('not_notable:rule_x');
    expect(sanitizeOutcomeDetail('Same Event "Gate" - 42!')).toBe('sameeventgate42');
    expect(sanitizeOutcomeDetail('a'.repeat(200))).toHaveLength(80);
    expect(sanitizeOutcomeDetail('!!!')).toBeNull();
    expect(sanitizeOutcomeDetail(undefined)).toBeNull();
  });
});

describe('sameEventHoldCode', () => {
  it('maps free-text gate reasons to codes', () => {
    expect(sameEventHoldCode('dedupe-gate unavailable (subscription limit or cap)')).toBe('same_event_gate:unavailable');
    expect(sameEventHoldCode('dedupe-gate call failed: ECONNRESET')).toBe('same_event_gate:call_failed');
    expect(sameEventHoldCode('relation "x" is broken')).toBe('same_event_gate:error');
  });
});
