// A sound carousel, its slides and its stories, for the carousel test suites.
import { createHash } from 'node:crypto';
import { altOf, END_NOTE } from './carousel-facts.mjs';

export type Slide = { kind: string; eraId: string; title: string; note?: string; kicker?: string; big?: string; story?: string; sha256: string; bytes: number };
export type Carousel = Record<string, unknown> & { pieceId: string; targets: string[]; body: string; media: string[]; altText: string[]; slides: Slide[]; sources: string[]; scheduledAt: string };

const story = (id: string, eraId: string, title: string, lead: string, year: number, month: number, day: number | null) => ({ id, eraId, title, lead, body: '', category: 'music', hold: null as string | null, date: { year, month, day } });
export const archive = () => [
  story('vault-a', 'debut', 'A free set at Willow Island', 'She played ten songs. A crowd of roughly 60 heard them.', 2006, 8, null),
  story('vault-b', 'fearless', 'Fearless spends 11 weeks at No. 1', 'Eleven weeks on top.', 2009, 3, 14),
  story('vault-c', 'red', 'The Red Tour opens in Omaha', 'A sold-out crowd got 17 songs.', 2013, 3, 13),
  // Not on the carousel: whom it names may not be named there.
  story('vault-d', 'midnights', 'A night at the stadium', 'In the box sat Travis Kelce and Selena Gomez.', 2023, 10, 1),
];
export const picture = (i: number) => Buffer.from(`slide number ${i + 1}`);

export function carouselItem(overrides: Record<string, unknown> = {}): Carousel {
  const pieceId = 'carousel-first-nights';
  const words = [
    { kind: 'cover', eraId: 'debut', title: 'Three nights that stayed', note: 'From 2006 to 2013' },
    { kind: 'fact', eraId: 'debut', story: 'vault-a', kicker: 'August 2006', title: 'A free set at Willow Island', note: 'A crowd of roughly 60 heard them.' },
    { kind: 'fact', eraId: 'fearless', story: 'vault-b', kicker: 'March 14, 2009', title: 'Fearless spends 11 weeks at No. 1', big: '11 weeks' },
    { kind: 'fact', eraId: 'red', story: 'vault-c', kicker: 'March 13, 2013', title: 'The Red Tour opens in Omaha' },
    { kind: 'end', eraId: 'red', title: 'Which one were you there for?', note: END_NOTE },
  ];
  return {
    mediaKind: 'carousel', pieceId, targets: ['instagram', 'facebook'], timing: 'evergreen',
    body: 'a crowd of 60 in 2006 and a sold-out night in Omaha, i love all of it 🧡',
    media: words.map((_, i) => `/social/library/carousels/${pieceId}/${i + 1}.jpg`),
    altText: words.map(altOf),
    slides: words.map((w, i) => ({ ...w, sha256: createHash('sha256').update(picture(i)).digest('hex'), bytes: picture(i).length })),
    sources: ['vault-a', 'vault-b', 'vault-c'],
    scheduledAt: new Date(Date.now() - 60_000).toISOString(),
    ...overrides,
  } as Carousel;
}
/** The same item with slide `i` changed. */
export function withSlide(i: number, change: Partial<Slide>) {
  const slides = carouselItem().slides.map((s, n) => (n === i ? { ...s, ...change } : s));
  return carouselItem({ slides, altText: slides.map(altOf) });
}
