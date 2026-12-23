// The Sky prints no lyric, not even a line (docs/specs/2026-12-23-the-sky.md), and code cannot
// tell a lyric from any other quotation. So no quotation of three words or more reaches the sky
// at all, unless it is exactly the name of a song or an album in the track guide. The full words
// stay where the vault already prints them with their sources: the story page, The Decode, the
// Clue Web. Server-side only: the canvas is sent text this file has already been over.

/** A quotation this long is taken out. Shorter ones are names and single words. */
export const QUOTE_WORDS = 3;
/** What stands where a quotation was. */
export const ELIDED = '“…”';

// Double marks of any kind, or single marks that open at the start of a word and close at the
// end of one, so the apostrophe in "Taylor's" or "can’t" neither opens nor closes a quotation.
const QUOTED =
  /["“„«]([^"“”„«»]+)["”»]|(?<![A-Za-z0-9])['‘]((?:[^'‘’]|['’](?=[A-Za-z]))+)['’](?![A-Za-z0-9])/g;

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
    const span = (match[1] ?? match[2] ?? '').trim();
    if (isQuotation(span, known)) found.push(span);
  }
  return found;
}

/** The text with each quotation, marks and all, replaced by ELIDED. Titles and short names stay. */
export function withoutQuotes(text: string, known: ReadonlySet<string>): string {
  return text.replace(QUOTED, (whole, double?: string, single?: string) =>
    isQuotation((double ?? single ?? '').trim(), known) ? ELIDED : whole,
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

/**
 * Refuses a payload that still carries a quotation: a build fails before one is published. The
 * error says where it is (`stars.12.t`) and never repeats it.
 */
export function refuseQuotes(
  value: unknown,
  known: ReadonlySet<string>,
  name: string,
  path = '',
): void {
  if (typeof value === 'string') {
    const [span] = quotedSpans(value, known);
    if (span !== undefined)
      throw new Error(`${name} carries a quotation of ${wordCount(span)} words at ${path}`);
  } else if (value && typeof value === 'object') {
    for (const [key, entry] of Object.entries(value))
      refuseQuotes(entry, known, name, path ? `${path}.${key}` : key);
  }
}
