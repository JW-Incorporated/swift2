// A daily run meets slow servers and dead photos; it retries, then names what failed.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadPublished } from './archive.mjs';
import { deadPhoto } from './page-check.mjs';
import { LIMITS } from './limits.mjs';
import { shownCard } from './scenes/kit.mjs';
import { STAGE_CSS, cacheNetwork, ownPhoto } from './stage.mjs';

const folders: string[] = [];
afterEach(async () => {
  for (const dir of folders.splice(0)) await rm(dir, { recursive: true, force: true });
});

const VERSION = 'a'.repeat(64);
const site = (failures: number) => {
  let left = failures;
  return vi.fn(async (url: URL) => {
    if (left-- > 0) {
      if (left % 2) throw new Error('socket hang up');
      return new Response('', { status: 503 });
    }
    const name = url.pathname;
    if (name.endsWith('current.json')) return Response.json({ bundleVersion: VERSION });
    return Response.json(name.endsWith('theories.json') ? [] : { items: [{ id: name }] });
  });
};

describe('the live check', () => {
  it('asks again after a dropped connection or a busy site, then gives up', async () => {
    const wait = vi.fn(async () => {});
    const live = await loadPublished('https://www.longlivets.com', { fetchImpl: site(3), wait });
    expect(live.stories.size).toBe(12);
    expect(wait).toHaveBeenCalledTimes(3);
    await expect(
      loadPublished('https://www.longlivets.com', { fetchImpl: site(99), wait }),
    ).rejects.toThrow(/503|hang up/);
    const gone = vi.fn(async () => new Response('', { status: 404 }));
    await expect(
      loadPublished('https://www.longlivets.com', { fetchImpl: gone, wait }),
    ).rejects.toThrow('answered 404 for current.json');
    expect(gone).toHaveBeenCalledTimes(1);
  });
});

it('names a story that has no card, instead of waiting for it', async () => {
  const page = (found: boolean) => ({
    locator: () => ({
      waitFor: async () => {
        if (!found) throw new Error('timeout');
      },
    }),
  });
  await expect(shownCard(page(true), 'vault-red-a')).resolves.toBeTruthy();
  await expect(shownCard(page(false), 'vault-red-a')).rejects.toThrow('vault-red-a has no card');
});

it('keeps the daily era secret off camera, by the name the site gives it', () => {
  const card = readFileSync('packages/ui/src/reader/era/EraSecretCard.tsx', 'utf8');
  expect(card).toContain('aria-label={`Era secret');
  expect(STAGE_CSS).toContain('[aria-label^="Era secret"]');
});

describe('a photo', () => {
  const url = 'https://cdn.example.com/a.jpg';
  const ask = async (kind: string, fetch: () => Promise<object>) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'studio-test-'));
    folders.push(dir);
    let handler: (route: object) => Promise<void> = async () => {};
    const lost = new Map<string, string>();
    await cacheNetwork(
      { route: async (_: RegExp, run: typeof handler) => void (handler = run) },
      dir,
      {
        lost,
        wait: async () => {},
      },
    );
    const route = {
      request: () => ({ method: () => 'GET', url: () => url, resourceType: () => kind }),
      fetch: vi.fn(fetch),
      fulfill: vi.fn(async () => {}),
      abort: vi.fn(async () => {}),
      continue: vi.fn(async () => {}),
    };
    await handler(route);
    return { route, lost };
  };
  const answer = (status: number) => ({
    ok: () => status === 200,
    status: () => status,
    headers: () => ({}),
    body: async () => Buffer.from('x'),
  });

  it('gets its own time limit and one more try', async () => {
    let first = true;
    const { route, lost } = await ask('image', async () => {
      if (!first) return answer(200);
      first = false;
      throw new Error('timeout');
    });
    expect(route.fetch).toHaveBeenCalledTimes(2);
    expect(route.fetch).toHaveBeenCalledWith({ timeout: LIMITS.photo });
    expect(route.fulfill).toHaveBeenCalledTimes(1);
    expect(lost.size).toBe(0);
  });

  it('that stays dead is named, with its story and the reason', async () => {
    const dead = await ask('image', async () => {
      throw new Error('Timeout 12000ms exceeded\nlog');
    });
    expect(dead.route.fetch).toHaveBeenCalledTimes(2);
    expect(dead.route.abort).toHaveBeenCalled();
    expect(deadPhoto(url, { lost: dead.lost, item: 'vault-red-a' })).toBe(
      `photo did not load in vault-red-a: ${url} (Timeout 12000ms exceeded)`,
    );
    const gone = await ask('image', async () => answer(404));
    expect(gone.route.continue).not.toHaveBeenCalled();
    expect(gone.lost.get(url)).toBe('it answered 404');
    expect(
      deadPhoto(`https://www.longlivets.com/_next/image?url=${encodeURIComponent(url)}&w=640`),
    ).toBe(`photo did not load: ${url}`);
  });

  it('is not what a script or a page is: those get five tries', async () => {
    const { route } = await ask('script', async () => {
      throw new Error('gone');
    });
    expect(route.fetch).toHaveBeenCalledTimes(5);
  });
});

describe('a photo of our own library', () => {
  const site = 'https://www.longlivets.com';
  const mediaPath = '/social/library/photos/site-test.jpg';
  // The sha256 of the bytes "our photo", fixed here so no checkout or LFS pointer can stand in for it.
  const library = { photos: [{ id: 'site-test', mediaPath, sha256: 'a7696a409b31c5da946b24a07815ff629dab6426056c3285f1572e30744d5702' }] };
  const checkout = () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'studio-own-'));
    folders.push(dir);
    mkdirSync(path.join(dir, 'social/library/photos'), { recursive: true });
    writeFileSync(path.join(dir, mediaPath), 'our photo');
    return pathToFileURL(`${dir}/`);
  };

  it('is read from this checkout when it holds the bytes the library lists', async () => {
    expect(String(await ownPhoto(`${site}${mediaPath}`, library, checkout()))).toBe('our photo');
  });

  it('is left to the site when the bytes differ, the library has no such photo, it is not one, or it is not ours', async () => {
    const root = checkout();
    writeFileSync(new URL(`.${mediaPath}`, root), 'version https://git-lfs.github.com/spec/v1');
    expect(await ownPhoto(`${site}${mediaPath}`, library, root)).toBeNull();
    expect(await ownPhoto(`${site}/social/library/photos/none.jpg`, library, checkout())).toBeNull();
    expect(await ownPhoto(`${site}/_next/static/a.jpg`, library, checkout())).toBeNull();
    expect(await ownPhoto(`https://upload.wikimedia.org${mediaPath}`, library, checkout())).toBeNull();
  });

  it('is what the stage serves in place of the site, without asking it', async () => {
    let handler: (route: object) => Promise<void> = async () => {};
    const root = checkout();
    const dir = mkdtempSync(path.join(os.tmpdir(), 'studio-test-'));
    folders.push(dir);
    await cacheNetwork({ route: async (_: RegExp, run: typeof handler) => void (handler = run) }, dir, {
      own: (url: string) => ownPhoto(url, library, root),
    });
    const route = {
      request: () => ({ method: () => 'GET', url: () => `${site}${mediaPath}`, resourceType: () => 'image' }),
      fetch: vi.fn(),
      fulfill: vi.fn(async () => {}),
      abort: vi.fn(async () => {}),
    };
    await handler(route);
    expect(route.fetch).not.toHaveBeenCalled();
    expect(route.fulfill).toHaveBeenCalledWith({ status: 200, headers: { 'content-type': 'image/jpeg' }, body: Buffer.from('our photo') });
  });
});
