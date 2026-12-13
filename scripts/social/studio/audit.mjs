// The content gate of a reel. The stage records what each film showed a viewer
// five times a second; this reads only the seconds the reel uses. Anything the
// site itself labels as less than confirmed, a photo from a refused outlet, or
// a topic social may not touch stops the render. It is the second net: what the
// archive says about each story is checked first, by stories.mjs.
import { isRefusedImageUrl } from '../../../packages/shared/src/refused-outlets.ts';
import { cardFault, unfitTitles } from './standing.mjs';
import { blockedTopic } from './topics.mjs';

/** The site's own words for a story that is not settled, and the press's. */
const UNSETTLED =
  /\b(?:unconfirmed|not confirmed|never confirmed|unverified|rumou?r(?:s|ed)?|alleged(?:ly)?|reported(?:ly)?|fan theory|debunked|speculat\w+)\b/i;
const BANNER =
  /\b(?:we use cookies|accept (?:all )?cookies|cookie (?:policy|preferences|settings)|your privacy choices)\b/i;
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

/**
 * Findings for the used seconds of every film: `used` is timeline.mjs usedFilm(). With an archive, every story
 * seen on screen is looked up too, so one the timeline never named cannot slip in.
 */
export function auditFilms(used, films, archive) {
  const found = new Set();
  const unfit = archive ? unfitTitles(archive) : new Map();
  for (const [scene, spans] of Object.entries(used)) {
    for (const look of films[scene].audit) {
      if (!spans.some(([from, to]) => look.at >= from - 0.21 && look.at <= to + 0.21)) continue;
      const topic = blockedTopic(look.text);
      for (const [why, match] of [
        ['an unsettled story', UNSETTLED.exec(look.text)],
        ['a cookie banner', BANNER.exec(look.text)],
        [topic?.topic, topic?.match],
      ])
        if (match)
          found.add(
            `scene "${scene}" shows ${why} at ${look.at.toFixed(1)} s: "${around(look.text, match)}"`,
          );
      for (const id of archive ? (look.items ?? []) : []) {
        const why = cardFault(id, archive);
        if (why) found.add(`scene "${scene}" shows ${id}, which ${why}`);
      }
      for (const line of look.text.split(' · ')) {
        const why = unfit.get(line.replace(/\s+/g, ' ').trim());
        if (why) found.add(`scene "${scene}" names the story "${line}", which ${why}`);
      }
      for (const src of look.images)
        if (isRefusedImageUrl(originalImageUrl(src)))
          found.add(`scene "${scene}" shows a refused outlet's photo: ${originalImageUrl(src)}`);
    }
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
    if (UNSETTLED.test(line) || blockedTopic(line))
      found.push(`"${line}" uses a word social may not`);
  }
  return found;
}
