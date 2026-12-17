// The video store: names, clean-up, and reading a file with ffmpeg.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { reelUrl } from './lib/reel-store.mjs';
import { reelItem } from './lib/reel-test-item.ts';
import { TOOL_ENV_KEYS, contactSheets, inspectReel, mediaTool } from './lib/reel-video.mjs';
import { neededIds, prune } from './store-reel.mjs';

let root: string;
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'store-reel-'));
  mkdirSync(path.join(root, 'social/queue'), { recursive: true });
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

it('names the file after its hash and never takes an address from the item', () => {
  const item = reelItem({ video: { ...reelItem().video, url: 'https://evil.example/x.mp4' } });
  expect(reelUrl(item)).toBe(`https://github.com/JW-Incorporated/swift2/releases/download/social-reels/twelve-worlds-${reelItem().video.sha256.slice(0, 12)}.mp4`);
});

describe('clean-up', () => {
  const old = new Date(Date.now() - 40 * 86_400_000).toISOString();
  const asset = (id: string, createdAt = old) => ({ name: `${id}-${'a'.repeat(12)}.mp4`, createdAt });
  const notFound = () => Object.assign(new Error('x'), { stderr: 'gh: Not Found (HTTP 404)' });
  /** A fake gh. `folders`: "branch:folder" -> file names; a missing one is a 404. */
  function fakeGh(folders: Record<string, string[]>, assets = ['gone', 'on-main', 'on-draft', 'on-feature', 'open-state', 'local'].map((id) => asset(id))) {
    const deleted: string[] = [];
    const gh = vi.fn((args: string[]) => {
      if (args[1] === 'view') return JSON.stringify({ assets });
      if (args[1] === 'delete-asset') return deleted.push(args[3]) && '';
      if (args[0] === 'pr') return JSON.stringify([{ number: 7 }, { number: 8 }, { number: 9 }]);
      if (args[1].endsWith('/branches/social-ledger')) return 'social-ledger';
      const [, folder, ref] = /contents\/(.+)\?ref=(.+)$/.exec(args[1])!;
      const names = folders[`${decodeURIComponent(ref)}:${folder}`];
      if (!names) throw notFound();
      return JSON.stringify(names.map((name) => ({ name })));
    });
    return { gh, deleted };
  }
  const folders = { 'main:social/queue': ['on-main.json'], 'refs/pull/7/head:social/queue': ['on-draft.json'], 'refs/pull/8/head:social/queue': ['on-feature.json'], 'social-ledger:social/reel-state': ['open-state--tiktok.json'], 'main:social/scheduled': ['later-series.json', 'later-series.jpg'] };

  it('deletes nothing when a PR head cannot be found, which is not the same as a PR without a queue', () => {
    const { gh, deleted } = fakeGh(folders);
    const lost = vi.fn((args: string[]) => {
      if (String(args[1]).includes('pull%2F8')) throw Object.assign(new Error('x'), { stderr: 'gh: No commit found for the ref refs/pull/8/head (HTTP 404)' });
      return gh(args);
    });
    expect(() => prune({ gh: lost as never, root, log: () => {} })).toThrow();
    expect(deleted).toEqual([]);
  });
  it('deletes an old video only when no queued, drafted or open piece needs it', () => {
    writeFileSync(path.join(root, 'social/queue/local.json'), '{}');
    const { gh, deleted } = fakeGh(folders);
    expect([...neededIds({ gh: gh as never, root })].sort()).toEqual(['later-series', 'local', 'on-draft', 'on-feature', 'on-main', 'open-state']);
    prune({ gh: gh as never, root, log: () => {} });
    expect(deleted).toEqual([`gone-${'a'.repeat(12)}.mp4`]);
  });
  it('keeps young videos and files that are not ours', () => {
    const { gh, deleted } = fakeGh(folders, [asset('young', new Date().toISOString()), { name: 'notes.mp4', createdAt: old }, asset('undated', '')]);
    prune({ gh: gh as never, root, log: () => {} });
    expect(deleted).toEqual([]);
  });
  it.each([['pr', 'pr'], ['contents', 'contents'], ['branches', 'branches/social-ledger']])('deletes nothing when the %s cannot be read', (_n, part) => {
    const { gh, deleted } = fakeGh(folders);
    const broken = vi.fn((args: string[]) => {
      if (args.slice(0, 2).join(' ').includes(part)) throw Object.assign(new Error('x'), { stderr: part.startsWith('branches') ? 'HTTP 404' : 'HTTP 502' });
      return gh(args);
    });
    expect(() => prune({ gh: broken as never, root, log: () => {} })).toThrow();
    expect(deleted).toEqual([]);
  });
});

