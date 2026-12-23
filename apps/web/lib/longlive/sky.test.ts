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
import { buildSky, knownTitles, skyData } from './sky';
import { isDayLabel, starsOnDay } from './sky-data';
import { SKY_EXTENT, dayNumber } from './sky-layout';
import { quietTitle, quotedSpans, titleKey, withoutQuotes } from './sky-words';
import { coverOf, stories, storyKey } from './story';
import { allVideoRecordsForEra } from './videos';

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

  it('carries the story’s own headline (less its quotations), date, tags and source count', () => {
    const known = knownTitles();
    for (const star of sky.stars) {
      const item = bySlug.get(star.k)!;
      expect(star.t).toBe(quietTitle(item.title, known, `A story from ${item.dateLabel}`));
      expect(star.d).toBe(item.date);
      expect(star.l).toBe(item.dateLabel);
      expect(star.g).toEqual(item.tags);
      expect(star.n).toBe(item.sources?.length ?? 0);
      expect(ERAS[star.e]!.id).toBe(item.eraId);
    }
  });

  it('knows a song by its name: the track guide’s, and the ones the vault’s videos are of', () => {
    const known = knownTitles();
    const sung = ERAS.flatMap((era) =>
      allVideoRecordsForEra(era.id).flatMap((video) => video.relatedSongs),
    );
    expect(sung.length).toBeGreaterThan(50);
    for (const song of sung) expect(known.has(titleKey(song)), song).toBe(true);
    // A song on no album, named in a headline, is printed as the vault prints it.
    const named = stories().filter((item) =>
      sung.some(
        (song) =>
          song.split(/\s+/).length >= 3 &&
          (item.title.includes(`"${song}"`) || item.title.includes(`“${song}”`)),
      ),
    );
    expect(named.length).toBeGreaterThan(0);
    for (const item of named.filter((story) => quotedSpans(story.title, known).length === 0)) {
      expect(sky.stars.find((star) => star.k === storyKey(item))!.t).toBe(item.title);
    }
    expect(named.some((item) => quotedSpans(item.title, known).length === 0)).toBe(true);
  });

  it('flags every story whose day the vault does not know, and only those', () => {
    const rough = sky.stars.filter((star) => star.r);
    expect(rough.map((star) => star.k).sort()).toEqual(
      stories()
        .filter((item) => !isDayLabel(item.dateLabel))
        .map(storyKey)
        .sort(),
    );
    expect(rough.length).toBeGreaterThan(0);
    for (const star of sky.stars) expect(star.r === 1 || star.r === undefined, star.k).toBe(true);
  });

  it('keeps those stories out of "your day": the 1st of a month is not when they happened', () => {
    const rough = (month: number) =>
      sky.stars.flatMap((star, i) => (star.r && Number(star.d.slice(5, 7)) === month ? [i] : []));
    // The vault stores "Early 2015" as January 1 and "August 2016" as August 1.
    expect(rough(1).length).toBeGreaterThan(0);
    expect(rough(8).length).toBeGreaterThan(0);
    for (let month = 1; month <= 12; month++) {
      const found = starsOnDay(sky.stars, month, 1).stars;
      for (const index of found) expect(sky.stars[index]!.r, sky.stars[index]!.k).toBeUndefined();
      for (const index of rough(month)) expect(found).not.toContain(index);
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
      expect(clue.connection).toBe(withoutQuotes(pair.connection, knownTitles()));
      expect(clue.plant.when).toBe(pair.plant.dateLabel);
      expect(clue.payoff.when).toBe(pair.payoff.dateLabel);
      expect(clue.days).toBe(dayNumber(pair.payoff.date) - dayNumber(pair.plant.date));
      expect(clue.days).toBeGreaterThanOrEqual(0);
      expect(ERAS[clue.plant.e]!.id).toBe(pair.plant.eraId);
      for (const end of [clue.plant, clue.payoff]) {
        // The story "from around then" is one whose own day is known.
        if (end.near !== undefined) expect(sky.stars[end.near]!.r).toBeUndefined();
      }
    }
  });

  it('carries no free text for a clue’s end or an egg: only where and when', () => {
    const sent = JSON.stringify(sky);
    // A clue's end and an egg have room for where and when, and nowhere to put what happened or
    // a line of hers. `sky-quotes.test.tsx` checks every string that is sent.
    for (const clue of sky.clues) {
      for (const end of [clue.plant, clue.payoff]) {
        expect(
          Object.keys(end)
            .filter((key) => key !== 'near')
            .sort(),
        ).toEqual(['e', 'when', 'x', 'y']);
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
      expect(Object.keys(egg).sort()).toEqual(
        ['confirmed', 'e', 'id', 'kind', 'label', 'when', 'x', 'y'].sort(),
      );
    }
  });
});
