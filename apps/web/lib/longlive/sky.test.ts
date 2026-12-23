import { describe, expect, it } from 'vitest';
import {
  CLUE_PAIRS,
  EGG_LINKS,
  EGG_NODES,
  ERAS,
  THREADS,
  confidenceQualifier,
} from '@swift2/experience';
import { CONTENT } from './content';
import { buildSky, skyData } from './sky';
import { SKY_EXTENT, dayNumber } from './sky-layout';
import { coverOf, stories, storyKey } from './story';

// The Sky against the real vault (docs/specs/2026-12-23-the-sky.md): every story is a star once,
// the arm reads as time, and nothing reaches the page that the vault does not hold.

const sky = skyData();
const bySlug = new Map(stories().map((item) => [storyKey(item), item]));

describe('every story is a star', () => {
  it('has one star for each story with a page, and no other', () => {
    expect(sky.stars.map((star) => star.k).sort()).toEqual(stories().map(storyKey).sort());
    expect(new Set(sky.stars.map((star) => star.k)).size).toBe(sky.stars.length);
    expect(sky.stars.length).toBeGreaterThan(500);
  });

  it('carries the story’s own headline, date, tags and source count', () => {
    for (const star of sky.stars) {
      const item = bySlug.get(star.k)!;
      expect(star.t).toBe(item.title);
      expect(star.d).toBe(item.date);
      expect(star.g).toEqual(item.tags);
      expect(star.n).toBe(item.sources?.length ?? 0);
      expect(ERAS[star.e]!.id).toBe(item.eraId);
    }
  });

  it('labels every sub-confirmed story, and only those', () => {
    const labelled = sky.stars.filter((star) => star.q);
    expect(labelled.length).toBeGreaterThan(0);
    for (const star of sky.stars) {
      expect(star.q, star.k).toBe(confidenceQualifier(bySlug.get(star.k)!.confidence));
    }
  });

  it('is listed along the arm: by era, then by date', () => {
    for (let i = 1; i < sky.stars.length; i++) {
      const a = sky.stars[i - 1]!;
      const b = sky.stars[i]!;
      expect(b.e).toBeGreaterThanOrEqual(a.e);
      if (a.e === b.e) expect(b.d >= a.d, `${a.k} then ${b.k}`).toBe(true);
    }
  });

  it('winds outward with time: an era’s stars are further out than the era two before', () => {
    const mean = (e: number) => {
      const own = sky.stars.filter((star) => star.e === e);
      return own.reduce((n, star) => n + Math.hypot(star.x, star.y), 0) / own.length;
    };
    for (let e = 2; e < ERAS.length; e++) expect(mean(e)).toBeGreaterThan(mean(e - 2));
  });

  it('keeps everything inside the frame', () => {
    const points = [
      ...sky.stars,
      ...sky.eggs,
      ...sky.clues.flatMap((clue) => [clue.plant, clue.payoff]),
    ];
    for (const point of points) {
      expect(Math.abs(point.x)).toBeLessThanOrEqual(SKY_EXTENT * 1.05);
      expect(Math.abs(point.y)).toBeLessThanOrEqual(SKY_EXTENT * 1.05);
    }
  });

  it('puts no two stars on the same spot', () => {
    const spots = new Set(sky.stars.map((star) => `${star.x},${star.y}`));
    expect(spots.size).toBe(sky.stars.length);
  });

  it('builds the same sky twice: no clock, no dice', () => {
    expect(JSON.stringify(buildSky())).toBe(JSON.stringify(buildSky()));
  });
});

