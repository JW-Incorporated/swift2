import type { SupabaseClient } from '@supabase/supabase-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mergeMayClearHold, mergeNewFactsIntoOriginal, writeCurrentItem } from './write-knowledge';

type Row = Record<string, unknown>;

const SUMMARY =
  'Taylor announced a new single today during a surprise livestream event watched by millions. Fans immediately began speculating about which upcoming album the single belongs to.';
const DETAIL =
  'The announcement came via her official Instagram account, posted shortly after midnight with a cryptic caption that fans quickly decoded using the same numerology and color-language techniques that have accompanied past album rollouts, drawing on nearly a decade of precedent across multiple prior eras, and echoing the exact visual motifs fans had already flagged earlier in the week as likely hints.';
const MERGED_SUMMARY =
  'Taylor announced a new single AND a surprise music video today during a livestream watched by millions worldwide. Fans immediately began speculating about which upcoming album the single belongs to.';
const MERGED_DETAIL =
  'The announcement came via her official Instagram account, posted shortly after midnight with a cryptic caption that fans quickly decoded using the same numerology and color-language techniques, and a companion outlet also confirmed a surprise music video would drop alongside the single within the next 24 hours, extending the rollout across multiple platforms at once and drawing comparisons to past surprise-release eras that fans had already been tracking closely.';
const IMAGE = 'https://www.people.com/photo.jpg';

/** One current_item row; select/maybeSingle read it, update + eq/is filters write it. */
function rowDb(row: Row): SupabaseClient {
  const from = () => {
    const filters: ((target: Row) => boolean)[] = [];
    let patch: Row | undefined;
    const query: Record<string, unknown> = {
      select: () => query,
      update: (next: Row) => { patch = next; return query; },
      eq: (column: string, value: unknown) => { filters.push((target) => target[column] === value); return query; },
      is: (column: string, value: unknown) => { filters.push((target) => (target[column] ?? null) === value); return query; },
      maybeSingle: async () => ({ data: filters.every((filter) => filter(row)) ? { ...row } : null, error: null }),
      then: (resolve: (result: { error: null }) => void) => {
        if (patch && filters.every((filter) => filter(row))) Object.assign(row, patch);
        resolve({ error: null });
      },
    };
    return query;
  };
  return { from } as unknown as SupabaseClient;
}

function original(imageUrl: string | null) {
  return {
    headline: 'New single announced',
    summary: SUMMARY,
    detail: DETAIL,
    sources: [{ outletName: 'Billboard', url: 'https://billboard.com/x', tier: 'established' as const }],
    imageUrl,
  };
}

const PASSING_MERGE = {
  mergedSummary: MERGED_SUMMARY,
  mergedDetail: MERGED_DETAIL,
  duplicateSources: [{ outletName: 'Variety', url: 'https://variety.com/y', tier: 'established' as const }],
  duplicateImageUrl: IMAGE,
};

function heldRow(reason: string | null): Row {
  return { id: 'item-orig', redline_ok: false, quality_hold_reason: reason, retracted_at: null, image_url: null };
}

afterEach(() => vi.restoreAllMocks());

describe('mergeNewFactsIntoOriginal keeps a hold the quality gate did not set', () => {
  const kept = ['sighting_no_event', 'daily_tier2_cap', 'retired_below_floor', 'writing_quality:grounding', 'some_future_reason'];
  for (const reason of kept) {
    it(`stays held for ${reason} even when the merged copy passes and brings an image`, async () => {
      const row = heldRow(reason);
      const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
      const result = await mergeNewFactsIntoOriginal(rowDb(row), 'item-orig', original(null), PASSING_MERGE);

      expect(result).toEqual({ redlineOk: false, holdReason: reason, targetWasHeld: true });
      expect(row).toMatchObject({
        redline_ok: false,
        quality_hold_reason: reason,
        summary: MERGED_SUMMARY,
        detail: MERGED_DETAIL,
        image_url: IMAGE,
        heat: 2,
      });
      expect(row.sources).toHaveLength(2);
      expect(log.mock.calls.map((call) => String(call[0]))).toEqual([
        `news-worker: dedupe: merge_kept_hold item=item-orig hold=${reason}`,
      ]);
    });
  }

  it('stays held with a null reason and logs hold=none', async () => {
    const row = heldRow(null);
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const result = await mergeNewFactsIntoOriginal(rowDb(row), 'item-orig', original(null), PASSING_MERGE);

    expect(result).toEqual({ redlineOk: false, targetWasHeld: true });
    expect(row).toMatchObject({ redline_ok: false, quality_hold_reason: null, image_url: IMAGE });
    expect(log.mock.calls.map((call) => String(call[0]))).toEqual([
      'news-worker: dedupe: merge_kept_hold item=item-orig hold=none',
    ]);
  });
});

