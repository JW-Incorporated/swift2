// The content gate of a reel. The stage records what each film showed a viewer
// five times a second; this reads only the seconds the reel uses. Anything the
// site itself labels as less than confirmed, a photo from a refused outlet, or
// a topic social may not touch stops the render.
import { isRefusedImageUrl } from '../../../packages/shared/src/refused-outlets.ts';

/** The site's own words for a story that is not settled (confidence chips, live cards, theory marks). */
const UNSETTLED =
  /\b(?:unconfirmed|rumou?r|fan theory|debunked|never confirmed|reported by|speculat\w+)\b/i;
/** Guardrail 4's blocklist, as words that would put it on screen. */
const OFF_LIMITS =
  /\b(?:pregnan\w*|miscarr\w*|eating disorder|sexual\w*|assault\w*|lawsuit|arrest\w*|stalk\w*|funeral|died|killed|terror\w*|overdose|rehab)\b/i;
/** The site's era heroes quote a lyric; filming hides it, and this proves it. */
const MAX_REEL_WORDS = 8;

/** The picture behind a Next image address. */
export function originalImageUrl(src) {
  try {
    const url = new URL(src, 'https://www.longlivets.com');
    return url.pathname === '/_next/image'
      ? new URL(url.searchParams.get('url'), url).href
      : url.href;
  } catch {
    return src;
  }
}

const around = (text, match) =>
  text
    .slice(Math.max(0, match.index - 50), match.index + match[0].length + 50)
    .replace(/\s+/g, ' ');

/** Findings for the used seconds of every film: `used` is timeline.mjs usedFilm(). */
export function auditFilms(used, films) {
  const found = new Set();
  for (const [scene, spans] of Object.entries(used)) {
    for (const look of films[scene].audit) {
      if (!spans.some(([from, to]) => look.at >= from - 0.21 && look.at <= to + 0.21)) continue;
      for (const [why, pattern] of [
        ['an unsettled story', UNSETTLED],
        ['an off-limits topic', OFF_LIMITS],
      ]) {
        const match = pattern.exec(look.text);
        if (match)
          found.add(
            `scene "${scene}" shows ${why} at ${look.at.toFixed(1)} s: "${around(look.text, match)}"`,
          );
      }
      for (const src of look.images)
        if (isRefusedImageUrl(originalImageUrl(src)))
          found.add(`scene "${scene}" shows a refused outlet's photo: ${originalImageUrl(src)}`);
    }
  }
  return [...found];
}

const ALBUMS =
  /^(taylor-swift|fearless|speak-now|red|1989|reputation|lover|folklore|evermore|midnights|the-tortured-poets|the-life-of-a-showgirl)-/;
const ALBUM_OF = {
  debut: 'taylor-swift',
  ttpd: 'the-tortured-poets',
  tloas: 'the-life-of-a-showgirl',
};

/** Findings for story cards under the wrong era: a card belongs to its era and does not open with another album. */
export function auditStories(reel) {
  const found = new Set();
  for (const { scene } of reel.shots) {
    const { scene: kind, era, item } = reel.scenes[scene] ?? {};
    if (kind !== 'story-card') continue;
    const [home, slug] = [`vault-${era}-`, item.slice(`vault-${era}-`.length)];
    const album = ALBUMS.exec(slug)?.[1];
    if (!item.startsWith(home)) found.add(`scene "${scene}" shows ${item} under ${era}`);
    else if (album && album !== (ALBUM_OF[era] ?? era))
      found.add(`scene "${scene}" opens with ${album} under ${era}`);
  }
  return [...found];
}

/** Findings for the words a reel adds: short, inside the safe area, long enough on screen to read. */
export function auditText(reel, { perBeat, safe }) {
  const found = [];
  for (const item of reel.text ?? []) {
    const line = item.lines.join(' ').replaceAll('*', '');
    const words = line.split(/\s+/).length;
    const size = item.size ?? 150;
    const bottom = (item.y ?? 420) + item.lines.length * size;
    if (words > MAX_REEL_WORDS)
      found.push(`"${line}" is ${words} words; ${MAX_REEL_WORDS} at most`);
    if (size < 64) found.push(`"${line}" is ${size}px; 64 at least`);
    if ((item.y ?? 420) < safe.top || bottom > safe.bottom)
      found.push(
        `"${line}" sits at ${item.y ?? 420}-${bottom}px, outside the safe ${safe.top}-${safe.bottom}px`,
      );
    const seconds = (item.len - (item.step ?? 0) * (words - 1)) * perBeat;
    if (seconds < 0.25 + words * 0.11)
      found.push(`"${line}" is whole for only ${seconds.toFixed(2)} s`);
    if (UNSETTLED.test(line) || OFF_LIMITS.test(line))
      found.push(`"${line}" uses a word social may not`);
  }
  return found;
}
