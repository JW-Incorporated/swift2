// The round-up is read, so it is calm (owner, 2026-12-13): its words stand still, its photos drift, its music is quiet.
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';
import { auditText } from '../studio/audit.mjs';
import { SAFE } from '../studio/camera.mjs';
import { band } from '../studio/music/instruments.mjs';
import { faults, listen } from '../studio/music/listen.mjs';
import { playScore, renderTrack } from '../studio/music/tracks.mjs';
import { timelineFindings } from '../studio/schema.mjs';
import { resolveReel, stateAt } from '../studio/timeline.mjs';
import { installDrawn } from './drawn.mjs';
import { makeWorld, story } from './fixture';
import { beatsNeeded, build, chosen } from './formats/week.mjs';
import { bankMoods, addTrack, trackName } from './music.mjs';
import { makePlan } from './plan.mjs';
import { readingTime } from './words.mjs';

type Loose = ReturnType<typeof JSON.parse>;
const SUNDAY = '2026-12-20';
const LONG = 'Taylor opens the show with a surprise song and then plays the piano for the whole of a small theater';
const TITLES = ['Taylor opens the show with a surprise song', LONG, 'Gracie Abrams opens her tour with a surprise song'];

async function roundUp() {
  const world: Loose = makeWorld();
  TITLES.forEach((title, n) => {
    const own = story(`vault-tloas-news-${n}`, title, '2026-12-18');
    world.material.vault.push(own);
    world.archive.stories.set(own.id, { ...world.archive.stories.values().next().value!, id: own.id, eraId: 'tloas', title, body: title, date: '2026-12-18' });
  });
  const { slots } = await makePlan({ from: SUNDAY, today: SUNDAY, days: 1, world });
  return (slots as Loose[]).find((s) => s.kind === 'week').piece.reel;
}
const reel: Loose = await roundUp();
const films = Object.fromEntries(Object.keys(reel.scenes).map((id) => [id, { fps: 60, frames: 1200, marks: {}, spots: { tile: { x: 0.1, y: 0.1, w: 0.5, h: 0.5 } }, audit: [] }]));
const cut: Loose = resolveReel(reel, films);
const cards = cut.shots.filter((s: Loose) => reel.scenes[s.scene].kind === 'card');

describe('a calm film', () => {
  it('opens on the house title, word for word and larger than any other words, for two readings before the first story', () => {
    const [title, week] = reel.text;
    expect(title.lines.join(' ').replaceAll('*', '')).toBe('Taylor Weekly News Roundup');
    expect(week.lines.join(' ').replaceAll('*', '')).toBe('the week to December 20');
    expect(title).toMatchObject({ at: 0, len: cards[0].at, lines: ['Taylor', 'Weekly', 'News', '*Roundup*'] });
    expect(title.len * cut.perBeat).toBeGreaterThan(2 * readingTime('Taylor Weekly News Roundup'));
    // A card is drawn on a page 432 px wide.
    const others = [...reel.text.slice(1).map((t: Loose) => t.size), ...cards.map((s: Loose) => reel.scenes[s.scene].size * 2.5)];
    expect(title.size).toBeGreaterThan(Math.max(...others) * 1.5);
  });

  it('keeps every word and the ground under it in one place, from the moment it is in until it goes', () => {
    for (const item of reel.text) {
      const shot = cut.shots.find((s: Loose) => item.at >= s.at && item.at < s.at + s.len);
      const looks = new Set<string>();
      for (let beat = item.at + 0.65; beat < item.at + item.len - 0.45; beat += 0.04) {
        const { layers, texts, flash } = stateAt(cut, films, beat * cut.perBeat) as Loose;
        const [layer] = layers;
        expect(layers).toHaveLength(1);
        expect(flash.opacity).toBe(0);
        const { shiftX, shiftY, scale, opacity, clip } = layer;
        // The site's art moves by its camera, above the ground of the words; a drawn picture has no camera.
        const camera = shot.cam.length ? [] : [layer.x, layer.y, layer.zoom];
        looks.add(JSON.stringify([texts.find((t: Loose) => reel.text[t.id] === item), shiftX, shiftY, scale, opacity, clip, camera]));
      }
      expect(looks.size, item.lines.join(' ')).toBe(1);
    }
    expect(auditText(reel, { perBeat: cut.perBeat, safe: SAFE })).toEqual([]);
  });

  it('is there from the first frame and to the last, and goes from card to card by a fade', () => {
    const at = (beat: number) => (stateAt(cut, films, beat * cut.perBeat) as Loose).texts.map((t: Loose) => t.opacity);
    expect(Math.min(...at(0))).toBe(1);
    expect(Math.min(...at(cut.beats - 0.01))).toBe(1);
    expect(cut.shots.map((s: Loose) => s.enter.type)).toEqual(['cut', ...Array(cut.shots.length - 1).fill('fade')]);
    const halfway = stateAt(cut, films, (cards[0].at + 0.3) * cut.perBeat) as Loose;
    expect(halfway.layers.map((l: Loose) => Number(l.opacity.toFixed(6)))).toEqual([1, 0.5]);
  });

  it('is refused with a kick, a flash, a whip, a shake or a lively camera in it', () => {
    expect(timelineFindings(reel)).toEqual([]);
    const lively = JSON.parse(JSON.stringify({ ...reel, calm: undefined }));
    const push = (to: Loose) => ({ cam: [{ b: 0, zoom: 1.1 }, { b: 3, zoom: 1.13, ease: 'linear', ...to }] });
    const withShot = (extra: Loose) => timelineFindings({ ...reel, shots: reel.shots.map((s: Loose, i: number) => (i === 1 ? { ...s, ...extra } : s)) }).join();
    expect(withShot(push({}))).toBe('');
    expect(withShot({ shake: 0.1 })).toMatch(/shake/);
    for (const extra of [push({ zoom: 1.4 }), push({ zoom: 1 }), push({ ease: 'out' }), push({ tilt: 2 }), push({ x: 0.4 }), { kick: 0.02 }, { enter: { type: 'whip' } }, { enter: { type: 'fade', flash: 0.2 } }]) {
      const shots = reel.shots.map((s: Loose, i: number) => (i === 1 ? { ...s, ...extra } : s));
      expect(timelineFindings({ ...reel, shots }).join(), JSON.stringify(extra)).toMatch(/in a calm reel/);
      expect(timelineFindings({ ...lively, shots }).join()).not.toMatch(/calm/);
    }
  });
});

