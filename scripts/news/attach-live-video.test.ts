import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { attachLiveVideos, main, MAX_PAIRS, parsePairs } from './attach-live-video.mjs';

type Row = Record<string, unknown>;
const NOW = new Date('2026-12-02T12:00:00.000Z');
const TAYLOR = 'https://www.youtube.com/channel/UCqECaJ8Gagnn7YCbPEzWH6g';
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const vid = (letter: string) => letter.repeat(11);
const live = (n: number, over: Row = {}): Row => ({
  id: uuid(n), era_id: 'tloas', redline_ok: true, retracted_at: null, promoted_to: null, merged_into: null,
  expires_at: '2027-02-01T00:00:00.000Z', observed_on: '2026-12-01', embed: null, updated_at: 'old',
  headline: 'h', sources: [{ name: 'Billboard', url: 'https://www.billboard.com/x', tier: 'established' }], ...over,
});

function fakeDb(rows: Row[], failTable?: string) {
  const updates: { id: unknown; patch: Row; filters: [string, unknown][] }[] = [];
  const query = (patch?: Row) => {
    const tests: ((row: Row) => boolean)[] = [];
    const filters: [string, unknown][] = [];
    let max = Infinity;
    const q: Record<string, unknown> = {};
    const where = (col: string, value: unknown, test: (row: Row) => boolean) => { filters.push([col, value]); tests.push(test); return q; };
    const hits = () => rows.filter((row) => tests.every((test) => test(row))).slice(0, max);
    q.select = () => q;
    q.eq = (col: string, value: unknown) => where(col, value, (row) => row[col] === value);
    q.is = (col: string, value: unknown) => where(col, value, (row) => (row[col] ?? null) === value);
    q.not = (col: string, _op: string, value: unknown) => where(col, value, (row) => (row[col] ?? null) !== value);
    q.gt = (col: string, value: string) => where(col, value, (row) => String(row[col]) > value);
    q.gte = (col: string, value: string) => where(col, value, (row) => String(row[col]) >= value);
    q.limit = (n: number) => { max = n; return q; };
    q.maybeSingle = () => Promise.resolve(
      failTable === 'read' ? { data: null, error: { message: 'boom' } } : { data: hits()[0] ?? null, error: null },
    );
    q.then = (resolve: (value: unknown) => void) => {
      if (failTable === 'write' && patch) return resolve({ data: null, error: { message: 'boom' } });
      const found = hits();
      for (const row of patch ? found : []) {
        updates.push({ id: row.id, patch, filters });
        Object.assign(row, patch);
      }
      resolve({ data: found.map((row) => ({ ...row })), error: null });
    };
    return q;
  };
  const db = { from: () => ({ select: () => query(), update: (patch: Row) => query(patch) }) };
  return { db, updates };
}

function oembed(videos: Record<string, { title: string; author_url: string }>) {
  const calls: string[] = [];
  const fetchImpl = (async (input: string | URL) => {
    const id = new URL(new URL(String(input)).searchParams.get('url')!).searchParams.get('v')!;
    calls.push(id);
    return videos[id] ? new Response(JSON.stringify(videos[id])) : new Response('', { status: 404 });
  }) as unknown as typeof fetch;
  return { fetchImpl, calls };
}

const good = { title: 'Taylor Swift - CMA Awards performance', author_url: TAYLOR };
const pair = (n: number, letter: string) => ({ itemId: uuid(n), videoId: vid(letter) });
const run = (rows: Row[], pairs: { itemId: string; videoId: string }[], over: Record<string, unknown> = {}, videos = { [vid('A')]: good }) => {
  const { db, updates } = fakeDb(rows);
  const { fetchImpl, calls } = oembed(videos);
  const lines: string[] = [];
  const out = attachLiveVideos(db, pairs, { now: NOW, fetchImpl, curatedIds: () => new Set([vid('Z')]), log: (l: string) => lines.push(l), ...over });
  return out.then((summary: Awaited<typeof out>) => ({ summary, updates, calls, lines }));
};

