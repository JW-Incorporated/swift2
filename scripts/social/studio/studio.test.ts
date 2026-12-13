// The pure half of the reel studio: the edit's arithmetic, the content gate,
// the music and the committed timelines. Filming needs a browser and the site.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { auditFilms, auditStories, auditText, originalImageUrl } from './audit.mjs';
import { tableHtml, textHtml } from './cutting-room.mjs';
import { faults, listen } from './music/listen.mjs';
import { TRACKS, renderTrack } from './music/tracks.mjs';
import { filmKey, fittingBitrate, parseArgs, validateReel } from './render-reel.mjs';
import { SCENES, sceneFor } from './scenes.mjs';
import {
  FRAME,
  SAFE,
  aimCamera,
  cameraAt,
  cameraTransform,
  movement,
  resolveReel,
  shotStart,
  stateAt,
  travelled,
  usedFilm,
} from './timeline.mjs';

const film = (seconds: number, extra = {}) => ({
  fps: 60,
  frames: seconds * 60,
  marks: {},
  spots: {},
  audit: [],
  ...extra,
});
const films = { a: film(20), b: film(20, { marks: { tap: 3 } }) };
const reel = (shots: Record<string, unknown>[], extra = {}) => ({
  id: 't',
  track: 'glasshouse',
  beats: 8,
  shots,
  ...extra,
});

describe('speed and sync', () => {
  it('covers speed times time at a steady speed and the area under a ramp', () => {
    expect(travelled(2, 4, 0.5)).toBe(4);
    expect(
      travelled(
        [
          [0, 1],
          [2, 3],
        ],
        2,
        0.5,
      ),
    ).toBeCloseTo(2);
    expect(
      travelled(
        [
          [0, 1],
          [2, 3],
        ],
        4,
        0.5,
      ),
    ).toBeCloseTo(5);
  });

  it('starts a synced shot so that its mark lands on the beat', () => {
    const shot = { scene: 'b', at: 4, len: 4, sync: { mark: 'tap', beat: 6 }, speed: 1 };
    const start = shotStart(shot, films.b, 0.5);
    expect(start + travelled(1, 2, 0.5)).toBeCloseTo(3);
    expect(() => shotStart({ ...shot, sync: { mark: 'nope', beat: 6 } }, films.b, 0.5)).toThrow(
      /has no mark "nope"; it has tap/,
    );
  });
});

describe('camera', () => {
  it('holds before the first key and after the last, and eases between', () => {
    const cam = [
      { b: 1, zoom: 1 },
      { b: 2, zoom: 4, ease: 'linear' },
    ];
    expect(cameraAt(cam, 0).zoom).toBe(1);
    expect(cameraAt(cam, 1.5).zoom).toBeCloseTo(2);
    expect(cameraAt(cam, 9).zoom).toBe(4);
  });

  it('never shows past the edge of a picture that fills the frame', () => {
    for (const x of [-1, 0, 0.5, 1, 2]) {
      const move = cameraTransform({ zoom: 1.5, x, y: x, tilt: 0 });
      expect(move.x).toBeLessThanOrEqual(0);
      expect(move.x + FRAME.width * 1.5).toBeGreaterThanOrEqual(FRAME.width);
      expect(move.y + FRAME.height * 1.5).toBeGreaterThanOrEqual(FRAME.height);
    }
  });

  it('turns a spot into numbers, and names the choices when there is no such spot', () => {
    const spotted = film(2, { spots: { card: { x: 0.1, y: 0.2, w: 0.8, h: 0.4 } } });
    expect(aimCamera([{ b: 0, spot: 'card', fill: 'width' }], spotted)[0]).toMatchObject({
      zoom: 1.25,
      x: 0.5,
    });
    expect(() => aimCamera([{ b: 0, spot: 'face' }], spotted)).toThrow(/it has card/);
  });
});

describe('resolveReel', () => {
  it('refuses gaps, overlaps, unknown films, tracks and entrances, and shots that outrun their film', () => {
    const ok = [
      { scene: 'a', at: 0, len: 4 },
      { scene: 'b', at: 4, len: 4 },
    ];
    expect(resolveReel(reel(ok), films)).toMatchObject({ frames: 120, seconds: 4 });
    expect(() => resolveReel(reel([ok[0], { ...ok[1], at: 5, len: 3 }]), films)).toThrow(
      /gap at beat 4/,
    );
    expect(() => resolveReel(reel([ok[0], { ...ok[1], at: 3, len: 5 }]), films)).toThrow(
      /overlap at beat 3/,
    );
    expect(() => resolveReel(reel([ok[0]]), films)).toThrow(/gap at beat 4/);
    expect(() => resolveReel(reel([{ scene: 'c', at: 0, len: 8 }]), films)).toThrow(
      /uses scene "c"/,
    );
    expect(() => resolveReel(reel(ok, { track: 'x' }), films)).toThrow(/unknown track/);
    expect(() => resolveReel(reel([ok[0], { ...ok[1], enter: { type: 'spin' } }]), films)).toThrow(
      /enters by "spin"/,
    );
    expect(() => resolveReel(reel([ok[0], { ...ok[1], in: 19 }]), films)).toThrow(
      /runs from 19.00 s to 21.00 s of a 20.00 s film/,
    );
  });

  it('cuts exactly on the beat and keeps the old shot under a moving entrance', () => {
    const cut = resolveReel(
      reel([
        { scene: 'a', at: 0, len: 4 },
        { scene: 'b', at: 4, len: 4, enter: { type: 'whip', len: 1 } },
      ]),
      films,
    );
    expect(stateAt(cut, films, 59 / 30).layers.map((l) => l.id)).toEqual([0]);
    expect(stateAt(cut, films, 2).layers.map((l) => l.id)).toEqual([0, 1]);
    expect(stateAt(cut, films, 2.6).layers.map((l) => l.id)).toEqual([1]);
    expect(movement(stateAt(cut, films, 2.02), stateAt(cut, films, 2.04))).toBeGreaterThan(20);
  });

  it('reports which seconds of a film a reel uses', () => {
    const cut = resolveReel(
      reel([
        { scene: 'a', at: 0, len: 4, in: 5 },
        { scene: 'b', at: 4, len: 4 },
      ]),
      films,
    );
    const [[from, to]] = usedFilm(cut, films).a;
    expect(from).toBe(5);
    expect(to).toBeGreaterThanOrEqual(7);
  });
});

