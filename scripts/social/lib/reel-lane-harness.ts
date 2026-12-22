// Test-only: the reel lane with fake outlets in a temporary folder.
import { afterEach, beforeEach, vi } from 'vitest';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { mergeParams } from './strategy-params.mjs';
import { runReelLane } from './reel-lane.mjs';
import { REEL_BYTES, reelItem } from './reel-test-item.ts';

type Look = { state: string; id?: string; url?: string; reason?: string };
export let root: string;
export let sentTo: string[];
export let adapters: Record<string, ReturnType<typeof outlet>>;

export function outlet(name: string) {
  return {
    missing: vi.fn((): string[] | Promise<string[]> => []),
    find: vi.fn(async (): Promise<Look> => ({ state: 'absent' })),
    prepare: vi.fn(async () => ({ ref: `${name}-upload` })),
    publish: vi.fn(async () => {
      sentTo.push(name);
      return { id: `${name}-1`, url: `https://example.com/${name}` } as { id: string; url: string };
    }),
    settle: vi.fn(async (): Promise<Look> => ({ state: 'unknown', reason: 'no answer' })),
  };
}

export const ON = { SOCIAL_VIDEO_ENABLED: 'true' };
export const params = (max = 1, kinds = ['photo', 'reel']) => mergeParams({ media: { allowedKinds: kinds }, reels: { maxPerPlatformPerDay: max } });
export const dir = (d: string) => path.join(root, 'social', d);
export const names = async (d: string) => (await readdir(dir(d))).sort();
export const read = async (d: string, f: string) => JSON.parse(await readFile(path.join(dir(d), f), 'utf8'));
export const queue = (item = reelItem()) => writeFile(path.join(dir('queue'), `${item.reelId}.json`), JSON.stringify(item));
export const unclear = () => Object.assign(new Error('timed out'), { ambiguous: true });

export type Outcome = { kind: string; file: string; platform: string; error?: string; overdueHours?: number };
// TikTok's start by date is tested on its own (tiktok-rollout.test.ts); here it is always open.
export async function run(options: Record<string, unknown> = {}) {
  const outcomes: Outcome[] = [];
  const queued = await Promise.all((await names('queue')).map(async (f) => ({ full: path.join(dir('queue'), f), data: await read('queue', f) })));
  // The run's own clock stands still at its `now`: a fixed date in the past must not look like a run that took too long.
  const clock = options.now instanceof Date ? () => (options.now as Date).getTime() : undefined;
  await runReelLane({ root, queued, env: ON, params: params(), outcomes, adapters, isFrozen: async () => false, tiktokMay: () => true, log: () => {}, ...(clock ? { clock } : {}), ...options } as never);
  return outcomes;
}
/** Two runs: TikTok has one of its own. */
export const runTwice = async () => [...(await run()), ...(await run())];
export const later = (minutes: number) => ({ now: new Date(Date.now() + minutes * 60_000) });
export const kinds = (outcomes: Outcome[]) => Object.fromEntries(outcomes.map((o) => [o.platform, o.kind]));

/** Call once per test file: a fresh folder and fresh outlets for every test. */
export function useLane() {
  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'reel-lane-'));
    for (const d of ['queue', 'posted', 'failed', 'reel-state']) await mkdir(dir(d), { recursive: true });
    sentTo = [];
    adapters = { instagram: outlet('instagram'), facebook: outlet('facebook'), tiktok: outlet('tiktok') };
    vi.stubGlobal('fetch', vi.fn(async () => new Response(REEL_BYTES)));
  });
  afterEach(async () => {
    vi.unstubAllGlobals();
    await rm(root, { recursive: true, force: true });
  });
}