it('never shows the photo of the title again on a card, when there is another', () => {
  const told = (id: string, ...photos: [string, boolean?][]) => ({ ...story(`vault-tloas-${id}`, `Taylor sings ${id} tonight`, '2026-12-18'), photos: photos.map(([name, flat]) => ({ url: `https://example.org/${name}`, credit: 'A Photographer', flat })) });
  const shownBy = (...stories: Loose[]) => {
    const looksAt = Object.fromEntries(stories.flatMap(({ photos }) => photos.map(({ url }: Loose) => [url, { width: 1200, height: 900, ratio: 1.33, focus: [0.5, 0.3] }])));
    const { scenes } = build({ stories, date: SUNDAY, key: 'week-x' } as Loose, { structure: 'straight-in', track: trackName({ mood: 'slow-morning', key: 0, loop: 0, seed: 5, beats: 16 }) }, looksAt).reel as Loose;
    return Object.values(scenes as Loose).flatMap(({ kind, photo }: Loose) => (['close', 'card'].includes(kind) ? [photo.split('/').at(-1)] : []));
  };
  const [own, other] = [told('b', ['b1']), told('c', ['c1'])];
  expect(shownBy(told('a', ['a1'], ['a2']), own, other)).toEqual(['a1', 'a2', 'b1', 'c1']);
  // The same picture in another size, under another story: that card takes its second, or else the title does.
  expect(shownBy(told('a', ['a1'], ['a2']), told('b', ['a1?w=9'], ['b2']), other)).toEqual(['a1', 'a2', 'b2', 'c1']);
  expect(shownBy(told('a', ['a1'], ['a2']), told('b', ['a1?w=9']), other)).toEqual(['a2', 'a1', 'a1?w=9', 'c1']);
  // A logo never fills in for a photo.
  expect(shownBy(told('a', ['a1'], ['logo', true]), own, other)).toEqual(['a1', 'a1', 'b1', 'c1']);
});

