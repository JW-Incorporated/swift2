import { describe, expect, it } from 'vitest';
import { confidenceLabel } from '@swift2/experience';

import { CONTENT } from './content';
import { DEFAULT_OG_COPY, ogCardLayout, renderOgCard } from './og-card';
import { resolveShareTarget } from './share-target';
import { storyKey } from './story';

// The card was drawn for a feature's name: a word or two at 110 px or 148 px. A moment's headline
// is a sentence, and at that size it ran over the line below it. These pin the two cases apart.

describe('ogCardLayout', () => {
  it('sets a feature’s name exactly as before: 148 px to 14 characters, 110 px to 28, copy uncut', () => {
    expect(ogCardLayout(DEFAULT_OG_COPY)).toEqual({
      title: 'Long Live',
      titleSize: 148,
      titleLineHeight: 1,
      subtitle: DEFAULT_OG_COPY.subtitle,
    });
    const long = 'x'.repeat(400);
    expect(ogCardLayout({ kicker: 'k', title: 'The Invisible Strings', subtitle: long })).toEqual({
      title: 'The Invisible Strings',
      titleSize: 110,
      titleLineHeight: 1,
      subtitle: long,
    });
  });

  it('steps a headline down with its length and cuts both lines on a word', () => {
    const sizes = [30, 50, 51, 80, 81, 110].map(
      (length) => ogCardLayout({ kicker: 'k', title: 'a'.repeat(length), subtitle: 's' }).titleSize,
    );
    expect(sizes).toEqual([84, 84, 62, 62, 52, 52]);
    const words = Array.from({ length: 60 }, (_, i) => `word${i}`).join(' ');
    const { title, subtitle, titleLineHeight } = ogCardLayout({
      kicker: 'k',
      title: words,
      subtitle: words,
    });
    expect(title.length).toBeLessThanOrEqual(111);
    expect(subtitle.length).toBeLessThanOrEqual(131);
    expect(titleLineHeight).toBeGreaterThan(1);
    for (const line of [title, subtitle]) {
      expect(line).toMatch(/word\d+…$/);
      expect(words.startsWith(line.slice(0, -1))).toBe(true);
    }
  });

  it('never sets a moment’s headline larger than a feature’s name, for any moment in the vault', () => {
    for (const item of CONTENT) {
      const { card } = resolveShareTarget({ item: storyKey(item) })!;
      const layout = ogCardLayout(card);
      expect(layout.titleSize, storyKey(item)).toBeLessThanOrEqual(
        item.title.length > 14 ? 110 : 148,
      );
      if (item.title.length > 28) expect(layout.titleSize, storyKey(item)).toBeLessThanOrEqual(84);
      expect(card.stamp, storyKey(item)).toBe(confidenceLabel(item.confidence));
    }
  });

  it('draws a card with a stamp and one without', () => {
    const copy = {
      kicker: 'Red · 2012',
      title: 'A headline on test',
      subtitle: 'A line under it.',
    };
    for (const card of [copy, { ...copy, stamp: 'Reported — not confirmed' }]) {
      const res = renderOgCard(card);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('image/png');
    }
  });
});