describe('content gate', () => {
  const seen = (look: Record<string, unknown>) => ({
    a: film(4, { audit: [{ at: 1, text: '', images: [], items: [], ...look }] }),
  });

  it('stops unsettled stories, off-limits topics and refused photos, in the used seconds only', () => {
    const used = { a: [[0, 2]] };
    expect(auditFilms(used, seen({ text: 'A quiet day' }))).toEqual([]);
    expect(auditFilms(used, seen({ text: 'Fan theory (unconfirmed)' }))[0]).toMatch(
      /unsettled story/,
    );
    expect(auditFilms(used, seen({ text: 'the lawsuit' }))[0]).toMatch(/off-limits topic/);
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

describe('story cards', () => {
  const under = (era: string, item: string) =>
    auditStories({ scenes: { c: { scene: 'story-card', era, item } }, shots: [{ scene: 'c' }] });

  it("takes an era's own story", () => {
    expect(under('midnights', 'vault-midnights-midnights-debuts-at-no-1')).toEqual([]);
    expect(under('debut', 'vault-debut-taylor-swift-the-album-arrives')).toEqual([]);
    expect(under('ttpd', 'vault-ttpd-the-eras-tour-takes-its-final-bow')).toEqual([]);
  });

  it('refuses a story from another era or one that opens with another album', () => {
    expect(under('evermore', 'vault-folklore-a-cabin')).toHaveLength(1);
    expect(under('evermore', 'vault-evermore-folklore-makes-her-the-first')).toHaveLength(1);
    expect(under('midnights', 'vault-midnights-1989-taylors-version-announced')).toHaveLength(1);
  });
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

  it('names a film after its options and reads its arguments', () => {
    expect(filmKey({ scene: 'era-hero', era: 'red' })).not.toBe(
      filmKey({ scene: 'era-hero', era: 'lover' }),
    );
    expect(parseArgs(['--reel', 'a.json', '--out-dir', 'x'])).toEqual({
      reel: 'a.json',
      'out-dir': 'x',
    });
    expect(() => parseArgs(['--reel', 'a.json'])).toThrow(/required/);
  });

  it('keeps incoming shots under the words', () => {
    expect(tableHtml({ text: [] })).toContain('#shots{position:absolute;inset:0;z-index:0}');
  });

  it('escapes words and marks the loud one', () => {
    const html = textHtml({ lines: ['a <b> *clue*'], scrim: 'down' }, 3);
    expect(html).toContain('&lt;b&gt;');
    expect(html).toContain('<span class="word loud">clue</span>');
    expect(html).toContain('id="scrim-3"');
  });
});

describe('music', () => {
  it.each(Object.keys(TRACKS))('%s is fit to publish', (name) => {
    expect(faults(listen(renderTrack(name)))).toEqual([]);
  });

  it('renders the same bytes every time', () => {
    const peek = () => Array.from(renderTrack('shed').bus.l.slice(48_000, 48_200));
    expect(peek()).toEqual(peek());
  });
});

describe('the committed timelines', () => {
  const dir = path.join(import.meta.dirname, 'reels');
  it.each(readdirSync(dir))(
    '%s names real scenes, fills its track and keeps its words legal',
    (file) => {
      const data = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));
      expect(`${data.id}.json`).toBe(file);
      for (const options of Object.values<{ scene: string }>(data.scenes)) {
        expect(Object.keys(SCENES)).toContain(options.scene);
        expect(sceneFor(options)).toMatchObject({
          path: expect.stringMatching(/^\//),
          play: expect.any(Function),
        });
      }
      const spot = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
      const marks = Object.fromEntries(
        data.shots
          .filter((s: { sync?: unknown }) => s.sync)
          .map((s: { sync: { mark: string } }) => [s.sync.mark, 30]),
      );
      const stand = Object.fromEntries(
        Object.keys(data.scenes).map((id) => [
          id,
          film(90, { marks, spots: { tile: spot, card: spot, photo: spot } }),
        ]),
      );
      const cut = resolveReel(data, stand);
      expect(cut.seconds).toBeGreaterThanOrEqual(12);
      expect(cut.seconds).toBeLessThanOrEqual(20);
      expect(auditStories(data)).toEqual([]);
      expect(auditText(cut, { perBeat: cut.perBeat, safe: SAFE })).toEqual([]);
      expect(tableHtml(data)).toContain('id="text-0"');
    },
  );

  it('gives each reel its own music', () => {
    const tracks = readdirSync(dir).map(
      (file) => JSON.parse(readFileSync(path.join(dir, file), 'utf8')).track,
    );
    expect(new Set(tracks).size).toBe(tracks.length);
  });
});
