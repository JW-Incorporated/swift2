// @vitest-environment jsdom
// What an open chapter card shows in a reel: its songs, and none of the site's own words around them.
import { describe, expect, it } from 'vitest';
import { durationLabel, monthsBetween } from '../../../../packages/experience/src/love-story';
import { RELATIONSHIPS } from '../../../../supabase/seed/lenses/relationships.mjs';
import { SINGLE_PERIODS } from '../../../../supabase/seed/lenses/single-periods.mjs';
import { cardFault, onlyChapter } from './chapter.mjs';

const BAND = 'section[aria-label="Timeline visualization"]';
const year = (day: string | null) => (day ? day.slice(0, 4) : 'present');

/** The site's own card for a chapter, in the shape the love-story page gives it (EntryDetail.tsx). */
function page(id: string) {
  const rel = RELATIONSHIPS.find((c: { id: string }) => c.id === id);
  const chapter = rel ?? SINGLE_PERIODS.find((c: { id: string }) => c.id === id);
  const { start, end, songs, note } = chapter;
  const length = `${year(start)} – ${year(end)} · ${durationLabel(start, end)}${rel ? '' : ` · ${monthsBetween(start, end)} months solo`}`;
  document.body.innerHTML = `
    <main><div id="thread">
      <h2>Blank Spaces</h2>
      <section aria-label="Timeline visualization"><p>over</p><div><div role="slider"></div></div><p>under</p></section>
      <div id="list">
        <div><button aria-expanded="false">Another 2001 – 2002</button></div>
        <div>
          <button aria-expanded="true">${rel ? rel.name : 'Solo'} ${year(start)} – ${year(end)}</button>
          <div class="era-card">
            <div class="p-4 pb-3">
              <button aria-label="Close">x</button>
              <div><img alt="portrait"><div><p>${rel ? rel.name : 'Solo'}</p><p>${length}</p>${rel ? '<p>A Photographer · CC BY-SA 4.0</p>' : ''}</div></div>
              ${id === 'rel-kelce' ? '<div>Married July 2026 — the resolution.</div>' : ''}
            </div>
            <div>
              <section><h3>${rel ? 'The Story' : 'Solo'}</h3><p>${note ?? ''}</p></section>
              <section><h3>The Songs</h3><div>${songs.map(({ title }: { title: string }) => `<span class="era-chip">${title}</span>`).join('')}</div></section>
              <div>From the eras</div>
            </div>
          </div>
        </div>
      </div>
    </div></main>`;
  return { songs: songs.map(({ title }: { title: string }) => title), length };
}

/** The text of the card that is not hidden, as the reel shows it. */
function shown() {
  const card = document.querySelector('.era-card')!;
  const walker = document.createTreeWalker(card, 4);
  const words: string[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode;
    if (!node.parentElement!.closest('[data-studio-hide]')) words.push(node.textContent ?? '');
  }
  return words.join(' ');
}

const open = () => onlyChapter({ band: BAND, nth: 1, zoom: 1, box: { left: 0, right: 400, top: 0, bottom: 800 }, gap: 0 });

describe.each([
  ['single-2023', /solo/i],
  ['single-2010', /8 months solo/],
  ['rel-kelce', /Married July 2026/],
])('the open card of %s', (id, words) => {
  it('shows the site words a reel may not say, before it is trimmed', () => {
    const { songs } = page(id);
    expect(shown()).toMatch(words);
    expect(cardFault(shown(), songs)).toMatch(/the card shows/);
  });

  it('shows only its songs in a reel', () => {
    const { songs, length } = page(id);
    open();
    expect(shown()).not.toMatch(words);
    expect(shown()).not.toContain(length);
    expect(cardFault(shown(), songs)).toBeNull();
  });
});

it('names nobody on the card, not even the one it opens', () => {
  const { songs } = page('rel-jonas');
  open();
  expect(shown()).not.toMatch(/Joe Jonas|CC BY-SA/);
  expect(document.querySelector('.era-card img')!.closest('[data-studio-hide]')).not.toBeNull();
  expect(cardFault(shown(), songs)).toBeNull();
});

it('refuses any word beside the songs', () => {
  expect(cardFault('THE SONGS  Mine  Speak Now', ['Mine', 'Speak Now'])).toBeNull();
  expect(cardFault('The Songs Mine Speak Now 8 months solo', ['Mine', 'Speak Now'])).toMatch(/"8 months solo"/);
});
