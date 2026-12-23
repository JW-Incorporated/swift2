// The Sky prints no lyric, not even a line (docs/specs/2026-12-23-the-sky.md), and code cannot
// tell a lyric from any other quotation. So no quotation of three words or more reaches the sky
// at all, unless it is exactly the name of an album or of a song the site already lists (the track
// guide, and the songs the vault's videos are of: `knownTitles()` in `sky.ts`). The full words
// stay where the vault already prints them with their sources: the story page, The Decode, the
// Clue Web. Server-side only: the canvas is sent text this file has already been over.

/** A quotation this long is taken out. Shorter ones are names and single words. */
export const QUOTE_WORDS = 3;
/** What stands where a quotation was. */
export const ELIDED = '“…”';

// Four ways a quotation is marked, each with its span as one group:
//   „…“  low double marks, which close on the mark English opens with
//   "…" “…” «…»  the other double marks
//   ‚…‘  low single marks
//   '…' ‘…’  single marks that open at the start of a word and close at the end of one, so the
//            apostrophe in "Taylor's" or "can’t" neither opens nor closes a quotation
const QUOTED = new RegExp(
  [
    '„([^„“”"]+)[“”"]',
    '["“«]([^"“”„«»]+)["”»]',
    "‚((?:[^‚‘’']|[’'](?=[A-Za-z]))+)[‘’'](?![A-Za-z0-9])",
    "(?<![A-Za-z0-9])['‘]((?:[^'‘’]|['’](?=[A-Za-z]))+)['’](?![A-Za-z0-9])",
  ].join('|'),
  'g',
);
const GROUPS = 4;

/** The span a match holds: whichever of its groups matched. */
const spanOf = (groups: readonly unknown[]): string =>
  String(groups.slice(0, GROUPS).find((group) => typeof group === 'string') ?? '').trim();

/** A title as it is compared: no case, no punctuation, and no "(Taylor's Version)" after it. */
export function titleKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[([][^)\]]*[)\]]/g, ' ')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const wordCount = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

function isQuotation(span: string, known: ReadonlySet<string>): boolean {
  return wordCount(span) >= QUOTE_WORDS && !known.has(titleKey(span));
}

/** The quotations in a text: quoted, three words or more, and not a title in `known`. */
export function quotedSpans(text: string, known: ReadonlySet<string>): string[] {
  const found: string[] = [];
  for (const match of text.matchAll(QUOTED)) {
    const span = spanOf(match.slice(1));
    if (isQuotation(span, known)) found.push(span);
  }
  return found;
}

/** The text with each quotation, marks and all, replaced by ELIDED. Titles and short names stay. */
export function withoutQuotes(text: string, known: ReadonlySet<string>): string {
  return text.replace(QUOTED, (whole: string, ...groups: unknown[]) =>
    isQuotation(spanOf(groups), known) ? ELIDED : whole,
  );
}

/**
 * A headline for the sky. Its quotations are taken out; when fewer than two words are left (the
 * headline was the quotation), `fallback` stands in, a plain line built from dates and names.
 */
export function quietTitle(text: string, known: ReadonlySet<string>, fallback: string): string {
  const quiet = withoutQuotes(text, known);
  if (quiet === text) return text;
  const left = quiet.replaceAll(ELIDED, ' ').match(/[A-Za-z0-9]+/g) ?? [];
  return left.length < 2 ? fallback : quiet;
}

/** Every string anywhere inside a value, for a check over a whole payload. */
export function everyString(value: unknown, into: string[] = []): string[] {
  if (typeof value === 'string') into.push(value);
  else if (Array.isArray(value)) for (const entry of value) everyString(entry, into);
  else if (value && typeof value === 'object')
    for (const entry of Object.values(value)) everyString(entry, into);
  return into;
}