describe('parsePairs', () => {
  it('accepts comma or newline separated pairs', () => {
    expect(parsePairs(`${uuid(1)}:${vid('A')}, ${uuid(2)}:${vid('B')}\n${uuid(3)}:${vid('C')}\n`)).toEqual([
      pair(1, 'A'), pair(2, 'B'), pair(3, 'C'),
    ]);
  });
  it('rejects bad formats, empty input and more than 25 pairs', () => {
    expect(() => parsePairs('')).toThrow(/empty/);
    expect(() => parsePairs(`nope:${vid('A')}`)).toThrow(/uuid/);
    expect(() => parsePairs(`${uuid(1)}`)).toThrow(/uuid/);
    expect(() => parsePairs(`${uuid(1)}:short`)).toThrow(/video id/);
    expect(() => parsePairs(`${uuid(1)}:${vid('A')}!`)).toThrow(/video id/);
    expect(() => parsePairs(`${uuid(1)}:${vid('A')}:x`)).toThrow(/uuid/);
    const many = (n: number) => Array.from({ length: n }, (_, i) => `${uuid(i + 1)}:${vid('A')}`).join(',');
    expect(parsePairs(many(MAX_PAIRS))).toHaveLength(25);
    expect(() => parsePairs(many(MAX_PAIRS + 1))).toThrow(/at most 25/);
  });
});

describe('attachLiveVideos refusals', () => {
  const reason = async (rows: Row[], over = {}, videos = { [vid('A')]: good }) => {
    const out = await run(rows, [pair(1, 'A')], over, videos);
    expect(out.updates).toEqual([]);
    expect(out.summary.refused).toHaveLength(1);
    return out.summary.refused[0].reason as string;
  };
  it('missing item', async () => expect(await reason([])).toMatch(/no such/));
  it.each([
    ['redline not ok', { redline_ok: false }],
    ['retracted', { retracted_at: '2026-12-01' }],
    ['promoted', { promoted_to: 'x' }],
    ['merged', { merged_into: 'x' }],
    ['expired', { expires_at: '2026-12-01T00:00:00.000Z' }],
  ])('not live: %s', async (_name, over) => expect(await reason([live(1, over)])).toMatch(/not a published live/));
  it('already has an embed', async () => expect(await reason([live(1, { embed: { videoId: vid('B') } })])).toMatch(/already has a video/));
  it('curated id', async () => {
    const out = await run([live(1)], [pair(1, 'Z')]);
    expect(out.summary.refused[0].reason).toMatch(/curated/);
    expect(out.calls).toEqual([]);
  });
  it('video on another live item', async () => {
    const out = await run([live(1), live(2, { embed: { videoId: vid('A') } })], [pair(1, 'A')]);
    expect(out.summary.refused[0].reason).toMatch(/another live item/);
    expect(out.calls).toEqual([]);
  });
  it('verifier rejects', async () => expect(await reason([live(1)], {}, {})).toMatch(/allowlisted/));
  it('verifier rejects a non-allowlisted channel', async () => {
    expect(await reason([live(1)], {}, { [vid('A')]: { title: 'Taylor Swift', author_url: 'https://www.youtube.com/@random' } })).toMatch(/allowlisted/);
  });
  it('the same video or item twice in one run is refused the second time', async () => {
    const out = await run([live(1), live(2)], [pair(1, 'A'), pair(2, 'A'), pair(1, 'A')]);
    expect(out.summary.wouldApply).toHaveLength(1);
    expect(out.summary.refused.map((r: { reason: string }) => r.reason)).toEqual([
      expect.stringMatching(/another live item/), expect.stringMatching(/already has a video/),
    ]);
  });
});