describe('mergeNewFactsIntoOriginal may cure a hold the quality gate set', () => {
  it('cures a missing_image hold when the merge brings an image and passing copy', async () => {
    const row = heldRow('missing_image');
    const result = await mergeNewFactsIntoOriginal(rowDb(row), 'item-orig', original(null), PASSING_MERGE);

    expect(result).toEqual({ redlineOk: true, targetWasHeld: true, released: true });
    expect(row).toMatchObject({ redline_ok: true, quality_hold_reason: null, image_url: IMAGE });
  });

  it('cures a writing_quality hold with a passing rewrite', async () => {
    const row = heldRow('writing_quality');
    const result = await mergeNewFactsIntoOriginal(rowDb(row), 'item-orig', original(IMAGE), PASSING_MERGE);

    expect(result).toEqual({ redlineOk: true, targetWasHeld: true, released: true });
    expect(row).toMatchObject({ redline_ok: true, quality_hold_reason: null, summary: MERGED_SUMMARY });
  });
});

describe("mergeNewFactsIntoOriginal and a refused outlet's picture", () => {
  const REFUSED = 'https://media.zenfs.com/en/us_magazine_896/a4a28013';

  it("replaces the original's with the duplicate's picture", async () => {
    const row: Row = { id: 'item-orig', redline_ok: true, quality_hold_reason: null, retracted_at: null, image_url: REFUSED };
    expect(await mergeNewFactsIntoOriginal(rowDb(row), 'item-orig', original(REFUSED), PASSING_MERGE)).toEqual({ redlineOk: true });
    expect(row).toMatchObject({ redline_ok: true, image_url: IMAGE });
  });

  it("never takes the duplicate's", async () => {
    const row = heldRow('missing_image');
    const result = await mergeNewFactsIntoOriginal(rowDb(row), 'item-orig', original(null), { ...PASSING_MERGE, duplicateImageUrl: REFUSED });
    expect(result).toMatchObject({ redlineOk: false, holdReason: 'missing_image' });
    expect(row).toMatchObject({ redline_ok: false, image_url: null });
  });
});

