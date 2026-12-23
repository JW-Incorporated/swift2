import { hash, type Mark } from './daily-game';

// How Long Story Short keeps a day's answer out of the page (docs/specs/2026-12-23-daily-game.md).
//
// The game marks a try with no network, so the page has to carry enough to tell a right place
// from a wrong one. It carries that in a form nobody can read in "view source":
//
// - `placeCheck`: for each card, a hash of the card and its true place. A try is marked by
//   hashing each card with the place it was put in and comparing. The places are never stored.
// - `seal`: text scrambled with a key. The day's board is sealed with the day. The reveal (the
//   dates, the eras, the links) is sealed with the true order, so it opens once the player has
//   found the order, or has used every try.
//
// This is a curtain, not a safe. Whoever runs the page's own code against all 120 orders can
// find the answer, as they could in any game that marks offline. What it stops is the answer
// being readable in the page source, in the network tab or in localStorage.

/** The hash that stands for "this card belongs in this place". */
export function placeCheck(seed: string, slug: string, place: number): number {
  return hash(`${seed}|${slug}|${place}`);
}

/**
 * The seed and the checks for an answer. The seed is bumped until, for every card, its five
 * place hashes differ, so a wrong place can never be read as the right one.
 */
export function makeChecks(
  dayKey: string,
  answer: string[],
): { seed: string; checks: Record<string, number> } {
  for (let bump = 0; ; bump += 1) {
    const seed = `${dayKey}|${bump}`;
    const distinct = answer.every(
      (slug) =>
        new Set(answer.map((_, place) => placeCheck(seed, slug, place))).size === answer.length,
    );
    if (!distinct) continue;
    const checks: Record<string, number> = {};
    answer.forEach((slug, place) => {
      checks[slug] = placeCheck(seed, slug, place);
    });
    return { seed, checks };
  }
}

/** Mark a try from the checks alone: in place, one place away, or further. */
export function markByChecks(
  guess: string[],
  checks: Record<string, number>,
  seed: string,
): Mark[] {
  return guess.map((slug, place) => {
    const check = checks[slug];
    if (check === undefined) return 'miss';
    if (placeCheck(seed, slug, place) === check) return 'hit';
    const beside =
      (place > 0 && placeCheck(seed, slug, place - 1) === check) ||
      (place < guess.length - 1 && placeCheck(seed, slug, place + 1) === check);
    return beside ? 'near' : 'miss';
  });
}

/** The true order, worked out by trying every place for every card. Used once the day is over. */
export function answerFromChecks(
  slugs: string[],
  checks: Record<string, number>,
  seed: string,
): string[] | undefined {
  const answer: (string | undefined)[] = slugs.map(() => undefined);
  for (const slug of slugs) {
    const place = slugs.findIndex((_, at) => placeCheck(seed, slug, at) === checks[slug]);
    if (place < 0 || answer[place] !== undefined) return undefined;
    answer[place] = slug;
  }
  return answer.every((slug) => slug !== undefined) ? (answer as string[]) : undefined;
}

/** The key the reveal is sealed with: the day and the five cards in their true order. */
export function revealKey(dayKey: string, answer: string[]): string {
  return `reveal|${dayKey}|${answer.join('|')}`;
}

/** The key a day's board is sealed with. */
export function boardKey(dayKey: string): string {
  return `board|${dayKey}`;
}

/** A stream of bytes from a key (mulberry32 over the key's hash). The same on every engine. */
function byteStream(key: string): () => number {
  let state = hash(key) ^ Math.imul(hash(`${key}|salt`), 0x9e3779b1);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) & 0xff;
  };
}

/** JSON in plain ASCII: every other character is written as a `\uXXXX` escape. */
function asciiJson(value: unknown): string {
  return JSON.stringify(value).replace(
    /[\u007f-￿]/g,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}

const hex8 = (n: number) => n.toString(16).padStart(8, '0');

/** Seal a value with a key. The result is base64 text. */
export function seal(value: unknown, key: string): string {
  const json = asciiJson(value);
  const plain = hex8(hash(json)) + json;
  const next = byteStream(key);
  let bytes = '';
  for (let i = 0; i < plain.length; i += 1) {
    bytes += String.fromCharCode(plain.charCodeAt(i) ^ next());
  }
  return btoa(bytes);
}

/** Open a sealed value. Undefined for the wrong key or a damaged value; never throws. */
export function unseal(sealed: string, key: string): unknown {
  try {
    const bytes = atob(sealed);
    const next = byteStream(key);
    let plain = '';
    for (let i = 0; i < bytes.length; i += 1) {
      plain += String.fromCharCode(bytes.charCodeAt(i) ^ next());
    }
    const json = plain.slice(8);
    if (plain.slice(0, 8) !== hex8(hash(json))) return undefined;
    return JSON.parse(json) as unknown;
  } catch {
    return undefined;
  }
}