describe('attachLiveVideos writes', () => {
  it('dry run writes nothing and reports what would change', async () => {
    const out = await run([live(1)], [pair(1, 'A')]);
    expect(out.updates).toEqual([]);
    expect(out.summary).toMatchObject({ applied: [], wouldApply: [{ itemId: uuid(1), videoId: vid('A'), channel: 'Taylor Swift' }], refused: [] });
    expect(out.lines.join('\n')).toContain(`would attach video ${vid('A')} (Taylor Swift) to item ${uuid(1)}`);
  });

  it('apply writes exactly embed, sources and updated_at with the guarded update', async () => {
    const rows = [live(1)];
    const before = { ...rows[0] };
    const out = await run(rows, [pair(1, 'A')], { apply: true });
    expect(out.updates).toHaveLength(1);
    expect(Object.keys(out.updates[0].patch).sort()).toEqual(['embed', 'sources', 'updated_at']);
    expect(out.updates[0].filters).toEqual([['id', uuid(1)], ['embed', null], ['retracted_at', null]]);
    expect(rows[0].embed).toEqual({
      provider: 'youtube', videoId: vid('A'), title: good.title, channelId: 'UCqECaJ8Gagnn7YCbPEzWH6g', verifiedAt: NOW.toISOString(),
    });
    expect(rows[0].sources).toEqual([
      ...(before.sources as Row[]),
      expect.objectContaining({ url: `https://www.youtube.com/watch?v=${vid('A')}`, tier: 'official' }),
    ]);
    expect(rows[0].updated_at).toBe(NOW.toISOString());
    for (const key of ['headline', 'observed_on', 'redline_ok', 'expires_at']) expect(rows[0][key]).toEqual(before[key]);
    expect(out.summary.applied).toEqual([{ itemId: uuid(1), videoId: vid('A'), channel: 'Taylor Swift' }]);
    expect(out.lines.join('\n')).toContain(`attached video ${vid('A')} (Taylor Swift) to item ${uuid(1)}`);
  });

  it('does not add a credit when the item already credits that video', async () => {
    const sources = [{ name: 'Taylor Swift', url: `https://youtu.be/${vid('A')}`, tier: 'official' }];
    const out = await run([live(1, { sources })], [pair(1, 'A')], { apply: true });
    expect(Object.keys(out.updates[0].patch).sort()).toEqual(['embed', 'updated_at']);
  });

  it('a refused pair does not block the next', async () => {
    const out = await run([live(1, { redline_ok: false }), live(2)], [pair(1, 'A'), pair(2, 'A')], { apply: true });
    expect(out.summary.refused).toHaveLength(1);
    expect(out.summary.applied).toHaveLength(1);
    expect(out.updates.map((u: { id: unknown }) => u.id)).toEqual([uuid(2)]);
  });

  it('a lost write guard is a refusal, not a failure', async () => {
    const rows = [live(1)];
    const { db } = fakeDb(rows);
    const racing = { ...db, from: (t: string) => ({ select: db.from(t).select, update: () => ({ eq: () => ({ is: () => ({ is: () => ({ select: async () => ({ data: [], error: null }) }) }) }) }) }) };
    const { fetchImpl } = oembed({ [vid('A')]: good });
    const out = await attachLiveVideos(racing as never, [pair(1, 'A')], { apply: true, now: NOW, fetchImpl, curatedIds: () => new Set([vid('Z')]), log: () => {} });
    expect(out.refused[0].reason).toMatch(/nothing written/);
  });

  it('a database error throws', async () => {
    const { db } = fakeDb([live(1)], 'write');
    const { fetchImpl } = oembed({ [vid('A')]: good });
    await expect(attachLiveVideos(db as never, [pair(1, 'A')], { apply: true, now: NOW, fetchImpl, curatedIds: () => new Set([vid('Z')]), log: () => {} })).rejects.toThrow(/boom/);
    const read = fakeDb([live(1)], 'read');
    await expect(attachLiveVideos(read.db as never, [pair(1, 'A')], { now: NOW, fetchImpl, curatedIds: () => new Set([vid('Z')]), log: () => {} })).rejects.toThrow(/boom/);
  });
});

describe('main', () => {
  it('fails clearly on missing env and on bad input before any client or network use', async () => {
    await expect(main([], { env: {} })).rejects.toThrow(/missing env: PAIRS/);
    await expect(main([], { env: { PAIRS: 'nope' } })).rejects.toThrow(/uuid/);
    await expect(main([], { env: { PAIRS: `${uuid(1)}:${vid('A')}` } })).rejects.toThrow(/missing env: SUPABASE_URL/);
    await expect(main(['--x'], { env: {} })).rejects.toThrow(/no arguments/);
  });

  it('runs the dry run by default and applies only when APPLY is exactly true', async () => {
    const rows = [live(1)];
    const { db, updates } = fakeDb(rows);
    const { fetchImpl } = oembed({ [vid('A')]: good });
    const deps = { client: db, fetchImpl, now: NOW, curatedIds: () => new Set([vid('Z')]), log: () => {} };
    const env = { PAIRS: `${uuid(1)}:${vid('A')}` };
    expect((await main([], { ...deps, env })).wouldApply).toHaveLength(1);
    expect((await main([], { ...deps, env: { ...env, APPLY: 'yes' } })).applied).toHaveLength(0);
    expect(updates).toEqual([]);
    expect((await main([], { ...deps, env: { ...env, APPLY: 'true' } })).applied).toHaveLength(1);
  });
});

describe('workflow', () => {
  it('passes video inputs through env only and keeps the headline step', async () => {
    const text = await readFile(new URL('../../.github/workflows/correct-current-item.yml', import.meta.url), 'utf8');
    expect(text).toContain("github.ref == 'refs/heads/main'");
    expect(text).toContain('scripts/news/attach-live-video.mjs');
    expect(text).toContain('scripts/news/correct-current-item.mjs --id');
    const interpolated = text.split('\n').filter((l) => /\$\{\{\s*inputs\./.test(l));
    for (const line of interpolated) expect(line).toMatch(/^\s+([A-Z_]+|group):\s/);
    expect(text.split('\n').filter((l) => /^\s+run:/.test(l) && l.includes('${{'))).toEqual([]);
  });
});
