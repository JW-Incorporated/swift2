// render-site-video.mjs (#7318, slice 2): the no-op rule, the index writes and
// the CLI inputs. The browser and ffmpeg halves are proven by a real render;
// the pure parts are in lib/video-render.test.ts.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadVideoLibrary, validateVideoLibrary } from './lib/video-library.mjs';
import { ITEM_ID_RE, POSTER_SIZE, buildEntry, videoIdFor } from './lib/video-render.mjs';
import { parseArgs, resolveItemIds, run } from './render-site-video.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const ITEM = 'vault-tloas-back-on-the-cma-stage';
const probe = {
  streams: [{ codec_type: 'video', codec_name: 'h264', pix_fmt: 'yuv420p', width: 720, height: 1280, r_frame_rate: '30/1', avg_frame_rate: '30/1' }],
  format: { format_name: 'mov,mp4,m4a,3gp,3g2,mj2', duration: '8.366667' },
};
const entryOf = (itemId = ITEM) =>
  buildEntry({ itemId, title: 'Back on the CMA stage', probe, bytes: 2_400_000, sha256: 'b'.repeat(64), poster: { ...POSTER_SIZE }, renderedAt: '2026-12-02T18:00:00.000Z' });

describe('run', () => {
  const sandbox = (videos: unknown[]) => {
    const dir = mkdtempSync(path.join(tmpdir(), 'render-site-video-'));
    const indexFile = path.join(dir, 'videos.json');
    writeFileSync(indexFile, `${JSON.stringify({ version: 1, policy: 'p', videos }, null, 2)}\n`);
    return { dir, indexFile, index: () => JSON.parse(readFileSync(indexFile, 'utf8')) };
  };
  const base = { outDir: 'unused', baseUrl: 'https://example.test', log: () => {} };

  it('is a no-op for an item that already has a video at this renderer version', async () => {
    const box = sandbox([entryOf()]);
    try {
      const calls: string[] = [];
      const before = readFileSync(box.indexFile, 'utf8');
      const result = await run({ ...base, ids: [ITEM], indexFile: box.indexFile, render: async (id: string) => (calls.push(id), entryOf(id)) });
      expect(result).toEqual({ rendered: [], skipped: [ITEM], failed: [] });
      expect(calls).toEqual([]);
      expect(readFileSync(box.indexFile, 'utf8')).toBe(before);
    } finally {
      rmSync(box.dir, { recursive: true, force: true });
    }
  });

  it('--force re-renders it and replaces the entry in place', async () => {
    const box = sandbox([entryOf()]);
    try {
      const result = await run({ ...base, ids: [ITEM], indexFile: box.indexFile, force: true, render: async (id: string) => ({ ...entryOf(id), bytes: 1_000_000 }) });
      expect(result.rendered).toEqual([videoIdFor(ITEM)]);
      expect(box.index().videos).toHaveLength(1);
      expect(box.index().videos[0].bytes).toBe(1_000_000);
      expect(box.index().policy).toBe('p');
    } finally {
      rmSync(box.dir, { recursive: true, force: true });
    }
  });

  it('adds a new item, keeps going past a failed one, and reports it', async () => {
    const box = sandbox([]);
    try {
      const lines: string[] = [];
      const result = await run({
        ...base,
        ids: ['vault-bad-item', 'vault-new-item'],
        indexFile: box.indexFile,
        log: (line: string) => lines.push(line),
        render: async (id: string) => {
          if (id === 'vault-bad-item') throw new Error('rendered video is outside the bounds: codec is hevc, must be h264');
          return entryOf(id);
        },
      });
      expect(result).toEqual({ rendered: [videoIdFor('vault-new-item')], skipped: [], failed: ['vault-bad-item'] });
      expect(lines.join('\n')).toContain('vault-bad-item: rendered video is outside the bounds: codec is hevc, must be h264');
      expect(validateVideoLibrary(box.index().videos)).toEqual([]);
      expect(box.index().videos.map((v: { itemId: string }) => v.itemId)).toEqual(['vault-new-item']);
    } finally {
      rmSync(box.dir, { recursive: true, force: true });
    }
  });

  it('a trial render (not into the library) leaves the index alone', async () => {
    const box = sandbox([]);
    try {
      const result = await run({ ...base, ids: [ITEM], indexFile: box.indexFile, toLibrary: false, render: async (id: string) => entryOf(id) });
      expect(result.rendered).toHaveLength(1);
      expect(box.index().videos).toEqual([]);
    } finally {
      rmSync(box.dir, { recursive: true, force: true });
    }
  });
});

describe('the CLI inputs', () => {
  it('parseArgs keeps an empty --items value (the workflow passes one on a scheduled run)', () => {
    expect(parseArgs(['--items', '', '--newest', '3', '--force'])).toEqual({ items: '', newest: '3', force: true });
  });

  it('resolveItemIds: explicit ids win, a bad id throws, --newest reads the latest new-on-site feed', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'render-site-video-root-'));
    try {
      expect(await resolveItemIds({ items: 'vault-a-item,vault-b-item', newest: '3' }, [], root)).toEqual(['vault-a-item', 'vault-b-item']);
      await expect(resolveItemIds({ items: 'vault-a-item;id' }, [], root)).rejects.toThrow(/rejected/);
      expect(await resolveItemIds({ items: '' }, [], root)).toEqual([]);
      expect(await resolveItemIds({ items: '', newest: '3' }, [], root)).toEqual([]);
      await expect(resolveItemIds({ items: '', newest: '0' }, [], root)).rejects.toThrow(/--newest/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
    const picked = await resolveItemIds({ items: '', newest: '3' }, []);
    expect(picked.length).toBeLessThanOrEqual(3);
    for (const id of picked) expect(ITEM_ID_RE.test(id)).toBe(true);
  });
});

describe('the committed video library', () => {
  it('holds only renderer-made entries: valid, and each id derives from its item and renderer version', () => {
    const videos = loadVideoLibrary(ROOT);
    expect(validateVideoLibrary(videos)).toEqual([]);
    for (const video of videos) expect(video.id).toBe(videoIdFor(video.itemId, video.rendererVersion));
  });
});