describe('what joins the stars', () => {
  it('draws a string for every related pair the vault names, once', () => {
    expect(sky.links.length % 2).toBe(0);
    const pairs = new Set<string>();
    for (let i = 0; i < sky.links.length; i += 2) {
      const [a, b] = [sky.links[i]!, sky.links[i + 1]!];
      expect(a).toBeLessThan(b);
      expect(b).toBeLessThan(sky.stars.length);
      pairs.add(`${a}-${b}`);
    }
    expect(pairs.size).toBe(sky.links.length / 2);
    const index = new Map(sky.stars.map((star, i) => [star.k, i]));
    const wanted = new Set<string>();
    for (const item of stories()) {
      for (const related of item.relatedIds ?? []) {
        if (!related.startsWith('moment:')) continue;
        const other = CONTENT.find((c) => c.id === related.slice('moment:'.length));
        if (!other) continue;
        const a = index.get(storyKey(item))!;
        const b = index.get(storyKey(coverOf(other) ?? other))!;
        if (a !== b) wanted.add(`${Math.min(a, b)}-${Math.max(a, b)}`);
      }
    }
    expect([...pairs].sort()).toEqual([...wanted].sort());
    expect(pairs.size).toBeGreaterThan(100);
  });

  it('makes a constellation of each thread that tags stories, oldest first', () => {
    for (const thread of sky.threads) {
      const meta = THREADS.find((t) => t.id === thread.id)!;
      expect(thread.title).toBe(meta.title);
      const tagged = stories()
        .filter((item) => item.threadIds?.includes(meta.id))
        .map(storyKey)
        .sort();
      expect(thread.stars.map((i) => sky.stars[i]!.k).sort()).toEqual(tagged);
      expect([...thread.stars].sort((a, b) => a - b)).toEqual(thread.stars);
      expect(thread.href === '/blank-spaces' || thread.href === `/?lens=${thread.id}`).toBe(true);
    }
    expect(sky.threads.map((t) => t.id)).toContain('love-story');
  });

  it('carries every clue pair with both ends, and how long it waited', () => {
    expect(sky.clues.map((clue) => clue.id)).toEqual(CLUE_PAIRS.map((pair) => pair.id));
    for (const [i, clue] of sky.clues.entries()) {
      const pair = CLUE_PAIRS[i]!;
      expect(clue.confirmed).toBe(pair.confirmed);
      expect(clue.plant.what).toBe(pair.plant.what);
      expect(clue.payoff.when).toBe(pair.payoff.dateLabel);
      expect(clue.days).toBe(dayNumber(pair.payoff.date) - dayNumber(pair.plant.date));
      expect(clue.days).toBeGreaterThanOrEqual(0);
      expect(ERAS[clue.plant.e]!.id).toBe(pair.plant.eraId);
      for (const end of [clue.plant, clue.payoff]) {
        if (end.near !== undefined) expect(sky.stars[end.near]).toBeDefined();
      }
    }
  });

  it('never carries her own words: no clue line reaches the page', () => {
    const sent = JSON.stringify(sky);
    // A clue's end has room for where, when and what, and nowhere to put a line: the vault holds
    // none today, and one added tomorrow still cannot ride along.
    for (const clue of sky.clues) {
      for (const end of [clue.plant, clue.payoff]) {
        expect(
          Object.keys(end)
            .filter((key) => key !== 'near')
            .sort(),
        ).toEqual(['e', 'what', 'when', 'x', 'y']);
      }
      expect(Object.keys(clue).sort()).toEqual([
        'confirmed',
        'connection',
        'days',
        'id',
        'payoff',
        'plant',
        'title',
      ]);
    }
    const lines = CLUE_PAIRS.flatMap((pair) => [pair.plant.line, pair.payoff.line]).filter(
      (line): line is string => typeof line === 'string' && line.length >= 12,
    );
    for (const line of lines)
      expect(sent.includes(JSON.stringify(line).slice(1, -1)), line).toBe(false);
    // Nor a story's summary, which may quote one.
    const summaries = stories().filter(
      (item) => item.summary.length > 60 && !item.title.includes(item.summary),
    );
    for (const item of summaries.slice(0, 200)) {
      expect(sent.includes(JSON.stringify(item.summary).slice(1, -1)), storyKey(item)).toBe(false);
    }
  });

  it('carries every egg and every Clue Web link', () => {
    expect(sky.eggs.map((egg) => egg.id)).toEqual(EGG_NODES.map((node) => node.id));
    expect(sky.eggLinks).toHaveLength(EGG_LINKS.length);
    for (const link of sky.eggLinks) {
      expect(sky.eggs[link.a]).toBeDefined();
      expect(sky.eggs[link.b]).toBeDefined();
    }
    for (const [i, egg] of sky.eggs.entries()) {
      // An egg has a year, not a date: it names no "story from around then".
      expect(egg.near).toBeUndefined();
      expect(egg.confirmed).toBe(EGG_NODES[i]!.confirmed === true);
      expect(egg.when).toBe(String(EGG_NODES[i]!.year));
    }
  });
});
