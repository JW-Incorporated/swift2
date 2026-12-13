import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { readCuratedVideoIds } from '../sources/curated-videos';
import { embedPassEnabled, runEmbedPass } from './embed-pass';
import { finishExtractStage } from './extract-stage-finish';
import { emptyResult } from './extract-stage-result';
import { FALLON, NOW, fakeDb, item, oembed, run, source, taylorUpload, vid, watch, type Row } from './embed-pass.test-helpers';

vi.mock('./held-image-pass', () => ({ reresolveHeldImages: async () => ({ checked: 0, published: 0, errors: [] }) }));
vi.mock('./held-theory-image-pass', () => ({
  reresolveHeldTheoryImages: async () => ({ checked: 0, published: 0, holdReasons: {}, errors: [] }),
}));
vi.mock('./extract-stage-maintenance', () => ({
  runExtractMaintenance: async () => ({ abandonedTheories: 0, countdownsResolved: 0, errors: [] }),
}));

describe('runEmbedPass', () => {
  let log: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    log = vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it('attaches a verified video that reached the story after the item was written, and changes nothing else', async () => {
    const live = item();
    const before = { ...live };
    const { db, updates } = fakeDb({ items: [live], sources: [source()] });
    const { fetchImpl } = oembed({ [vid('A')]: taylorUpload });
    const result = await run(db, fetchImpl);
    expect(result).toEqual({ checked: 1, attached: 1, cleared: 0, warnings: [] });
    expect(Object.keys(updates[0]!.patch).sort()).toEqual(['embed', 'sources', 'updated_at']);
    expect(live.embed).toEqual({
      provider: 'youtube',
      videoId: vid('A'),
      title: taylorUpload.title,
      channelId: 'UCqECaJ8Gagnn7YCbPEzWH6g',
      verifiedAt: NOW.toISOString(),
    });
    expect(live.sources).toEqual([
      ...(before.sources as Row[]),
      expect.objectContaining({ url: watch(vid('A')), tier: 'official' }),
    ]);
    for (const key of ['headline', 'summary', 'detail', 'observed_on', 'image_url', 'redline_ok', 'expires_at']) {
      expect(live[key]).toEqual(before[key]);
    }
    expect(log).toHaveBeenCalledWith(`news-worker: embed pass attached video ${vid('A')} (Taylor Swift) to item ci-1`);
  });

  it('never attaches a video the curated seed already cites', async () => {
    const { db, updates } = fakeDb({ items: [item()], sources: [source()] });
    const { fetchImpl, calls } = oembed({ [vid('A')]: taylorUpload });
    const result = await run(db, fetchImpl, { curatedIds: () => new Set([vid('A')]) });
    expect(result).toMatchObject({ checked: 0, attached: 0 });
    expect(calls).toEqual([]);
    expect(updates).toEqual([]);
  });

  it('reads the real curated seed when no lookup is injected', async () => {
    const [curatedId] = readCuratedVideoIds();
    const { db, updates } = fakeDb({ items: [item()], sources: [source({ url: watch(curatedId!) })] });
    const { fetchImpl, calls } = oembed({ [curatedId!]: taylorUpload });
    await runEmbedPass(db, 'tloas', { fetchImpl, now: NOW, env: {} });
    expect(calls).toEqual([]);
    expect(updates).toEqual([]);
  });

  it('clears an embed whose video became a curated record, leaving an image card', async () => {
    const embed = { provider: 'youtube', videoId: vid('C'), channelId: 'UCqECaJ8Gagnn7YCbPEzWH6g' };
    const curatedNow = item({ embed, media_kind: 'video' });
    const stillLive = item({ id: 'ci-2', story_id: 'st-2', embed: { ...embed, videoId: vid('D') }, media_kind: 'video' });
    const { db, updates } = fakeDb({ items: [curatedNow, stillLive] });
    const result = await run(db, oembed({}).fetchImpl, { curatedIds: () => new Set([vid('C')]) });
    expect(result).toEqual({ checked: 0, attached: 0, cleared: 1, warnings: [] });
    expect(updates).toEqual([{ id: 'ci-1', patch: { embed: null, media_kind: 'image', updated_at: NOW.toISOString() } }]);
    expect(curatedNow.image_url).toBe('https://www.billboard.com/cma.jpg');
    expect(stillLive.embed).toMatchObject({ videoId: vid('D') });
    expect(log).toHaveBeenCalledWith(
      `news-worker: embed pass cleared video ${vid('C')} (Taylor Swift) from item ci-1: now a curated record`,
    );
  });

  it('attaches at most five embeds per cycle and picks up the rest next cycle', async () => {
    const letters = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    const items = letters.map((l) => item({ id: `ci-${l}`, story_id: `st-${l}` }));
    const sources = letters.map((l) => source({ story_id: `st-${l}`, url: watch(vid(l)) }));
    const { db } = fakeDb({ items, sources });
    const { fetchImpl, calls } = oembed(Object.fromEntries(letters.map((l) => [vid(l), taylorUpload])));
    expect(await run(db, fetchImpl)).toMatchObject({ checked: 5, attached: 5 });
    expect(await run(db, fetchImpl)).toMatchObject({ checked: 2, attached: 2 });
    expect(calls).toHaveLength(7);
    expect(items.every((row) => row.embed !== null)).toBe(true);
  });

  it.each([
    ['observed outside the 90-day window', { observed_on: '2026-08-20' }],
    ['expired', { expires_at: '2026-12-01T00:00:00.000Z' }],
    ['held', { redline_ok: false }],
    ['retracted', { retracted_at: '2026-12-02T00:00:00.000Z' }],
    ['already carrying an embed', { embed: { provider: 'youtube', videoId: vid('Z') }, media_kind: 'video' }],
  ])('leaves an item alone when it is %s', async (_name, over) => {
    const { db, updates } = fakeDb({ items: [item(over)], sources: [source()] });
    const { fetchImpl, calls } = oembed({ [vid('A')]: taylorUpload });
    expect(await run(db, fetchImpl)).toMatchObject({ checked: 0, attached: 0, cleared: 0 });
    expect(calls).toEqual([]);
    expect(updates).toEqual([]);
  });

  it('does not re-check a source that was already there when the item was written', async () => {
    const { db } = fakeDb({ items: [item()], sources: [source({ created_at: '2026-12-01T09:00:00.000Z' })] });
    const { fetchImpl, calls } = oembed({ [vid('A')]: taylorUpload });
    expect(await run(db, fetchImpl, { now: new Date('2026-12-01T12:00:00.000Z') })).toMatchObject({ checked: 0, attached: 0 });
    expect(calls).toEqual([]);
  });

  it.each([
    ['a channel off the allowlist', { title: 'Taylor Swift reaction', author_url: 'https://www.youtube.com/@SomeoneElse' }],
    ['a video oEmbed refuses', undefined],
  ])('changes nothing for %s and stops retrying once the source is a day old', async (_name, answer) => {
    const { db, updates } = fakeDb({ items: [item()], sources: [source()] });
    const { fetchImpl, calls } = oembed(answer ? { [vid('A')]: answer } : {});
    expect(await run(db, fetchImpl)).toEqual({ checked: 1, attached: 0, cleared: 0, warnings: [] });
    expect(await run(db, fetchImpl, { now: new Date('2026-12-03T09:00:01.000Z') })).toMatchObject({ checked: 0 });
    expect(calls).toEqual([vid('A')]);
    expect(updates).toEqual([]);
  });

  it('leaves out a video of someone else talking about her, even when it joined the item\'s own story', async () => {
    const { db, updates } = fakeDb({ items: [item()], sources: [source()] });
    const { fetchImpl } = oembed({ [vid('A')]: { title: 'Greta Gerwig praises Taylor Swift at the gala', author_url: FALLON } });
    expect(await run(db, fetchImpl)).toMatchObject({ checked: 1, attached: 0 });
    expect(updates).toEqual([]);
  });

  it("prefers Taylor Swift's own channel, then the earliest upload, with one oEmbed call per video", async () => {
    const fallon = { title: 'Taylor Swift on The Tonight Show', author_url: FALLON };
    const sources = [
      source({ outlet_name: 'Fallon', tier: 'established', url: watch(vid('F')), raw_item_id: 'raw-f', created_at: '2026-12-02T08:00:00.000Z' }),
      source({ outlet_name: 'Fallon', tier: 'established', url: watch(vid('E')), raw_item_id: 'raw-e', created_at: '2026-12-02T08:30:00.000Z' }),
      source({ url: watch(vid('T')), raw_item_id: 'raw-t', created_at: '2026-12-02T09:00:00.000Z' }),
    ];
    const raw = [
      { id: 'raw-f', published_at: '2026-12-02T07:00:00.000Z' },
      { id: 'raw-e', published_at: '2026-12-02T06:00:00.000Z' },
      { id: 'raw-t', published_at: '2026-12-02T08:45:00.000Z' },
    ];
    const answers = { [vid('F')]: fallon, [vid('E')]: fallon, [vid('T')]: taylorUpload };
    const withTaylor = item();
    const first = oembed(answers);
    await run(fakeDb({ items: [withTaylor], sources, raw }).db, first.fetchImpl);
    expect(withTaylor.embed).toMatchObject({ videoId: vid('T') });
    expect([...first.calls].sort()).toEqual([vid('E'), vid('F'), vid('T')]);

    const withoutTaylor = item();
    await run(fakeDb({ items: [withoutTaylor], sources: [...sources.slice(0, 2)].reverse(), raw }).db, oembed(answers).fetchImpl);
    expect(withoutTaylor.embed).toMatchObject({ videoId: vid('E') });
  });

  it('puts one video on one live item only', async () => {
    const items = [item(), item({ id: 'ci-2', story_id: 'st-2' })];
    const { db } = fakeDb({ items, sources: [source(), source({ story_id: 'st-2' })] });
    const { fetchImpl, calls } = oembed({ [vid('A')]: taylorUpload });
    expect(await run(db, fetchImpl)).toMatchObject({ checked: 1, attached: 1 });
    expect(calls).toEqual([vid('A')]);
    expect(items.filter((row) => row.embed !== null)).toHaveLength(1);
  });

  it('is a no-op when NEWS_EMBED_PASS is off', async () => {
    const from = vi.fn();
    const result = await runEmbedPass({ from } as unknown as SupabaseClient, 'tloas', { env: { NEWS_EMBED_PASS: ' OFF ' } });
    expect(result).toEqual({ checked: 0, attached: 0, cleared: 0, warnings: [] });
    expect(from).not.toHaveBeenCalled();
    expect(embedPassEnabled({})).toBe(true);
    expect(embedPassEnabled({ NEWS_EMBED_PASS: 'on' })).toBe(true);
  });

  it('turns its own failures into warnings and never fails the cycle', async () => {
    const { fetchImpl } = oembed({ [vid('A')]: taylorUpload });
    const loadFails = await run(fakeDb({ items: [item()], sources: [source()] }, 'news_story_source').db, fetchImpl);
    expect(loadFails).toEqual({ checked: 0, attached: 0, cleared: 0, warnings: ['embed pass failed: video source load failed: boom'] });

    const seedUnreadable = fakeDb({ items: [item()], sources: [source()] });
    const noLaneCheck = await run(seedUnreadable.db, fetchImpl, {
      curatedIds: () => {
        throw new Error('seed unreadable');
      },
    });
    expect(noLaneCheck).toMatchObject({ attached: 0, warnings: ['embed pass failed: seed unreadable'] });
    expect(seedUnreadable.updates).toEqual([]);

    const cycle = emptyResult();
    const broken = { from: () => { throw new Error('db down'); } } as unknown as SupabaseClient;
    await expect(finishExtractStage(broken, cycle, '2026-12-02', 'tloas')).resolves.toBeUndefined();
    expect(cycle.errors).toEqual([]);
    expect(cycle).toMatchObject({ embedsAttached: 0, embedsCleared: 0, embedPassWarnings: 1 });
  });

  describe('sources of a story merged into the item', () => {
    const merged = { id: 'st-b', merged_into_item: 'ci-1' };
    const mergedSource = (over: Row = {}) => source({ story_id: 'st-b', outlet_name: 'Fallon', tier: 'established', ...over });

    it('attaches and credits a verified video from a merged story, logged as such', async () => {
      const live = item();
      const { db, updates } = fakeDb({ items: [live], sources: [mergedSource()], stories: [merged] });
      const { fetchImpl } = oembed({ [vid('A')]: taylorUpload });
      expect(await run(db, fetchImpl)).toEqual({ checked: 1, attached: 1, cleared: 0, warnings: [] });
      expect(updates).toHaveLength(1);
      expect(live.embed).toMatchObject({ videoId: vid('A') });
      expect(live.sources).toContainEqual(expect.objectContaining({ url: watch(vid('A')), tier: 'established' }));
      expect(log).toHaveBeenCalledWith(
        `news-worker: embed pass attached video ${vid('A')} (Taylor Swift) to item ci-1 via=merged_story`,
      );
    });

    it.each([
      ['older than 24 hours', { created_at: '2026-12-01T11:00:00.000Z' }, {}, []],
      ['off the allowlist', {}, { [vid('A')]: { title: 'Taylor Swift reaction', author_url: 'https://www.youtube.com/@SomeoneElse' } }, []],
      ['already on another live item', {}, { [vid('A')]: taylorUpload },
        [item({ id: 'ci-2', story_id: 'st-2', embed: { provider: 'youtube', videoId: vid('A') }, media_kind: 'video' })]],
    ])('does not attach a merged story video %s', async (_name, over, answers, others) => {
      const live = item();
      const { db, updates } = fakeDb({ items: [live, ...others], sources: [mergedSource(over)], stories: [merged] });
      expect(await run(db, oembed(answers).fetchImpl)).toMatchObject({ attached: 0, warnings: [] });
      expect(updates).toEqual([]);
      expect(live.embed).toBeNull();
    });

    it('leaves an item that already has an embed untouched', async () => {
      const live = item({ embed: { provider: 'youtube', videoId: vid('Z') }, media_kind: 'video' });
      const { db, updates } = fakeDb({ items: [live], sources: [mergedSource()], stories: [merged] });
      const { fetchImpl, calls } = oembed({ [vid('A')]: taylorUpload });
      expect(await run(db, fetchImpl)).toMatchObject({ checked: 0, attached: 0 });
      expect(calls).toEqual([]);
      expect(updates).toEqual([]);
    });

    it('falls back to own stories with one schema-pending warning when the column is missing', async () => {
      const items = [item(), item({ id: 'ci-2', story_id: 'st-2' })];
      const sources = [source(), mergedSource({ url: watch(vid('B')) })];
      const missing = { code: '42703', message: 'column news_story.merged_into_item does not exist' };
      const { db } = fakeDb({ items, sources, stories: [{ id: 'st-b', merged_into_item: 'ci-2' }] }, 'news_story', missing);
      const result = await run(db, oembed({ [vid('A')]: taylorUpload, [vid('B')]: taylorUpload }).fetchImpl);
      expect(result).toMatchObject({ checked: 1, attached: 1 });
      expect(result.warnings).toHaveLength(1);
      expect(result.warnings[0]).toMatch(/does not exist/);
      expect(items[0]!.embed).toMatchObject({ videoId: vid('A') });
      expect(items[1]!.embed).toBeNull();
    });

    it('keeps own-story attaches when the merged-story lookup fails for any other reason', async () => {
      const live = item();
      const { db } = fakeDb({ items: [live], sources: [source()], stories: [merged] }, 'news_story');
      const result = await run(db, oembed({ [vid('A')]: taylorUpload }).fetchImpl);
      expect(result).toEqual({
        checked: 1, attached: 1, cleared: 0,
        warnings: ['embed pass used own stories only: merged story load failed: boom'],
      });
      expect(live.embed).toMatchObject({ videoId: vid('A') });
    });

    it('never attaches a merged story video to a different live item', async () => {
      const other = item({ id: 'ci-2', story_id: 'st-2' });
      const { db, updates } = fakeDb({ items: [other], sources: [mergedSource()], stories: [merged] });
      expect(await run(db, oembed({ [vid('A')]: taylorUpload }).fetchImpl)).toMatchObject({ checked: 0, attached: 0 });
      expect(updates).toEqual([]);
      expect(other.embed).toBeNull();
    });

    it('ranks own and merged candidates alike: Taylor Swift first, then the earliest upload', async () => {
      const fallon = { title: 'Taylor Swift on The Tonight Show', author_url: FALLON };
      const answers = { [vid('E')]: fallon, [vid('F')]: fallon, [vid('T')]: taylorUpload };
      const raw = [
        { id: 'raw-e', published_at: '2026-12-02T06:00:00.000Z' },
        { id: 'raw-f', published_at: '2026-12-02T07:00:00.000Z' },
        { id: 'raw-t', published_at: '2026-12-02T08:00:00.000Z' },
      ];
      const ownFallon = source({ outlet_name: 'Fallon', tier: 'established', url: watch(vid('F')), raw_item_id: 'raw-f' });
      const taylorWins = item();
      const sources = [ownFallon, mergedSource({ url: watch(vid('T')), raw_item_id: 'raw-t' })];
      await run(fakeDb({ items: [taylorWins], sources, raw, stories: [merged] }).db, oembed(answers).fetchImpl);
      expect(taylorWins.embed).toMatchObject({ videoId: vid('T') });

      const earliestWins = item();
      const both = [ownFallon, mergedSource({ url: watch(vid('E')), raw_item_id: 'raw-e' })];
      await run(fakeDb({ items: [earliestWins], sources: both, raw, stories: [merged] }).db, oembed(answers).fetchImpl);
      expect(earliestWins.embed).toMatchObject({ videoId: vid('E') });
    });

    it('takes a merged story source that predates the item, but not the same source on its own story', async () => {
      const early = { created_at: '2026-12-01T09:59:00.000Z' };
      const now = new Date('2026-12-01T12:00:00.000Z');
      const viaMerge = item();
      await run(fakeDb({ items: [viaMerge], sources: [mergedSource(early)], stories: [merged] }).db,
        oembed({ [vid('A')]: taylorUpload }).fetchImpl, { now });
      expect(viaMerge.embed).toMatchObject({ videoId: vid('A') });

      const own = item();
      const { db, updates } = fakeDb({ items: [own], sources: [source(early)], stories: [merged] });
      expect(await run(db, oembed({ [vid('A')]: taylorUpload }).fetchImpl, { now })).toMatchObject({ checked: 0, attached: 0 });
      expect(updates).toEqual([]);
    });

    it('keeps the per-run cap across own and merged sources', async () => {
      const own = ['A', 'B', 'C', 'D'];
      const viaMerge = ['E', 'F', 'G'];
      const items = [...own, ...viaMerge].map((l) => item({ id: `ci-${l}`, story_id: `st-${l}` }));
      const sources = [
        ...own.map((l) => source({ story_id: `st-${l}`, url: watch(vid(l)) })),
        ...viaMerge.map((l) => source({ story_id: `st-m${l}`, url: watch(vid(l)) })),
      ];
      const stories = viaMerge.map((l) => ({ id: `st-m${l}`, merged_into_item: `ci-${l}` }));
      const { db } = fakeDb({ items, sources, stories });
      const { fetchImpl } = oembed(Object.fromEntries([...own, ...viaMerge].map((l) => [vid(l), taylorUpload])));
      expect(await run(db, fetchImpl)).toMatchObject({ attached: 5 });
      expect(await run(db, fetchImpl)).toMatchObject({ attached: 2 });
      expect(items.every((row) => row.embed !== null)).toBe(true);
    });
  });
});
