import { getEra, type ContentItem, type EraId } from '@swift2/experience';

/**
 * Which album a story is about, for the "Get the record" slot (story-shop.ts,
 * docs/specs/2026-12-24-affiliate.md). Pure text rules over the story's own headline and summary.
 */

/** Typographic quotes as typed ones, so a name reads the same however it was keyed in. */
export const straight = (text: string) =>
  text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');

/**
 * How a headline or summary names each album. Case matters where the name is also a word ("Red",
 * "Lover"); the lower-case titles are read either way. The debut is absent: it is her own name.
 */
const ALBUM_NAMES: readonly (readonly [eraId: EraId, names: string, flags: string])[] = [
  ['fearless', 'Fearless', ''],
  ['speak-now', 'Speak Now', ''],
  ['red', 'Red', ''],
  ['1989', '1989', ''],
  ['reputation', 'reputation', 'i'],
  ['lover', 'Lover', ''],
  ['folklore', 'folklore', 'i'],
  ['evermore', 'evermore', 'i'],
  ['midnights', 'Midnights', ''],
  ['ttpd', 'The Tortured Poets Department|Tortured Poets|TTPD', ''],
  ['tloas', 'The Life of a Showgirl|Showgirl', ''],
];
/** After an album's name, these make it a period or a tour, not the record. */
const NOT_THE_RECORD_AFTER = /^(?:[ -]eras?|(?: world| stadium)? tour| fest)(?![a-z])/i;
/** Before an album's name, these make it a point in time or another record's rival, not the subject. */
const NOT_THE_RECORD_BEFORE =
  /\b(?:since|after|before|than|past|pass(?:es|ed)?|beats?|tops|topped|overtakes?|overtook|dethrones?|replaces?|(?:held|left|kept) off|cut from)\s+["']?$/i;
/** A film, a soundtrack, someone else's band: work she is part of that is not one of her albums. */
const NOT_HER_RECORD = /\b(?:soundtrack|film|movie|musical|documentary|Big Red Machine)\b/i;
/** A story about one edition of an album: the shelf may hold another, without the songs it is about. */
const ANOTHER_EDITION = /\b(?:edition|encore|anthology)\b/i;
/** The one edition a story can be about without its headline saying so: read for in the body too. */
const ENCORE = /\bencore\b/i;

/** Each album a text names: true when at least one mention is the record itself. */
function albumsNamed(text: string): Map<EraId, boolean> {
  const named = new Map<EraId, boolean>();
  for (const [eraId, names, flags] of ALBUM_NAMES) {
    const mention = new RegExp(`(?<![A-Za-z0-9])(?:${names})(?![A-Za-z0-9])`, `g${flags}`);
    for (const found of text.matchAll(mention)) {
      const record =
        !NOT_THE_RECORD_BEFORE.test(text.slice(0, found.index)) &&
        !NOT_THE_RECORD_AFTER.test(text.slice(found.index + found[0].length));
      named.set(eraId, (named.get(eraId) ?? false) || record);
    }
  }
  return named;
}

/**
 * The era whose album a story is about. Undefined leaves the slot off, and that is the answer
 * whenever the story is not plainly about one record of hers. A wrong record beside a story is
 * worse than no slot, so the rule is narrow on purpose:
 *  - headline and summary together name exactly one album, and the HEADLINE names it as a record:
 *    not "the Red era", not "the 1989 World Tour", not "her first since 1989". A body, and even a
 *    summary, names albums in passing too often to count as the subject;
 *  - neither names a film, a soundtrack or another act's project, nor one edition of the album,
 *    and the body does not mention an encore (a song from the expanded edition is not on the
 *    standard pressing);
 *  - a story that mentions a re-recording gets it only when the headline names that re-recorded
 *    album, whichever era the story is filed in;
 *  - any other story gets only its own era's album, and only when dated on or before the era's
 *    last day: a single from the next album, filed before its era opens, gets nothing.
 */
export function albumEraOf(story: ContentItem): EraId | undefined {
  const title = straight(story.title);
  const head = `${title}\n${straight(story.summary)}`;
  if (NOT_HER_RECORD.test(head) || ANOTHER_EDITION.test(head)) return undefined;
  if (ENCORE.test(story.body.join('\n'))) return undefined;
  const [eraId, ...others] = albumsNamed(head).keys();
  if (!eraId || others.length > 0 || !albumsNamed(title).get(eraId)) return undefined;
  if (head.includes("(Taylor's Version)")) {
    const album = ALBUM_NAMES.find(([id]) => id === eraId)?.[1];
    return title.includes(`${album} (Taylor's Version)`) ? eraId : undefined;
  }
  return eraId === story.eraId && story.date <= getEra(eraId).end ? eraId : undefined;
}