describe('mergeNewFactsIntoOriginal and a writing-judge hold', () => {
  const JUDGED = { ...PASSING_MERGE, writingScore: 16 };

  it('releases writing_quality:grounding when the merge writes a rewrite the judge passed', async () => {
    const row = heldRow('writing_quality:grounding');
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const result = await mergeNewFactsIntoOriginal(rowDb(row), 'item-orig', original(IMAGE), JUDGED);

    expect(result).toEqual({ redlineOk: true, targetWasHeld: true, released: true });
    expect(row).toMatchObject({ redline_ok: true, quality_hold_reason: null, summary: MERGED_SUMMARY });
    expect(log.mock.calls.map((call) => String(call[0]))).toEqual([
      'news-worker: dedupe: merge_released item=item-orig from=writing_quality:grounding',
    ]);
  });

  it('keeps it when the merge has no rewrite', async () => {
    const row = heldRow('writing_quality:grounding');
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const result = await mergeNewFactsIntoOriginal(rowDb(row), 'item-orig', original(IMAGE), {
      duplicateSources: JUDGED.duplicateSources, duplicateImageUrl: IMAGE, writingScore: 16,
    });

    expect(result).toEqual({ redlineOk: false, holdReason: 'writing_quality:grounding', targetWasHeld: true });
    expect(row).toMatchObject({ redline_ok: false, quality_hold_reason: 'writing_quality:grounding' });
  });

  it('keeps it when the rewrite was not judged (the rewrite held, or a legacy merge)', async () => {
    const row = heldRow('writing_quality:grounding');
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const result = await mergeNewFactsIntoOriginal(rowDb(row), 'item-orig', original(IMAGE), PASSING_MERGE);

    expect(result).toEqual({ redlineOk: false, holdReason: 'writing_quality:grounding', targetWasHeld: true });
  });

  it('keeps it when the judged rewrite fails the quality gate and the original text stays', async () => {
    const row = heldRow('writing_quality:grounding');
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const result = await mergeNewFactsIntoOriginal(rowDb(row), 'item-orig', original(IMAGE), {
      ...JUDGED, mergedSummary: 'Short.', mergedDetail: 'Too thin.',
    });

    expect(result).toEqual({ redlineOk: false, holdReason: 'writing_quality:grounding', targetWasHeld: true });
    expect(row).toMatchObject({ redline_ok: false, summary: SUMMARY });
  });

  it('keeps a not_notable:judge hold even with a judged rewrite', async () => {
    const row = heldRow('not_notable:judge');
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const result = await mergeNewFactsIntoOriginal(rowDb(row), 'item-orig', original(IMAGE), JUDGED);

    expect(result).toEqual({ redlineOk: false, holdReason: 'not_notable:judge', targetWasHeld: true });
  });

  it('never releases a retracted target', async () => {
    const row = { ...heldRow('writing_quality:grounding'), retracted_at: '2026-10-15T00:00:00Z' };
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const result = await mergeNewFactsIntoOriginal(rowDb(row), 'item-orig', original(IMAGE), JUDGED);

    expect(result).toEqual({ redlineOk: true, targetWasHeld: true });
    expect(row).toMatchObject({ redline_ok: false, quality_hold_reason: 'writing_quality:grounding' });
    expect(log).not.toHaveBeenCalled();
  });

  describe('with merged facts (the gate re-checks writing in v2 mode)', () => {
    const V2_LEAD =
      'Taylor stepped into a quiet Nashville recording room this week, and the photos that followed have fans wondering what the next chapter of The Life of a Showgirl might sound like. The visit was brief, but the timing lands in a stretch of careful silence.';
    const V2_BODY =
      'The photos show Taylor outside Blackbird Studio in Nashville on Tuesday afternoon. She arrived with a small group and left roughly three hours later. Neither her team nor the studio has said what the session was for. Blackbird has hosted sessions for artists across country and pop for decades. Fans noticed the visit within hours and began comparing it with earlier studio sightings. Last autumn the album rollout began with a similarly quiet stretch of studio rumors. That history is why one afternoon outside a recording room now draws such attention. For now the only detail anyone can confirm is the location and the day. Everything about the purpose stays open until Taylor or her representatives say otherwise. Watch her official channels over the coming days, since announcements for this era have usually landed with very little warning, often on a weekday morning.';
    const FACTS = [{ id: 'f1', claim: 'Taylor was photographed outside Blackbird Studio.', attribution: 'People', confidence: 'reported' as const }];
    const V2_MERGE = { ...JUDGED, mergedSummary: V2_LEAD, mergedDetail: V2_BODY, mergedFacts: FACTS };

    const BAD = [...FACTS, { id: 'f2', claim: 'A source says Taylor is pregnant.', attribution: 'Yahoo', confidence: 'reported' as const }];

    it('a fact that hits a redline is never stored with a visible item: the rewrite goes, and its facts with it', async () => {
      const row: Row = { id: 'orig', redline_ok: true, quality_hold_reason: null, retracted_at: null, facts: FACTS };
      const result = await mergeNewFactsIntoOriginal(rowDb(row), 'orig', original(IMAGE), { ...V2_MERGE, mergedFacts: BAD });
      expect(result).toEqual({ redlineOk: true });
      expect(row).toMatchObject({ facts: FACTS, summary: SUMMARY });
    });

    it('a merge that only supplies the missing picture does not show a stored fact that hits a redline', async () => {
      const show = async (facts: typeof BAD) => {
        const row: Row = { id: 'orig', redline_ok: false, quality_hold_reason: 'missing_image', retracted_at: null, facts };
        return (await mergeNewFactsIntoOriginal(rowDb(row), 'orig', original(null), { duplicateSources: [], duplicateImageUrl: IMAGE })).redlineOk;
      };
      expect([await show(FACTS), await show(BAD)]).toEqual([true, false]);
    });

    it.each([['clean facts', FACTS, true], ['a fact that hits a redline', BAD, false]])('saving a new item with %s', async (_name, facts, ok) => {
      let stored: Row = {};
      const query: Record<string, unknown> = { select: () => query, single: async () => ({ data: { id: 'new' }, error: null }) };
      const db = { from: () => ({ insert: (row: Row) => { stored = row; return query; } }) } as unknown as SupabaseClient;
      const item = { observedOn: '2026-12-01', category: 'sighting' as const, tags: [], symbols: [], entities: [], statusHint: 'reported' as const, headline: 'Taylor visits a Nashville studio', summary: V2_LEAD, detail: V2_BODY };
      const result = await writeCurrentItem(db, 's', 'tloas', item, [{ outletName: 'People', url: 'https://people.com/a', tier: 'established' }], undefined, IMAGE, { facts, writingScore: 16 });
      expect(result.redlineOk).toBe(ok);
      expect(stored.quality_hold_reason).toBe(ok ? null : 'redline_failed');
    });

    it('releases when the v2 writing re-check passes', async () => {
      const row = heldRow('writing_quality:grounding');
      vi.spyOn(console, 'log').mockImplementation(() => undefined);
      const result = await mergeNewFactsIntoOriginal(rowDb(row), 'item-orig', original(IMAGE), V2_MERGE);

      expect(result).toEqual({ redlineOk: true, targetWasHeld: true, released: true });
      expect(row).toMatchObject({ redline_ok: true, quality_hold_reason: null, summary: V2_LEAD, facts: FACTS, writing_score: 16 });
    });

    it('stays held when the facts make the v2 writing re-check fail (legacy mode would pass this text)', async () => {
      const row = heldRow('writing_quality:grounding');
      vi.spyOn(console, 'log').mockImplementation(() => undefined);
      const hedged = V2_BODY.replace('Tuesday afternoon.', 'Tuesday afternoon, reportedly, according to one account, allegedly.');
      const result = await mergeNewFactsIntoOriginal(rowDb(row), 'item-orig', original(IMAGE), { ...V2_MERGE, mergedDetail: hedged });

      expect(result).toEqual({ redlineOk: false, holdReason: 'writing_quality:grounding', targetWasHeld: true });
      expect(row).toMatchObject({ redline_ok: false, quality_hold_reason: 'writing_quality:grounding', summary: SUMMARY });
      expect(row).not.toHaveProperty('facts');
    });
  });

  it('mergeMayClearHold decides by reason and judged rewrite', () => {
    expect(mergeMayClearHold('writing_quality', false)).toBe(true);
    expect(mergeMayClearHold('writing_qualityX', true)).toBe(false);
    expect(mergeMayClearHold('missing_image', false)).toBe(true);
    expect(mergeMayClearHold('writing_quality:grounding', false)).toBe(false);
    expect(mergeMayClearHold('writing_quality:grounding', true)).toBe(true);
    expect(mergeMayClearHold('not_notable:judge', true)).toBe(false);
    expect(mergeMayClearHold(null, true)).toBe(false);
  });
});

describe('mergeNewFactsIntoOriginal on a visible original', () => {
  it('stays visible when the merged copy passes', async () => {
    const row: Row = { id: 'item-orig', redline_ok: true, quality_hold_reason: null, retracted_at: null };
    const result = await mergeNewFactsIntoOriginal(rowDb(row), 'item-orig', original(IMAGE), PASSING_MERGE);

    expect(result).toEqual({ redlineOk: true });
    expect(row).toMatchObject({ redline_ok: true, quality_hold_reason: null, summary: MERGED_SUMMARY });
  });

  it('becomes held when the merged row fails the quality gate', async () => {
    const row: Row = { id: 'item-orig', redline_ok: true, quality_hold_reason: null, retracted_at: null };
    const result = await mergeNewFactsIntoOriginal(rowDb(row), 'item-orig', original(null), {
      ...PASSING_MERGE,
      duplicateImageUrl: null,
    });

    expect(result).toEqual({ redlineOk: false, holdReason: 'missing_image' });
    expect(row).toMatchObject({ redline_ok: false, quality_hold_reason: 'missing_image' });
  });
});
