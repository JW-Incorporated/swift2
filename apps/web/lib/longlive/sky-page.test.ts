import { describe, expect, it } from 'vitest';
import { CLUE_PAIRS, ERAS } from '@swift2/experience';
import { SKY_PATH } from './findable-paths';
import { findableEntries } from './findable';
import { skyData } from './sky';
import { skyCounts, skyJsonLd, skyList, skyMeta, skySummary } from './sky-page';

// What /sky says about itself and lists without scripts (docs/specs/2026-12-23-the-sky.md).

const sky = skyData();

describe('the page', () => {
  it('lists the same stories as the canvas draws, era by era, oldest first', () => {
    const list = skyList();
    expect(list.map((entry) => entry.era.id)).toEqual(ERAS.map((era) => era.id));
    expect(list.flatMap((entry) => entry.stories.map((story) => story.key))).toEqual(
      sky.stars.map((star) => star.k),
    );
  });

  it('counts what it shows', () => {
    const counts = skyCounts();
    expect(counts).toEqual({
      stories: sky.stars.length,
      eras: ERAS.length,
      clues: CLUE_PAIRS.length,
      strings: sky.links.length / 2,
    });
    expect(skySummary()).toContain(`${counts.stories} stars`);
  });

  it('says what it is, that it is fan-made, and where it lives', () => {
    const meta = skyMeta();
    expect(meta.path).toBe(SKY_PATH);
    expect(meta.title).toMatch(/^Taylor Swift /);
    expect(meta.title.length).toBeLessThanOrEqual(70);
    expect(meta.description.length).toBeLessThanOrEqual(160);
    expect(meta.description).toContain('Fan-made');
    expect(meta.ogImage.url).toBe('/sky/opengraph-image');
    expect(meta.ogImage.alt).toContain('fan-made');
    const graph = skyJsonLd()['@graph'] as { '@type': string; url?: string }[];
    expect(graph[0]!.url).toBe('https://www.longlivets.com/sky');
  });

  it('is in the sitemap’s list, once', () => {
    expect(findableEntries().filter((entry) => entry.path === SKY_PATH)).toHaveLength(1);
  });
});