const hasFfmpeg = (() => {
  try {
    for (const tool of ['ffmpeg', 'ffprobe']) execFileSync(tool, ['-version'], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
})();

describe.skipIf(!hasFfmpeg)('reading a video', () => {
  function clip(source: string) {
    const file = path.join(root, 'clip.mp4');
    execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', source, '-f', 'lavfi', '-i', 'sine=frequency=300:sample_rate=48000:duration=5', '-ac', '2', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '38', '-pix_fmt', 'yuv420p', '-bf', '0', '-af', 'atrim=start_sample=1024', '-c:a', 'aac', '-movflags', '+faststart', '-use_editlist', '0', file]);
    return file;
  }
  it('makes two sheets of a real clip, and refuses a blank one', async () => {
    const good = clip('testsrc2=size=1080x1920:rate=30:duration=5');
    const { findings, video } = await inspectReel(good, readFileSync(good));
    expect(findings).toEqual([]);
    const sheets = await contactSheets(good, video.durationSec);
    expect(sheets.map((s) => s.subarray(0, 2).toString('hex'))).toEqual(['ffd8', 'ffd8']);
    rmSync(good);
    const blank = clip('color=c=black:size=1080x1920:rate=30:duration=5');
    await expect(contactSheets(blank, 5)).rejects.toThrow(/blank/);
  }, 60_000);

  it('opens local files only', async () => {
    await expect(mediaTool('ffprobe', ['-show_format', 'http://127.0.0.1:9/x.mp4'])).rejects.toThrow(/whitelist/i);
    const list = path.join(root, 'list.m3u8');
    writeFileSync(list, '#EXTM3U\n#EXT-X-TARGETDURATION:5\n#EXTINF:5,\nhttp://127.0.0.1:9/x.ts\n#EXT-X-ENDLIST\n');
    await expect(mediaTool('ffprobe', ['-show_format', list])).rejects.toThrow();
  });
});

it('gives the tools no secret and stops them after a minute', async () => {
  vi.stubEnv('CLAUDE_CODE_OAUTH_TOKEN', 'secret');
  const started = vi.fn((_name: string, _args: string[], _options: { env: object; timeout: number }, done: (e: null, out: object) => void) => done(null, { stdout: '' }));
  vi.resetModules();
  vi.doMock('node:child_process', async (original) => ({ ...(await original<object>()), execFile: started }));
  const fresh = await import('./lib/reel-video.mjs');
  vi.doUnmock('node:child_process');
  await fresh.mediaTool('ffprobe', ['x.mp4']);
  const [, args, options] = started.mock.calls[0];
  expect(args.join(' ')).toContain('-protocol_whitelist file x.mp4');
  expect(options.timeout).toBe(60_000);
  expect(Object.keys(options.env).filter((k) => !TOOL_ENV_KEYS.includes(k))).toEqual([]);
  expect(JSON.stringify(options.env)).not.toContain('secret');
  const source = readFileSync(path.resolve('scripts/social/lib/reel-video.mjs'), 'utf8');
  expect(source.match(/run\(/g)).toHaveLength(1); // every call goes through mediaTool
});
