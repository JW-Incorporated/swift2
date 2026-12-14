// The edit's arithmetic: speed, camera, cuts, and the words on top.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { auditText } from './audit.mjs';
import { FRAME, SAFE, aimCamera, cameraAt, cameraTransform } from './camera.mjs';
import { tableHtml, textHtml } from './cutting-room.mjs';
import { SCENES, sceneFor } from './scenes.mjs';
import { movement, resolveReel, shotStart, stateAt, travelled, usedFilm } from './timeline.mjs';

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
    const middle = aimCamera([{ b: 0, spot: 'card', fill: 'middle' }], spotted)[0];
    expect([middle.zoom, middle.x, middle.y]).toEqual([2.5, 0.5, 0.4]);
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

describe('words', () => {
  it('waits for a calm ground before the first word lands', () => {
    const cut = resolveReel(
      reel([{ scene: 'a', at: 0, len: 8 }], {
        text: [{ at: 0, len: 4, lines: ['one'], scrim: 'down' }],
      }),
      films,
    );
    const early = stateAt(cut, films, 0.1).texts[0];
    expect(early.scrim).toBeGreaterThan(0.4);
    expect(early.parts[0]).toBeLessThanOrEqual(0);
    expect(textHtml({ lines: ['one'], scrim: 'down' }, 0)).toContain('rgba(5,5,10,1)');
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
      expect(auditText(cut, { perBeat: cut.perBeat, safe: SAFE })).toEqual([]);
      expect(tableHtml(data)).toContain('id="text-0"');
    },
  );
});
