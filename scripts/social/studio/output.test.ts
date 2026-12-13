// What leaves the studio, and what must not: files, pages, waits.
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { rename, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseArgs } from './args.mjs';
import { auditFilms, auditText, originalImageUrl } from './audit.mjs';
import { SAFE } from './camera.mjs';
import { fittingBitrate, validateReel } from './encode.mjs';
import { deadline, patiently, toolbox, within } from './limits.mjs';
import { openOutput, outputName } from './output.mjs';
import { installPageKit } from './page-kit.mjs';
import { sceneFor } from './scenes.mjs';
import { ERA_LABELS } from './vocabulary.mjs';
import { arrivalFault, expectedTitle, pageFault, photoFault } from './page-check.mjs';
import { checkedArchive, filmKey, inTurn, openBrowser, renderReel } from './render-reel.mjs';
import { watchFrames } from './watch.mjs';

const folders: string[] = [];
const folder = () => {
  folders.push(mkdtempSync(path.join(os.tmpdir(), 'studio-test-')));
  return folders.at(-1)!;
};
afterEach(async () => {
  for (const dir of folders.splice(0)) await rm(dir, { recursive: true, force: true });
});

describe('output', () => {
  const layout = { moovFirst: true, hasEditList: false };
  const video = {
    codec_type: 'video',
    codec_name: 'h264',
    pix_fmt: 'yuv420p',
    width: 1080,
    height: 1920,
    r_frame_rate: '30/1',
    avg_frame_rate: '30/1',
  };
  const audio = { codec_type: 'audio', codec_name: 'aac', channels: 2 };
  const format = { format_name: 'mov,mp4', duration: '16.0' };

  it('wants the library bounds plus one stereo AAC track', () => {
    expect(validateReel({ streams: [video, audio], format }, { bytes: 5e6, layout })).toEqual([]);
    expect(validateReel({ streams: [video], format }, { bytes: 5e6, layout })).toEqual([
      'a reel carries exactly one stereo AAC track',
    ]);
    expect(validateReel({ streams: [video, audio], format }, { bytes: 9e6, layout })[0]).toMatch(
      /over the/,
    );
  });

  it('spends the size cap without passing it', () => {
    for (const seconds of [12, 16, 20])
      expect(((fittingBitrate(seconds) + 192_000) * seconds) / 8).toBeLessThan(
        8 * 1024 * 1024 * 0.96,
      );
  });

  it('names a film after its options', () => {
    expect(filmKey({ scene: 'era-hero', era: 'red' })).not.toBe(
      filmKey({ scene: 'era-hero', era: 'lover' }),
    );
  });
});

describe('arguments', () => {
  const base = ['--reel', 'a.json', '--out-dir', 'x'];
  it('reads them, with no cache and our own site by default', () => {
    expect(parseArgs(base)).toMatchObject({
      cacheDir: undefined,
      refilm: [],
      workers: 2,
      proof: 0,
      baseUrl: 'https://www.longlivets.com',
    });
    expect(parseArgs([...base, '--base-url', 'http://localhost:3000/x']).baseUrl).toBe(
      'http://localhost:3000',
    );
  });

  it.each([
    [['--reel', 'a.json'], /required/],
    [[...base, '--work-dir', 'y'], /unknown flag/],
    [[...base, '--refilm', 'all'], /--cache-dir/],
    [[...base, '--workers', '40'], /1 to 4/],
    [[...base, '--proof', 'NaN'], /whole number/],
    [[...base, '--base-url', 'https://longlivets.evil.test'], /films https/],
  ])('refuses %j', (argv, why) => {
    expect(() => parseArgs(argv)).toThrow(why);
  });
});

