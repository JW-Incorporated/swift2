import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ERAS } from '@swift2/experience';

import { SongPage } from '@/components/findable/SongPage';
import { eraPageModel } from '@/lib/longlive/findable';
import { songPageModel, songs } from '@/lib/longlive/song';
import { songPageMeta } from '@/lib/longlive/song-meta';
import { TestHostProvider } from '@/lib/test-host';

vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-nonce': 'test-nonce' }) }));

// What a visitor is sent, checked without the code that built it (docs/specs/2026-12-24-growth.md
// §3). The model's own tests run the filter that made the page, so they cannot see what it misses.
// This file reads the finished HTML two other ways: a quotation finder written apart from
// `sky-words.ts`, and a list of wordings the 2026-12-24 audit took out of the guide.

/** The page as read, one block to a line: tags out, entities back, curly marks straightened. */
function visibleText(html: string): string {
  return html
    .replace(/<\/?(?:p|li|h[1-6]|dd|dt|div|section|nav|header|footer|main|ul|ol|dl)\b[^>]*>/g, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\S\n]+/g, ' ');
}

/** Lower case, marks out; a hyphenated compound stays one word. */
const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[^a-z0-9' -]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** A title as it is compared: "Style (Taylor's Version)" is "style". */
const asTitle = (text: string) => plain(text.replace(/\([^)]*\)/g, ' ').replace(/-/g, ' '));

/**
 * Names a page may put in quotation marks: her songs and albums, and two songs by other artists
 * that story headlines and the guide name.
 */
const TITLES = new Set(
  [
    ...songs().flatMap((song) => [song.track.title, song.track.facts?.release ?? '']),
    ...ERAS.flatMap((era) => [era.album, era.name, era.shortName]),
    'I Knew It, I Knew You',
    "Don't You (Forget About Me)",
  ].map(asTitle),
);

/** Quotations of three words or more that are not a title. Double marks, then single ones around whole words. */
function quotedLines(page: string): string[] {
  return page.split('\n').flatMap(quotedLinesOfBlock);
}

function quotedLinesOfBlock(text: string): string[] {
  const spans = [
    ...[...text.matchAll(/"([^"]{1,400})"/g)].map((match) => match[1]!),
    ...[
      // A single mark opens a quotation at the start of a word; "'80s" and "'tis" are not one.
      ...text.matchAll(
        /(?<=^|[\s(\[—–-])'(?!\d0s\b|tis\b)((?:[^']|'(?=[a-z]))+?)'(?=$|[\s,.;:!?)\]—–-])/gi,
      ),
    ].map((match) => match[1]!),
  ];
  return spans.filter((span) => {
    const words = plain(span).split(' ').filter(Boolean);
    return words.length >= 3 && !TITLES.has(asTitle(span));
  });
}

/**
 * Wordings the audit of 2026-12-24 found printed without quotation marks and rewrote in the seed
 * (`supabase/seed/tracks/*.mjs`). Each must stay off every page. A new entry here is a wording
 * someone found on a page: fix the seed, then pin it.
 */
const AUDITED_OUT = [
  'haters gonna hate',
  'karma is a cat',
  'are we safe yet',
  'are we clear yet',
  'love made her crazy',
  'reputation has never been worse',
  'name has never been worse',
  'come to the phone',
  'the tilted stage',
  'glitter on the floor',
  'candle wax',
  'just indifference',
  'christmas lights up',
  'take several seats',
  'spelling-is-fun',
  'love was burning red',
  'crossing lines unforgiven',
  'like a bottle of wine',
  'mercurial high',
  'single thread of gold',
  'drive his truck',
  'cheer captain',
  'kissing in the rain',
  'walls will come down',
  'casually cruel',
  'marrying the wrong girl',
  'in a crowded room',
  '32 and still growing up',
  'grow up that beautiful',
  'the road not taken looks',
  'there will be happiness again',
  'from the pedestal',
  'cryptic and machiavellian',
  'like hipsters',
  'happy-free-confused',
  'yacht-club party',
  'organic-shoes',
  'twin-flame',
  'are the foxes',
  'burnt toast',
  'loss of my life',
  'peter-losing-wendy',
  'secret gardens',
  'wise men',
  'golden-tattoo',
  'take-it-off',
  'blood-soaked gown',
  'beautiful fool',
  'for ransom',
  'modern idiots',
  'death rattle',
  'defeat themselves',
];

const songHtml = songs().map((song) => {
  const model = songPageModel(song);
  const html = renderToStaticMarkup(
    <TestHostProvider>
      <SongPage model={model} />
    </TestHostProvider>,
  );
  return {
    slug: song.slug,
    text: `${visibleText(html)} ${songPageMeta(model).description} ${songPageMeta(model).title}`,
  };
});

/** The track guide as an era page prints it: every song's note, held back or not on its own page. */
const eraNotes = ERAS.map((era) => ({
  slug: `era/${era.id}`,
  text: visibleText(
    renderToStaticMarkup(
      <TestHostProvider>
        <ul>
          {eraPageModel(era).tracks.map((track) => (
            <li key={track.slug ?? track.title}>{track.note}</li>
          ))}
        </ul>
      </TestHostProvider>,
    ),
  ),
}));

describe('no line of a song reaches a song page', () => {
  it('finds a quotation when there is one, so a clean run means something', () => {
    expect(quotedLines('She wrote "one two three four" that night.')).toEqual([
      'one two three four',
    ]);
    expect(quotedLines("She wrote 'one two three' that night.")).toEqual(['one two three']);
    expect(quotedLines('It followed "All Too Well" and "Mean" to radio.')).toEqual([]);
    expect(quotedLines("It's the fans' pick, and she's said so.")).toEqual([]);
    expect(visibleText('<p class="a">She said &quot;one two three&quot;</p>')).toContain(
      '"one two three"',
    );
  });

  it('prints no quotation of three words or more on any rendered song page, title or description', () => {
    const offenders = songHtml.flatMap((page) =>
      quotedLines(page.text).map((line) => `${page.slug}: ${line}`),
    );
    expect(offenders).toEqual([]);
  });

  it('prints none of the wordings the audit took out, on any song page', () => {
    const found = songHtml.flatMap((page) =>
      AUDITED_OUT.filter((wording) => plain(page.text).includes(wording)).map(
        (wording) => `${page.slug}: ${wording}`,
      ),
    );
    expect(found).toEqual([]);
  });

  // An era page's stories are the vault's, outside this audit; its track guide is the notes.
  it('prints none of them in an era page’s track guide either, which shows every song’s note', () => {
    const found = eraNotes.flatMap((page) =>
      AUDITED_OUT.filter((wording) => plain(page.text).includes(wording)).map(
        (wording) => `${page.slug}: ${wording}`,
      ),
    );
    expect(found).toEqual([]);
    expect(eraNotes.every((page) => page.text.trim().length > 0)).toBe(true);
  });
});