it('draws a card whose photo drifts at one speed over words that do not change', () => {
  // As the studio hands it over: how long the film is, the picture is not told.
  const { seconds: _length, ...options } = reel.scenes[cards[0].scene];
  expect(_length).toBeGreaterThan(options.calm);
  const { window } = new JSDOM('', { runScripts: 'outside-only' });
  const { document } = window;
  window.eval(`(${installDrawn})()`);
  const { drawn } = window as Loose;
  drawn.mount(options);
  const block = document.querySelector('div > span')!.parentElement!.parentElement!;
  const photo = document.querySelector('img')!;
  const look = (t: number) => { drawn.paint(t); return { words: block.outerHTML, zoom: Number(/[\d.]+/.exec(photo.style.transform)![0]) }; };
  const stands = Array.from({ length: 40 }, (_, i) => look(0.5 + (i / 39) * (options.calm - 0.5)));
  expect(new Set(stands.map(({ words }) => words)).size).toBe(1);
  expect(stands[0].words).toContain('opacity: 1');
  const steps = stands.slice(1).map(({ zoom }, i) => zoom - stands[i].zoom);
  // A fifth of the mean step or less: jsdom rounds the scale it is given.
  expect(Math.max(...steps) - Math.min(...steps)).toBeLessThan((stands.at(-1)!.zoom - stands[0].zoom) / 39 / 5);
  expect(Math.min(...steps)).toBeGreaterThan(0);
  expect(look(0.1).words).toContain('opacity: 0');
  expect(look(options.calm + 0.2).words).toContain('opacity: 0');
});

describe('time to read', () => {
  it('gives the longer headline more of it, and every one at least a whole reading', () => {
    const lens = cards.map((s: Loose) => [reel.scenes[s.scene].lines.join(' '), s.len * cut.perBeat - 0.5]);
    for (const [title, seconds] of lens) expect(seconds, title).toBeGreaterThanOrEqual(readingTime(title));
    const longest = lens.find(([title]: [string]) => title === LONG)[1];
    for (const [title, seconds] of lens) if (title !== LONG) expect(seconds).toBeLessThan(longest);
  });

  it('takes four stories when each can be read twice, and else the three with the least to read, the opener first', () => {
    const of = (id: string, words: number) => ({ id, title: `Taylor ${'sings '.repeat(words - 1)}`.trim() });
    const ids = (list: Loose[]) => chosen(list).map(({ id }: Loose) => id);
    expect(ids([of('a', 4), of('b', 4), of('c', 4), of('d', 4), of('e', 4)])).toEqual(['a', 'b', 'c', 'd']);
    expect(ids([of('a', 6), of('b', 7), of('c', 7), of('d', 7)])).toEqual(['a', 'b', 'c']);
    expect(ids([of('a', 18), of('b', 18), of('c', 16), of('d', 15)])).toEqual(['a', 'c', 'd']);
    expect(beatsNeeded({ stories: [of('a', 19), of('b', 18), of('c', 18)] }, 25 / 30)).toBe(24);
  });
});

describe('its music', () => {
  const name = (key: number, loop: number, seed: number, beats = 24) => { const track = trackName({ mood: 'slow-morning', key, loop, seed, beats }); addTrack(track); return track; };
  const played = (track: string) => {
    const notes: string[] = [];
    const players = Object.fromEntries(Object.keys(band(1)).map((who) => [who, (_bus: unknown, at: number, ...rest: unknown[]) => notes.push(`${who} ${at} ${JSON.stringify(rest)}`)]));
    playScore(track, undefined, players, { bus: {}, beat: (x: number) => x, hits: [] });
    return notes;
  };

  it('is a calm piece of the bank or slow-morning, fit to publish, and 20 seconds at most', () => {
    expect([...bankMoods('week'), 'slow-morning']).toContain(reel.track.split('.').slice(0, reel.track.startsWith('bank.') ? 2 : 1).join('.'));
    expect(addTrack(name(0, 0, 1))).toMatchObject({ title: 'slow-morning', framesPerBeat: 25 });
    expect(cut.seconds).toBeLessThanOrEqual(20);
    for (const track of [name(-5, 0, 7), name(0, 1, 481), name(6, 2, 1989, 16), name(4, 1, 35303)]) expect(faults(listen(renderTrack(track))), track).toEqual([]);
  }, 60_000);

  it('has no drum, no drop and no riser in it, and another tune with another seed', () => {
    expect(new Set(played(name(0, 0, 5)).map((note) => note.split(' ')[0]))).toEqual(new Set(['pad', 'keys', 'bass', 'piano', 'pluck']));
    expect(new Set(Array.from({ length: 12 }, (_, seed) => played(name(0, 0, seed + 1)).join())).size).toBe(12);
    expect(played(name(0, 0, 5))).toEqual(played(name(0, 0, 5)));
  });
});
