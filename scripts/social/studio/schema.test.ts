// The timeline contract: what a planner may write, and everything it may not.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadArchive } from './archive.mjs';
import { reelFindings } from './check-reel.mjs';
import { SCENE_NAMES } from './scene-options.mjs';
import { SCENES } from './scenes.mjs';
import { parseTimeline, timelineFindings } from './schema.mjs';
import { sitePathFindings } from './vocabulary.mjs';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = any;
const good = (): Loose => ({
  id: 'a-reel',
  title: 'A reel',
  track: 'glasshouse',
  scenes: {
    one: { scene: 'era-tile', era: 'lover' },
    two: { scene: 'story-card', era: 'red', item: 'vault-red-a-story' },
  },
  shots: [
    { scene: 'one', at: 0, len: 16 },
    { scene: 'two', at: 16, len: 16 },
  ],
  text: [{ at: 0, len: 4, lines: ['pick an *era*'] }],
  poster: { beat: 2 },
});
const after = (change: (reel: Loose) => void) => {
  const reel = good();
  change(reel);
  return timelineFindings(reel).join('\n');
};

describe('the timeline contract', () => {
  it('takes a plain timeline', () => {
    expect(timelineFindings(good())).toEqual([]);
    expect(parseTimeline(JSON.stringify(good()))).toEqual(good());
    expect(() => parseTimeline('{')).toThrow(/not JSON/);
    expect(() => parseTimeline({ ...good(), id: '../x' })).toThrow(/refused/);
  });

  it.each<[string, (reel: Loose) => void, RegExp]>([
    ['an unknown field', (r) => (r.notes = 'x'), /unknown field "notes"/],
    ['an unknown shot field', (r) => (r.shots[0].zoom = 2), /unknown field "zoom"/],
    ['an unknown scene option', (r) => (r.scenes.one.css = '*{}'), /unknown field "css"/],
    ['a path as an id', (r) => (r.id = '../../etc'), /reel\.id/],
    ['no text', (r) => (r.text = []), /reel\.text/],
    ['text without a length', (r) => delete r.text[0].len, /has no "len"/],
    ['text with markup', (r) => (r.text[0].lines = ['<img src=x>']), /plain characters/],
    ['a colour with CSS in it', (r) => (r.text[0].accent = 'red;}*{'), /a colour/],
    ['an ink with CSS in it', (r) => (r.text[0].ink = '0,0,0);x:('), /three numbers/],
    ['a backdrop with CSS in it', (r) => (r.backdrop = '#000}body{'), /a colour/],
    ['no poster', (r) => delete r.poster, /has no "poster"/],
    ['a poster past the end', (r) => (r.poster.beat = 40), /poster\.beat/],
    ['an unknown track', (r) => (r.track = 'constructor'), /reel\.track/],
    ['an unknown scene', (r) => (r.scenes.one.scene = 'toString'), /unknown scene/],
    ['an unknown era', (r) => (r.scenes.one.era = 'tortured'), /must be one of debut/],
    ['a selector as a story', (r) => (r.scenes.two.item = 'x"],*[a="'), /an id of/],
    ['a scene nobody defined', (r) => (r.shots[0].scene = 'constructor'), /not in scenes/],
    ['a scene nobody uses', (r) => (r.scenes.three = { scene: 'era-wall' }), /never used/],
    ['a gap', (r) => (r.shots[1].at = 17), /must start at 16/],
    ['a short end', (r) => (r.shots[1].len = 10), /must end at 32/],
    ['too short a reel', (r) => (r.beats = 20), /must be 12 to 20 s/],
    ['more beats than the music', (r) => (r.beats = 36), /has 32/],
    ['text past the end', (r) => (r.text[0].at = 30), /runs past beat 32/],
    ['a number that is not one', (r) => (r.shots[0].speed = Number.NaN), /must be a number/],
  ])('refuses %s', (_, change, why) => {
    expect(after(change)).toMatch(why);
  });

  it('keeps every address on our own site', () => {
    expect(sitePathFindings('/?era=lover')).toEqual([]);
    for (const path of [
      'https://evil.test/',
      '//evil.test/',
      '/\\evil.test',
      'javascript:x',
      '/../x',
      '/a b',
      '',
    ])
      expect(sitePathFindings(path), path).toHaveLength(1);
  });

  it('knows exactly the scenes the scene book has', () => {
    expect([...SCENE_NAMES].sort()).toEqual(Object.keys(SCENES).sort());
  });
});

describe('the committed timelines', () => {
  const dir = path.join(import.meta.dirname, 'reels');
  it.each(readdirSync(dir))('%s passes every check that needs no browser', async (file) => {
    const reel = JSON.parse(readFileSync(path.join(dir, file), 'utf8'));
    expect(`${reel.id}.json`).toBe(file);
    expect(reelFindings(reel, await loadArchive())).toEqual([]);
  });
});