describe('finished files', () => {
  const write = (out: { staged: (s: string) => string }, suffixes: string[]) =>
    suffixes.forEach((s) => writeFileSync(out.staged(s), 'new'));
  const all = ['.mp4', '-master.mp4', '.jpg'];

  it('clears the last run first, and shows nothing until all are published', async () => {
    const dir = folder();
    for (const s of all) writeFileSync(path.join(dir, `r${s}`), 'old');
    writeFileSync(path.join(dir, 'r-v2.mp4'), 'another reel');
    const out = await openOutput(dir, 'r');
    write(out, all);
    expect(readdirSync(dir).filter((f) => !f.startsWith('.'))).toEqual(['r-v2.mp4']);
    await out.publish();
    await out.close();
    expect(readdirSync(dir).sort()).toEqual(['r-master.mp4', 'r-v2.mp4', 'r.jpg', 'r.mp4']);
  });

  it('publishes none when one is missing or cannot be moved', async () => {
    const dir = folder();
    const short = await openOutput(dir, 'r');
    write(short, ['.mp4', '.jpg']);
    await expect(short.publish()).rejects.toThrow(/no r-master.mp4/);
    await short.close();
    let moves = 0;
    const broken = await openOutput(dir, 'r', {
      move: async (from: string, to: string) => {
        if (++moves === 3) throw new Error('disk full');
        await rename(from, to);
      },
    });
    write(broken, all);
    await expect(broken.publish()).rejects.toThrow(/disk full/);
    await broken.close();
    expect(readdirSync(dir)).toEqual([]);
  });

  it('leaves nothing that looks finished when the timeline is refused', async () => {
    const dir = folder();
    writeFileSync(path.join(dir, 'bad.mp4'), 'old');
    const reelFile = path.join(folder(), 'bad.json');
    writeFileSync(reelFile, '{"id":"bad"}');
    await expect(
      renderReel({ ...parseArgs(['--reel', reelFile, '--out-dir', dir]) }),
    ).rejects.toThrow(/refused/);
    expect(readdirSync(dir)).toEqual([]);
  });

  it('takes no path as a name', () => {
    expect(outputName('the-snake-v2', 'the-snake')).toBe('the-snake-v2');
    expect(() => outputName('../x', 'a')).toThrow(/cannot name/);
    expect(() => outputName(undefined, 7)).toThrow(/cannot name/);
  });
});

describe('watching the whole video', () => {
  const size = 54 * 96;
  const noisy = (n: number) => Uint8Array.from({ length: size }, (_, i) => (i * 37 + n * 5) % 256);
  const flat = () => new Uint8Array(size).fill(20);
  const video = (frame: (n: number) => Uint8Array, frames = 120) =>
    watchFrames(Buffer.concat(Array.from({ length: frames }, (_, n) => frame(n))), {
      fps: 30,
      frames: 120,
    });

  it('passes a moving picture, a short black and a deliberate hold', () => {
    expect(video(noisy)).toEqual([]);
    expect(video((n) => (n >= 40 && n < 48 ? flat() : noisy(n)))).toEqual([]);
    expect(video((n) => noisy(n >= 30 && n < 60 ? 30 : n))).toEqual([]);
  });

  it('finds a blank or a frozen stretch anywhere, the very end included', () => {
    expect(video((n) => (n >= 70 && n < 85 ? flat() : noisy(n)))[0]).toMatch(
      /blank for 0.5 s from 2.3 s/,
    );
    expect(video((n) => noisy(Math.min(n, 70)))[0]).toMatch(/still for 1.7 s/);
    expect(video(noisy, 100)[0]).toMatch(/has 100 frames, the cut has 120/);
  });
});

