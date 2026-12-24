import { ERAS } from '@swift2/experience';
import { TRACKS_RAW } from './tracks';

// The no-lyrics rule of Long Story Short (docs/specs/2026-12-23-daily-game.md), for headlines.
// Server only: it reads the track guide.

const plain = (text: string) =>
  text
    .toLowerCase()
    .replace(/\s*[([][^)\]]*[)\]]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

let works: Set<string> | undefined;
/** Every song and album title the vault's track guide knows, plain-spelled. */
function workTitles(): Set<string> {
  works ??= new Set([
    ...ERAS.map((era) => plain(era.album)),
    ...Object.values(TRACKS_RAW).flatMap((tracks) => tracks.map((track) => plain(track.title))),
  ]);
  return works;
}

const DOUBLE_QUOTED = /["\u201c]([^"\u201d]*)["\u201d]/g;
const SINGLE_OPEN = /(?:^|[\s(\u2014:-])['\u2018]/g;
const SINGLE_CLOSE = /['\u2019](?![A-Za-z])/g;

/** The quoted spans of a headline. Undefined when a quote opens and never closes. */
export function quotedSpans(title: string): string[] | undefined {
  const spans = [...title.matchAll(DOUBLE_QUOTED)].map((match) => match[1] ?? '');
  const rest = title.replace(DOUBLE_QUOTED, ' ');
  if (/["\u201c\u201d]/.test(rest)) return undefined;
  for (const open of rest.matchAll(SINGLE_OPEN)) {
    const from = open.index + open[0].length;
    SINGLE_CLOSE.lastIndex = from;
    const close = SINGLE_CLOSE.exec(rest);
    if (!close) return undefined;
    spans.push(rest.slice(from, close.index));
  }
  return spans;
}

/**
 * Keeps quoted lines off the cards. A headline may quote a song's own words, and nothing here
 * can tell a quoted line from a quoted remark, so a headline is only used when everything it
 * puts in quotation marks is the title of a song or an album the track guide lists. This is a
 * rule about quotation marks: a headline's unquoted words are the vault's own, written and
 * reviewed under the site's no-lyrics rule, and are not checked again here.
 */
export function quotesOnlyTitles(title: string): boolean {
  const spans = quotedSpans(title);
  return spans !== undefined && spans.every((span) => workTitles().has(plain(span)));
}
