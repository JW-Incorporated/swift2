// Which picture a story brings to a pair, and whether a person has looked at it. No rule can see a
// broadcaster's logo or a night that is not this one, so a pair is ready only when both its photos
// stand in photo-looks.json as ok for that very story. The file is keyed by the photo's address:
// `{ ok, why, stories }`, where `stories` are the slugs (live: the ids) it was judged for. An ok
// always names them; a "not ok" without them counts for every story, as a logo does. Look at the
// picture itself before writing a line there.
import { readFileSync } from 'node:fs';
import { isRefusedCreditLine, isRefusedImageUrl } from '../../../packages/shared/src/refused-outlets.ts';

export const PHOTO_LOOKS = JSON.parse(readFileSync(new URL('./photo-looks.json', import.meta.url), 'utf8'));

const isHttps = (url) => typeof url === 'string' && url.startsWith('https://');
/** The vault's own words for a picture that stands in for the moment. */
const STAND_IN_KINDS = new Set(['archival', 'reference']);
/** Older rows say it in the credit instead: "archival, era context; not the Paisley tour". */
const STAND_IN = /\b(?:era context|archival|file photo|reference (?:photo|image)|representative|stand-?in|not (?:the|from|at)\b)/i;

const RANK = { approved: 0, 'needs-look': 1 };

function checkOf(url, story, looks) {
  const look = Object.hasOwn(looks, url) ? looks[url] : null;
  const here = look?.stories?.includes(story) ?? false;
  if (look?.ok === false && (here || !look.stories)) return { state: 'rejected', why: look.why };
  if (look?.ok === true && here) return { state: 'approved', why: look.why };
  return { state: 'needs-look', why: null };
}

/**
 * `{ photo, photoCheck }`: the best picture that is not refused and not rejected, an approved one
 * first and one of the moment itself before a stand-in. `photo` is null when none is left.
 */
export function choosePhoto(candidates, story, looks = PHOTO_LOOKS) {
  const ours = candidates
    .filter(({ url, credit }) => isHttps(url) && !isRefusedImageUrl(url) && !isRefusedCreditLine(credit))
    .map(({ url, credit = null, caption = null, kind = null }) => ({
      photo: { url, credit, caption, kind, standIn: STAND_IN_KINDS.has(kind) || STAND_IN.test(`${credit} ${caption}`) },
      photoCheck: { url, ...checkOf(url, story, looks) },
    }));
  const [best] = ours
    .filter(({ photoCheck }) => photoCheck.state !== 'rejected')
    .sort((a, b) => RANK[a.photoCheck.state] - RANK[b.photoCheck.state] || a.photo.standIn - b.photo.standIn);
  if (best) return best;
  return { photo: null, photoCheck: ours[0]?.photoCheck ?? { url: null, state: 'no-photo', why: null } };
}
