import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { CLUE_PAIRS, EGG_NODES } from '@swift2/experience';

import { GET } from '@/app/sky/data/route';
import { knownTitles, skyData } from '@/lib/longlive/sky';
import type { SkyData, SkyLayer } from '@/lib/longlive/sky-data';
import { skyJsonLd, skyMeta, skySummary, SKY_CARD } from '@/lib/longlive/sky-page';
import { skyCardSubtitle } from '@/lib/longlive/sky-card';
import { everyString, quotedSpans, titleKey } from '@/lib/longlive/sky-words';
import { stories } from '@/lib/longlive/story';
import { TestHostProvider } from '@/lib/test-host';
import { SkyCard } from './SkyCard';
import { SkyPage } from './SkyPage';
import { skyCaption, SKY_WATERMARK } from './sky-export';
import { layerStars, relatedStars } from './sky-select';

// No lyric reaches the Sky, not even a line (docs/specs/2026-12-23-the-sky.md). Code cannot tell
// a lyric from any other quotation, so the rule that is checked is wider: nothing the Sky sends
// or prints holds a quotation of three words or more, unless it is exactly the name of a song or
// an album the site already lists (`knownTitles()`). Checked over every string of `/sky/data`,
// the page's HTML, its metadata and structured data, every card the canvas can show, and the
// saved picture's words.

const known = knownTitles();
const sky = skyData();

const ENTITIES: Record<string, string> = {
  '&quot;': '"',
  '&#x27;': "'",
  '&#39;': "'",
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
};
const decode = (html: string) =>
  html.replace(/&(?:quot|#x27|#39|amp|lt|gt);/g, (entity) => ENTITIES[entity]!);

/** Every piece of text a rendered page shows or reads aloud: its text nodes and its spoken attributes. */
function htmlStrings(html: string): string[] {
  const spoken = [
    ...html.matchAll(/\s(?:aria-label|alt|title|content|placeholder|value)="([^"]*)"/g),
  ].map((match) => match[1]!);
  const nodes = html.split(/<[^>]*>/).filter((node) => node.trim() !== '');
  return [...nodes, ...spoken].map(decode);
}

const quotations = (texts: readonly string[]) => texts.flatMap((text) => quotedSpans(text, known));

const noop = () => {};
function card(data: SkyData, layer: SkyLayer, selected: number, pick: SkyCardPick = null) {
  return renderToStaticMarkup(
    <SkyCard
      data={data}
      layer={layer}
      layerStars={layerStars(data, layer)}
      selected={selected}
      related={selected >= 0 ? relatedStars(data)[selected]! : []}
      pick={pick}
      onSelect={noop}
      onPick={noop}
      onStep={noop}
      onClear={noop}
    />,
  );
}
type SkyCardPick = { kind: 'clue' | 'egg'; index: number } | null;

const LAYERS: SkyLayer[] = [
  { kind: 'none' },
  { kind: 'strings' },
  { kind: 'decode' },
  { kind: 'eggs' },
  { kind: 'day', month: 12, day: 13 },
  ...sky.threads.map((thread) => ({ kind: 'thread', id: thread.id }) as const),
];

describe('the check has teeth', () => {
  it('knows the albums and the songs the site lists', () => {
    expect(known.size).toBeGreaterThan(200);
    expect(known.has(titleKey('Red'))).toBe(true);
  });

  it('finds quotations in the vault’s own words: the text the sky leaves behind or rewrites', () => {
    expect(quotations(CLUE_PAIRS.flatMap((pair) => [pair.plant.what, pair.payoff.what])).length)
      .toBeGreaterThan(0); // prettier-ignore
    expect(quotations(EGG_NODES.map((node) => node.detail)).length).toBeGreaterThan(0);
    expect(quotations(stories().map((item) => item.title)).length).toBeGreaterThan(0);
  });

  it('reads text nodes and spoken attributes, and not class lists', () => {
    const html =
      '<p class="one two three four" aria-label="say &quot;one two three&quot;">He said &quot;we should go now&quot; <b>and</b> &#x27;I&#x27;m not so sure&#x27;</p>';
    expect(quotations(htmlStrings(html))).toEqual([
      'we should go now',
      "I'm not so sure",
      'one two three',
    ]);
  });
});

describe('no quotation is sent', () => {
  it('in any string of the model', () => {
    expect(quotations(everyString(sky))).toEqual([]);
  });

  it('in the bytes /sky/data answers with', async () => {
    const sent: unknown = await GET().json();
    const strings = everyString(sent);
    expect(strings.length).toBeGreaterThan(sky.stars.length * 3);
    expect(quotations(strings)).toEqual([]);
  });

  it('nor what the vault says happened at a clue’s end or in an egg, with marks or without', () => {
    const sent = JSON.stringify(sky);
    const held = [
      ...CLUE_PAIRS.flatMap((pair) => [pair.plant.what, pair.payoff.what]),
      ...EGG_NODES.map((node) => node.detail),
    ];
    for (const text of held) expect(sent.includes(JSON.stringify(text).slice(1, -1))).toBe(false);
    // The quotations inside them are not in the payload even stripped of their marks.
    const spans = new Set(quotations(held));
    expect(spans.size).toBeGreaterThan(0);
    for (const span of spans)
      expect(sent.includes(JSON.stringify(span).slice(1, -1)), `${span.length} letters`).toBe(
        false,
      );
  });
});

describe('no quotation is printed', () => {
  it('in the page’s HTML, with scripts off', () => {
    const html = renderToStaticMarkup(
      <TestHostProvider>
        <SkyPage />
      </TestHostProvider>,
    );
    const strings = htmlStrings(html);
    expect(strings.length).toBeGreaterThan(sky.stars.length);
    expect(quotations(strings)).toEqual([]);
  });

  it('in the page’s metadata, structured data, summary or link preview', () => {
    expect(
      quotations(everyString([skyMeta(), skyJsonLd(), skySummary(), SKY_CARD, skyCardSubtitle()])),
    ).toEqual([]);
  });

  it('in the card of any star', () => {
    for (let star = 0; star < sky.stars.length; star++) {
      expect(
        quotations(htmlStrings(card(sky, { kind: 'none' }, star))),
        sky.stars[star]!.k,
      ).toEqual([]);
    }
  });

  it('in the card of any clue, any egg or any layer', () => {
    const cards = [
      ...sky.clues.map((_, index) => card(sky, { kind: 'decode' }, -1, { kind: 'clue', index })),
      ...sky.eggs.map((_, index) => card(sky, { kind: 'eggs' }, -1, { kind: 'egg', index })),
      ...LAYERS.map((layer) => card(sky, layer, -1)),
    ];
    expect(cards.length).toBe(sky.clues.length + sky.eggs.length + LAYERS.length);
    expect(quotations(cards.flatMap(htmlStrings))).toEqual([]);
  });

  it('in the words of the saved picture', () => {
    const captions = LAYERS.map((layer) => skyCaption(sky, layer, { stars: 4, window: 2 }));
    expect(quotations(everyString([captions, SKY_WATERMARK]))).toEqual([]);
  });
});
