// What a page of the studio loads: each load has an end, a name when it fails, and a second try when that may help.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { deadPhotoError } from './film.mjs';
import {
  LoadError,
  decoded,
  fontsOf,
  loadFaces,
  mayPass,
  onceMore,
  picturesOf,
  settled,
  siteFonts,
} from './loads.mjs';

type Loose = ReturnType<typeof JSON.parse>;
const network = () =>
  Object.assign(new Error('A network error occurred.'), { name: 'NetworkError' });
const face = (family: string, { fails = false, status = 'loaded' } = {}) => ({
  family,
  weight: '900',
  style: 'normal',
  status,
  load: vi.fn(async () => {
    if (fails) throw network();
  }),
});
/** A page that runs what it is given here, against this document. */
const pageWith = (document: object, more: object = {}): Loose => {
  vi.stubGlobal('document', document);
  for (const [name, value] of Object.entries(more)) vi.stubGlobal(name, value);
  return { evaluate: async (run: (arg: unknown) => unknown, arg: unknown) => run(arg) };
};
const never = () => new Promise(() => {});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('fonts', () => {
  it('asks only for its own: the stand-ins of the site are not on a runner and can never load', async () => {
    const standIn = face('Inter Fallback', { fails: true });
    const own = face('"Display"');
    await expect(
      fontsOf(pageWith({ fonts: [standIn, own] }), ['Display']),
    ).resolves.toBeUndefined();
    expect(standIn.load).not.toHaveBeenCalled();
    expect(own.load).toHaveBeenCalledTimes(1);
  });

  it('names the one that failed, or is not there', async () => {
    const page = pageWith({ fonts: [face('Display', { fails: true })] });
    await expect(fontsOf(page, ['Display', 'Plain'])).rejects.toThrow(
      'font "Plain" is not on the page; font "Display" 900 normal did not load: A network error occurred.',
    );
    await expect(fontsOf(page, ['Display'])).rejects.toBeInstanceOf(LoadError);
    expect(await loadFaces(['Display'])).toHaveLength(1);
  });

  it('does not wait for ever, and names what it waited for', async () => {
    const slow = { ...face('Display', { status: 'loading' }), load: never };
    await expect(fontsOf(pageWith({ fonts: [slow] }), ['Display'], { ms: 20 })).rejects.toThrow(
      /did not load in 0 s: font Display 900 normal/,
    );
  });

  it('of the site: one that ended in an error is named, a stand-in is not', async () => {
    const fonts = (...faces: object[]) => Object.assign(faces, { ready: Promise.resolve() });
    await expect(
      siteFonts(
        pageWith({ fonts: fonts(face('Inter'), face('Inter Fallback', { status: 'error' })) }),
      ),
    ).resolves.toBeUndefined();
    await expect(
      siteFonts(pageWith({ fonts: fonts(face('Inter', { status: 'error' })) })),
    ).rejects.toThrow('did not load: font Inter 900 normal');
  });
});

describe('photos', () => {
  const photo = (src: string, more = {}) => ({
    src,
    currentSrc: '',
    complete: true,
    naturalWidth: 900,
    addEventListener: () => {},
    ...more,
  });

  it('gives the width of each, so a dead one can be named', async () => {
    const page = pageWith({
      images: [photo('https://a/1.jpg'), photo('https://a/2.jpg', { naturalWidth: 0 })],
    });
    expect(await picturesOf(page)).toEqual([
      { src: 'https://a/1.jpg', width: 900 },
      { src: 'https://a/2.jpg', width: 0 },
    ]);
  });

  it('names those that never answer', async () => {
    const images = [photo('https://a/1.jpg'), photo('https://a/slow.jpg', { complete: false })];
    await expect(picturesOf(pageWith({ images }), { ms: 20 })).rejects.toThrow(
      /did not load in 0 s: photo https:\/\/a\/slow\.jpg$/,
    );
    await expect(
      settled(pageWith({ images }, { studio: { settle: never } }), { ms: 20 }),
    ).rejects.toThrow(/slow\.jpg/);
  });

  it('moves the animations on before it settles', async () => {
    const order: string[] = [];
    const studio = {
      animate: (ms: number) => order.push(`animate ${ms}`),
      settle: async () => {
        order.push('settle');
        return [];
      },
    };
    expect(await settled(pageWith({ images: [] }, { studio }), { step: 17 })).toEqual([]);
    expect(order).toEqual(['animate 17', 'settle']);
  });

  it('is asked for again, unless its host says no', () => {
    const src = 'https://a/1.jpg';
    const error = (why: string) =>
      deadPhotoError(src, { lost: new Map([[src, why]]), item: 'vault-red-a' });
    expect(error('Timeout 12000ms exceeded').message).toBe(
      `photo did not load in vault-red-a: ${src} (Timeout 12000ms exceeded)`,
    );
    for (const why of ['Timeout 12000ms exceeded', 'it answered 429', 'it answered 503'])
      expect(mayPass(error(why)), why).toBe(true);
    for (const why of ['it answered 403', 'it answered 404'])
      expect(mayPass(error(why)), why).toBe(false);
  });
});

describe('a frame of a film', () => {
  const picture = (...answers: (() => Promise<void>)[]) => ({
    src: '',
    decode: vi.fn(() => answers.shift()!()),
    removeAttribute: vi.fn(),
  });
  const bad = async () => {
    throw new Error('The source image cannot be decoded.');
  };

  it('gets a second try', async () => {
    const twice = picture(bad, async () => {});
    await decoded(twice, 'file:///x/films/drawn-1/f-00007.png');
    expect(twice.decode).toHaveBeenCalledTimes(2);
  });
  it('is named when it stays away, by an error or by silence', async () => {
    await expect(decoded(picture(bad, bad), 'file:///x/films/drawn-1/f-00007.png')).rejects.toThrow(
      'frame did not load: drawn-1/f-00007.png (The source image cannot be decoded.)',
    );
    await expect(
      decoded(picture(never as never, never as never), 'file:///x/films/drawn-1/f-00007.png', 10),
    ).rejects.toThrow(/f-00007\.png \(no answer/);
  });
  it('is handed to the page whole', () => {
    const alone = new Function(`return ${decoded}`)();
    expect(
      alone(
        picture(async () => {}),
        'a',
      ),
    ).toBeInstanceOf(Promise);
  });
});

describe('a second try', () => {
  it('is for what may pass, and only one', async () => {
    const said: string[] = [];
    const log = (line: string) => said.push(line);
    let tries = 0;
    expect(
      await onceMore(
        async () => {
          tries += 1;
          if (tries === 1) throw new LoadError('font Inter');
          return 'film';
        },
        'scene "view0"',
        log as never,
      ),
    ).toBe('film');
    expect(said.join()).toMatch(/scene "view0" once more: font Inter/);
    const always = vi.fn(async () => {
      throw new Error('page.goto: net::ERR_CONNECTION_RESET');
    });
    await expect(onceMore(always, 'x', log as never)).rejects.toThrow(/RESET/);
    expect(always).toHaveBeenCalledTimes(2);
    const fault = vi.fn(async () => {
      throw new Error('vault-red-a has no card on its era’s page');
    });
    await expect(onceMore(fault, 'x', log as never)).rejects.toThrow(/no card/);
    expect(fault).toHaveBeenCalledTimes(1);
  });
  it('is not for a film that took too long', () =>
    expect(mayPass(new Error('filming took longer than 300 s'))).toBe(false));
});
