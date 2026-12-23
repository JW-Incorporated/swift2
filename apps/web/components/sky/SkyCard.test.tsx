import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SkyLayer } from '@/lib/longlive/sky-data';
import { SkyCard, type SkyCardProps } from './SkyCard';
import { skyCaption, SKY_WATERMARK } from './sky-export';
import { layerStars, relatedStars } from './sky-select';
import { SMALL_SKY } from './sky-select.test';

// What the card says about a pick (docs/specs/2026-12-23-the-sky.md). Every card ends on a link
// into the site, and a claim that is not confirmed says so.

const noop = () => {};

function card(over: Partial<SkyCardProps> & { layer?: SkyLayer }): string {
  const layer = over.layer ?? { kind: 'none' };
  const selected = over.selected ?? -1;
  return renderToStaticMarkup(
    <SkyCard
      data={SMALL_SKY}
      layer={layer}
      layerStars={layerStars(SMALL_SKY, layer)}
      selected={selected}
      related={selected >= 0 ? relatedStars(SMALL_SKY)[selected]! : []}
      pick={over.pick ?? null}
      onSelect={noop}
      onPick={noop}
      onStep={noop}
      onClear={noop}
    />,
  );
}

describe('a star’s card', () => {
  it('links to the story’s own page and says when and where it is', () => {
    const html = card({ selected: 3 });
    expect(html).toContain(' href="/story/d"');
    expect(html).toContain('data-sky-read');
    expect(html).toContain('Red · March 15, 2014');
    expect(html).toContain('1 source');
    expect(html).toContain(' href="/era/red"');
  });

  it('labels a sub-confirmed story before its headline, here and in another star’s strings', () => {
    expect(card({ selected: 2 })).toMatch(
      /<h2[^>]*><span data-qualifier="Unconfirmed"[^>]*>Unconfirmed<\/span>c<\/h2>/,
    );
    expect(card({ selected: 0 })).toMatch(
      /One string from this star.*<span data-qualifier="Unconfirmed"[^>]*>Unconfirmed<\/span>c<\/button>/s,
    );
  });

  it('cannot step past either end of the arm', () => {
    expect(card({ selected: 0 })).toMatch(/<button[^>]*disabled=""[^>]*>← Earlier<\/button>/);
    expect(card({ selected: 4 })).toMatch(/<button[^>]*disabled=""[^>]*>Later →<\/button>/);
    expect(card({ selected: 2 })).not.toContain('disabled=""');
  });

  it('steps along a constellation when the star is on one', () => {
    // Star 3 is the last of the thread's two, though not the last star in the sky.
    expect(card({ selected: 3, layer: { kind: 'thread', id: 'love-story' } })).toMatch(
      /disabled=""[^>]*>Later →/,
    );
  });
});

describe('with nothing picked', () => {
  it('leads with the newest star and a link to read it', () => {
    const html = card({});
    expect(html).toContain('The newest star · August 18, 2014');
    expect(html).toContain('href="/story/e"');
  });

  it('describes a thread and links to it', () => {
    const html = card({ layer: { kind: 'thread', id: 'love-story' } });
    expect(html).toContain('2 stories on this thread');
    expect(html).toContain(' href="/blank-spaces"');
  });

  it('lists a day’s stories and says when it looked either side of the day', () => {
    const near = card({ layer: { kind: 'day', month: 3, day: 14 } });
    expect(near).toContain('The sky on March 14');
    expect(near).toContain('3 stories within 1 day of March 14');
    expect(near).toContain('data-qualifier="Unconfirmed"');
    expect(card({ layer: { kind: 'day', month: 6, day: 1 } })).toContain(
      'No story in the vault is dated within 3 days of June 1',
    );
  });
});

describe('a clue’s card and an egg’s card', () => {
  it('gives both ends of a clue, how long it waited, and that it is a fan theory', () => {
    const html = card({ layer: { kind: 'decode' }, pick: { kind: 'clue', index: 0 } });
    expect(html).toContain('The Decode · Fan theory');
    expect(html).toContain('Planted · March 2013 · Red');
    expect(html).toContain('Paid off 1 year 5 months later · August 2014 · Red');
    expect(html).toContain('A story from around then');
    expect(html).toContain(' href="/?lens=hidden-clues"');
  });

  it('says whether an egg is confirmed and names what it is joined to', () => {
    const html = card({ layer: { kind: 'eggs' }, pick: { kind: 'egg', index: 0 } });
    expect(html).toContain('The Clue Web · Clue · Confirmed');
    expect(html).toContain('pays off as');
    expect(html).toContain(' href="/?lens=easter-eggs"');
    expect(card({ layer: { kind: 'eggs' }, pick: { kind: 'egg', index: 1 } })).toContain(
      'The Clue Web · Payoff · Fan theory',
    );
  });
});

describe('the saved picture’s words', () => {
  it('says fan-made and where it came from', () => {
    expect(SKY_WATERMARK).toBe('Fan-made · longlivets.com/sky');
  });

  it('names the layer that is on', () => {
    expect(skyCaption(SMALL_SKY, { kind: 'none' }, 0).title).toBe('Every story is a star');
    expect(skyCaption(SMALL_SKY, { kind: 'day', month: 3, day: 14 }, 3)).toEqual({
      title: 'The sky on March 14',
      line: '3 stories from Taylor Swift’s career, across the years',
    });
    expect(skyCaption(SMALL_SKY, { kind: 'thread', id: 'love-story' }, 0).title).toBe(
      'Blank Spaces',
    );
    expect(skyCaption(SMALL_SKY, { kind: 'decode' }, 0).line).toBe(
      '1 clues, each joined to its payoff',
    );
  });
});