describe('the page that was asked for', () => {
  const stories = new Map([['vault-red-a', { title: 'A  story' }]]);
  it('knows the title of every page it can ask for', () => {
    expect(expectedTitle('/?era=ttpd', stories)).toBe('The Tortured Poets Department — Long Live');
    expect(expectedTitle('/?lens=fashion', stories)).toBe('The Runway — Long Live');
    expect(expectedTitle('/?item=vault-red-a', stories)).toBe('A story — Long Live');
    expect(expectedTitle('/gallery', stories)).toBeNull();
    expect(() => expectedTitle('/?item=gone', stories)).toThrow(/no story/);
  });

  it('refuses an error, a not-found page, and the home page served in its place', () => {
    const expected = 'Red — Long Live';
    expect(pageFault({ status: 200, title: expected, expected })).toBeNull();
    expect(pageFault({ status: 503, title: expected, expected })).toMatch(/answered 503/);
    expect(pageFault({ status: undefined, title: expected, expected })).toMatch(/nothing/);
    expect(pageFault({ status: 200, title: 'Page not found — Long Live', expected: null })).toMatch(
      /error page/,
    );
    expect(pageFault({ status: 200, title: 'Long Live — a time machine', expected })).toMatch(
      /wanted "Red/,
    );
    expect(pageFault({ status: 200, title: 'Lover — Long Live', expected })).toMatch(/wanted "Red/);
    // The site cuts a long headline in its title; a short piece of one still proves nothing.
    const long = `${'A headline that runs on '.repeat(6).trim()} — Long Live`;
    expect(pageFault({ status: 200, title: `${long.slice(0, 109)}… — Long Live`, expected: long })).toBeNull();
    expect(pageFault({ status: 200, title: 'A headline… — Long Live', expected: long })).toMatch(/wanted/);
  });
});

describe('what is really on the page', () => {
  afterEach(() => vi.unstubAllGlobals());
  const photo = (top: number, extra = {}) => ({
    getBoundingClientRect: () => ({ top, bottom: top + 300, width: 400, height: 300 }),
    complete: true,
    naturalWidth: 1200,
    src: `photo-${top}`,
    ...extra,
  });
  const page = (document: object) => {
    vi.stubGlobal('document', document);
    vi.stubGlobal('innerHeight', 768);
    vi.stubGlobal('getComputedStyle', () => ({ visibility: 'visible' }));
  };

  it('wants the picture in the middle of the screen to have pixels', () => {
    const shows = (...photos: object[]) => {
      page({ querySelectorAll: () => photos });
      return photoFault('img');
    };
    expect(shows(photo(200))).toBeNull();
    expect(shows(photo(4000, { naturalWidth: 0 }), photo(200))).toBeNull();
    expect(shows(photo(4000), photo(200, { naturalWidth: 0 }))).toEqual({ src: 'photo-200' });
    const dead = { src: 'photo-200' };
    expect(shows(photo(200, { naturalWidth: 1 }))).toEqual(dead);
    expect(shows(photo(200, { complete: false }))).toEqual(dead);
    expect(shows()).toMatch(/no photo/);
  });

  it('reads the words a viewer can see, not those behind an open page', () => {
    const parent = { checkVisibility: () => true };
    const inside = { checkVisibility: () => true };
    const dialog = { contains: (el: object) => el === inside };
    const at = (node: object) => ({
      left: 0,
      right: 100,
      width: 100,
      height: 20,
      ...(node as { box: object }).box,
    });
    const nodes = [
      { data: 'behind the page', parentElement: parent, box: { top: 10, bottom: 30 } },
      { data: 'on the page', parentElement: inside, box: { top: 10, bottom: 30 } },
      { data: 'beside the page', parentElement: parent, box: { top: 500, bottom: 520 } },
      { data: 'below the fold', parentElement: parent, box: { top: 900, bottom: 920 } },
    ];
    let next = -1;
    let picked: object;
    page({
      body: {},
      images: [],
      querySelectorAll: () => [],
      createRange: () => ({
        selectNodeContents: (node: object) => (picked = node),
        getBoundingClientRect: () => at(picked),
      }),
      createTreeWalker: () => ({
        nextNode: () => ++next < nodes.length,
        get currentNode() {
          return nodes[next];
        },
      }),
      elementFromPoint: (_x: number, y: number) => ({ closest: () => (y < 100 ? dialog : null) }),
    });
    const view = {} as { studio: { onScreen: () => { text: string } } };
    vi.stubGlobal('innerWidth', 432);
    vi.stubGlobal('NodeFilter', { SHOW_TEXT: 4 });
    vi.stubGlobal('Element', { prototype: {} });
    vi.stubGlobal('window', view);
    installPageKit();
    expect(view.studio.onScreen().text).toBe('on the page · beside the page');
  });

  it('cuts a date line down to its date, whatever the era, and leaves other words alone', () => {
    const line = (...texts: string[]) => ({
      childNodes: texts.map((data) => ({ nodeType: 3, data })),
    });
    const said = (el: { childNodes: { data: string }[] }) =>
      el.childNodes.map((n) => n.data).join('');
    const lines = [
      line('1989', ' · ', 'August 21, 2017'),
      line('The Tortured Poets Department · April 2024'),
      line('1989', ' won Album of the Year'),
      line('By · Theo 2017'),
    ];
    const owner = { prototype: {} };
    page({ querySelectorAll: () => lines, body: {} });
    vi.stubGlobal('Element', owner);
    vi.stubGlobal(
      'MutationObserver',
      class {
        observe() {}
      },
    );
    const view = {} as { studio: { redated: number; dateOnly: (n: readonly string[]) => void } };
    vi.stubGlobal('window', view);
    installPageKit();
    const { studio } = view;
    studio.dateOnly(ERA_LABELS);
    expect(lines.map(said)).toEqual([
      'August 21, 2017',
      'April 2024',
      '1989 won Album of the Year',
      'By · Theo 2017',
    ]);
    expect(studio.redated).toBe(2);
    for (const scene of ['story-page', 'story-open', 'story-card', 'decode'])
      for (const crossEra of [undefined, 'The archive files it elsewhere.'])
        expect(
          sceneFor({ scene, era: 'red', item: 'vault-1989-a', clue: 'clue-a', crossEra }).dateOnly,
        ).toBe(Boolean(crossEra));
  });

  it('wants a film that moves to end where it was going', () => {
    page({
      querySelector: () => ({ textContent: 'A  story' }),
      getElementById: (id: string) => (id === 'll-era-heading-red' ? photo(100) : photo(9000)),
    });
    expect(arrivalFault({ heading: 'A story' })).toBeNull();
    expect(arrivalFault({ heading: 'Another' })).toMatch(/ended on "A story"/);
    expect(arrivalFault({ era: 'red' })).toBeNull();
    expect(arrivalFault({ era: 'lover' })).toMatch(/did not end on the lover era/);
  });
});

describe('waits', () => {
  it('ends a wait and stops the work', async () => {
    const stop = vi.fn();
    await expect(within(10, 'filming', new Promise(() => {}), stop)).rejects.toThrow(
      /filming took longer/,
    );
    expect(stop).toHaveBeenCalledOnce();
    await expect(within(1000, 'x', Promise.resolve(7), stop)).resolves.toBe(7);
  });

  it("kills a program at its own limit or the render's, whichever is nearer", async () => {
    let now = 0;
    const clock = deadline(1000, () => now);
    const exec = vi.fn(async () => ({ code: 0, stdout: '{}', stderr: '' }));
    now = 400;
    await toolbox(clock, exec).ffmpeg([]);
    expect(exec).toHaveBeenCalledWith('ffmpeg', expect.any(Array), { timeoutMs: 600 });
    now = 1000;
    await expect(toolbox(clock, exec).ffmpeg([])).rejects.toThrow(/render took longer/);
  });

  it('asks again after a dropped connection or a busy server, then gives up', async () => {
    const answer = (status: number, headers = {}) => ({
      status: () => status,
      headers: () => headers,
    });
    const waits: number[] = [];
    const wait = async (ms: number) => void waits.push(ms);
    const ask = vi
      .fn()
      .mockRejectedValueOnce(new Error('socket hang up'))
      .mockResolvedValueOnce(answer(429, { 'retry-after': '7' }))
      .mockResolvedValue(answer(200));
    expect((await patiently(ask, wait)).status()).toBe(200);
    expect(waits).toEqual([1000, 7000]);
    expect((await patiently(async () => answer(404), wait)).status()).toBe(404);
    expect((await patiently(async () => answer(503), wait)).status()).toBe(503);
    const dead = vi.fn().mockRejectedValue(new Error('gone'));
    await expect(patiently(dead, wait)).rejects.toThrow('gone');
    expect(dead).toHaveBeenCalledTimes(5);
  });

  it('says which program is missing or failed', async () => {
    const tools = (code: number) =>
      toolbox(deadline(1000), async () => ({ code, stdout: '', stderr: 'why' }));
    await expect(tools(127).ready()).rejects.toThrow(/ffmpeg is not installed/);
    await expect(tools(1).ffmpeg([])).rejects.toThrow(/ffmpeg failed \(1\): why/);
  });

  it('starts no new scene after one has failed, and waits for the other crew', async () => {
    const log: string[] = [];
    const job =
      (name: string, ms: number, fail = false) =>
      async () => {
        await new Promise((done) => setTimeout(done, ms));
        if (fail) throw new Error(name);
        log.push(name);
      };
    await expect(
      inTurn([job('bad', 5, true), job('slow', 30), job('never', 1)], 2),
    ).rejects.toThrow('bad');
    expect(log).toEqual(['slow']);
  });
});

describe('the check before filming', () => {
  it('asks the live archive too: a story pulled or downgraded since the checkout is refused', async () => {
    const id = 'vault-red-a-story';
    const story = {
      id,
      eraId: 'red',
      title: 'A day',
      summary: '',
      date: '2012-10-22',
      sources: [{ name: 'Billboard', url: 'https://www.billboard.com/x' }],
    };
    const books = (s: object) => ({
      stories: new Map([[id, s]]),
      theories: [],
      clues: new Map(),
      trails: new Map(),
      dots: new Map(),
      looks: new Map(),
    });
    const reel = {
      id: 'r',
      title: 'A reel',
      track: 'glasshouse',
      scenes: {
        one: { scene: 'story-card', era: 'red', item: id },
        two: { scene: 'era-tile', era: 'red' },
      },
      shots: [
        { scene: 'one', at: 0, len: 16 },
        { scene: 'two', at: 16, len: 16 },
      ],
      text: [{ at: 0, len: 4, lines: ['her *story*'] }],
      poster: { beat: 1 },
    };
    const run = (live: object) =>
      checkedArchive(reel, {
        baseUrl: 'https://www.longlivets.com',
        load: async () => books(story),
        loadLive: async () => live,
      });
    await expect(run({ stories: new Map([[id, story]]), theories: [] })).resolves.toBeTruthy();
    await expect(run({ stories: new Map(), theories: [] })).rejects.toThrow(/not in the archive/);
    await expect(
      run({ stories: new Map([[id, { ...story, confidence: 'plausible' }]]), theories: [] }),
    ).rejects.toThrow(/not confirmed/);
  });
});

describe('content gate', () => {
  const seen = (look: Record<string, unknown>) => ({
    a: {
      fps: 60,
      frames: 240,
      marks: {},
      spots: {},
      audit: [{ at: 1, text: '', images: [], items: [], ...look }],
    },
  });

  it('stops unsettled stories, off-limits topics and refused photos, in the used seconds only', () => {
    const used = { a: [[0, 2]] };
    expect(auditFilms(used, seen({ text: 'A quiet day' }))).toEqual([]);
    expect(auditFilms(used, seen({ text: 'Fan theory (unconfirmed)' }))[0]).toMatch(
      /unsettled story/,
    );
    expect(auditFilms(used, seen({ text: 'the lawsuit' }))[0]).toMatch(/legal dispute/);
    expect(
      auditFilms(
        used,
        seen({ images: ['/_next/image?url=https%3A%2F%2Fwww.tmz.com%2Fa.jpg&w=640'] }),
      )[0],
    ).toMatch(/refused outlet/);
    expect(auditFilms({ a: [[3, 4]] }, seen({ text: 'unconfirmed' }))).toEqual([]);
  });

  it('finds the picture behind a Next image address', () => {
    expect(originalImageUrl('/_next/image?url=%2Fa.png&w=1')).toBe(
      'https://www.longlivets.com/a.png',
    );
  });

  it('stops words that are too many, too small, too brief or outside the safe area', () => {
    const check = (item: Record<string, unknown>) =>
      auditText(
        { text: [{ at: 0, len: 4, lines: ['a clue'], ...item }] },
        { perBeat: 0.5, safe: SAFE },
      );
    expect(check({})).toEqual([]);
    expect(check({ lines: ['one two three four five six seven eight nine'] })[0]).toMatch(
      /9 words/,
    );
    expect(check({ size: 40 })[0]).toMatch(/64 at least/);
    expect(check({ y: 1450 })[0]).toMatch(/outside the safe/);
    expect(check({ len: 0.5 })[0]).toMatch(/whole for only/);
  });
});

describe('openBrowser', () => {
  it('tries once more, then says what is wrong', async () => {
    let tries = 0;
    const late = async () => {
      tries += 1;
      if (tries === 1) throw new Error('Timeout');
      return 'a browser';
    };
    expect(await openBrowser(late as never)).toBe('a browser');
    const never = async () => {
      throw new Error('Timeout 60000ms exceeded.\nCall log: ...');
    };
    await expect(openBrowser(never as never)).rejects.toThrow(
      /^the browser did not start, tried twice\..*Timeout 60000ms exceeded\.$/,
    );
  });
});
