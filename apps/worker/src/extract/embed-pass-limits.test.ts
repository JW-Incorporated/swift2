import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readCuratedVideoIds } from '../sources/curated-videos';
import { embedPassEnabled, runEmbedPass } from './embed-pass';
import { fakeDb, item, oembed, run, source, taylorUpload, vid } from './embed-pass.test-helpers';

describe('embed pass limits and guards', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it('throws when the curated seed yields no video ids', () => {
    const dir = mkdtempSync(join(tmpdir(), 'curated-empty-'));
    try {
      expect(() => readCuratedVideoIds(dir)).toThrow(/yielded no video ids/);
    } finally {
      rmSync(dir, { recursive: true });
    }
  });

  it.each(['off', '0', 'false', 'disabled', 'no', ' OFF ', 'No'])('treats NEWS_EMBED_PASS=%j as off', (value) => {
    expect(embedPassEnabled({ NEWS_EMBED_PASS: value })).toBe(false);
  });

  it.each([[''], ['on'], ['1'], [undefined]])('leaves the pass on for NEWS_EMBED_PASS=%j', (value) => {
    expect(embedPassEnabled(value === undefined ? {} : { NEWS_EMBED_PASS: value })).toBe(true);
  });

  it('clears a curated embed to a text card when the item has no image', async () => {
    const embed = { provider: 'youtube', videoId: vid('C'), channelId: 'UCqECaJ8Gagnn7YCbPEzWH6g' };
    const live = item({ embed, media_kind: 'video', image_url: null });
    const { db, updates } = fakeDb({ items: [live] });
    const result = await run(db, oembed({}).fetchImpl, { curatedIds: () => new Set([vid('C')]) });
    expect(result).toMatchObject({ cleared: 1 });
    expect(updates[0]!.patch).toMatchObject({ embed: null, media_kind: 'text' });
  });

  it('verifies at most 15 distinct videos per run', async () => {
    const ids = Array.from({ length: 18 }, (_, n) => `vid${String(n).padStart(2, '0')}xxxxxx`);
    const items = Array.from({ length: 6 }, (_, n) => item({ id: `ci-${n}`, story_id: `st-${n}` }));
    const sources = ids.map((id, n) => source({ story_id: `st-${Math.floor(n / 3)}`, url: `https://www.youtube.com/watch?v=${id}` }));
    const { db } = fakeDb({ items, sources });
    const { fetchImpl, calls } = oembed({});
    const result = await run(db, fetchImpl);
    expect(calls).toHaveLength(15);
    expect(result.checked).toBe(15);
  });

  it('warns when the embedded-item list is truncated at its row limit', async () => {
    const items = Array.from({ length: 200 }, (_, n) =>
      item({ id: `ci-${String(n).padStart(3, '0')}`, story_id: `st-${n}`, embed: { provider: 'youtube', videoId: vid('Z') }, media_kind: 'video' }),
    );
    const result = await runEmbedPass(fakeDb({ items }).db, 'tloas', { now: new Date('2026-12-02T12:00:00.000Z'), env: {}, curatedIds: () => new Set() });
    expect(result.warnings).toEqual([expect.stringMatching(/truncated at 200/)]);
  });

  it('does not warn about truncation below the limit', async () => {
    const live = item({ embed: { provider: 'youtube', videoId: vid('Z') }, media_kind: 'video' });
    const { fetchImpl } = oembed({ [vid('A')]: taylorUpload });
    expect((await run(fakeDb({ items: [live] }).db, fetchImpl)).warnings).toEqual([]);
  });
});
