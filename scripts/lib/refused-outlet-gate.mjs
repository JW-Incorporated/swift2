// The refused-outlet gate for the seed: a gossip tabloid is never a source
// (owner rule; docs/decisions.md 2026-12-12). validate-content.mjs calls this
// for every row, so a refused outlet cannot come back as a row's link, one of
// its sources, a rumour's reporter or a photo credit.
//
// The outlets themselves are NOT listed here. The one list is
// packages/shared/src/refused-outlets.ts, shared with the news worker; this
// file only says where in a seed row to look.
import {
  creditsRefusedOutlet,
  isRefusedOutletName,
  isRefusedUrl,
} from '../../packages/shared/src/refused-outlets.ts';
import { momentKey } from './sourcing-gate.mjs';

const RULE =
  'a gossip tabloid is never a source (docs/decisions.md 2026-12-12; the list is packages/shared/src/refused-outlets.ts)';

/**
 * A label that is, or credits, a refused outlet: "TMZ", "Us Weekly (via AOL)",
 * "Page Six / Yahoo Entertainment", "Getty Images, via Us Weekly". An outlet
 * carried by another site is still that outlet.
 */
export const namesRefusedOutlet = (label) =>
  typeof label === 'string' && (isRefusedOutletName(label) || creditsRefusedOutlet(label));

const refusedLink = (url) => typeof url === 'string' && isRefusedUrl(url);
const restsOn = (text) => typeof text === 'string' && creditsRefusedOutlet(text);

/** Why one source entry is refused, or null. A moment's source keeps its link in `url`; every other record type uses `source_url`. */
export function refusedSourceReason(source, urlField = 'url') {
  if (refusedLink(source?.[urlField])) return `links a refused outlet (${source[urlField]})`;
  for (const field of ['outlet', 'publisher'])
    if (namesRefusedOutlet(source?.[field]))
      return `names a refused outlet (${field} "${source[field]}")`;
  return null;
}

/**
 * Every way a moment row uses a refused outlet as a source, as messages for
 * validate-content.mjs. Photo credits are separate (`refusedCredits`): they
 * have a list of the ones that predate the gate.
 */
export function refusedOutletFindings(item) {
  const found = [];
  if (refusedLink(item?.sourceUrl))
    found.push(
      `sourceUrl links a refused outlet (${item.sourceUrl}): ${RULE}. Point it at an established outlet that carries the story`,
    );

  const sources = item?.moment?.sources;
  for (const [i, source] of (Array.isArray(sources) ? sources : []).entries()) {
    const reason = refusedSourceReason(source);
    if (reason)
      found.push(
        `sources[${i}] ${reason}: ${RULE}. Cite an established outlet, or drop what only this one carries`,
      );
  }

  const rumors = item?.moment?.rumors ?? item?.rumors;
  for (const [i, rumor] of (Array.isArray(rumors) ? rumors : []).entries()) {
    const at = `rumors[${i}]`;
    const fix = `${RULE}. Keep a rumour only when an established outlet reports the same claim, and name that outlet`;
    if (namesRefusedOutlet(rumor?.reportedBy))
      found.push(`${at} reportedBy "${rumor.reportedBy}" is a refused outlet: ${fix}`);
    if (refusedLink(rumor?.url))
      found.push(`${at} url links a refused outlet (${rumor.url}): ${fix}`);
    for (const field of ['claim', 'note'])
      if (restsOn(rumor?.[field]))
        found.push(`${at} ${field} rests on a refused outlet's word: ${fix}`);
    const resolution = rumor?.resolution;
    if (namesRefusedOutlet(resolution?.outlet))
      found.push(`${at} resolution.outlet "${resolution.outlet}" is a refused outlet: ${RULE}`);
    if (refusedLink(resolution?.url))
      found.push(`${at} resolution.url links a refused outlet (${resolution.url}): ${RULE}`);
    if (restsOn(resolution?.note))
      found.push(`${at} resolution.note rests on a refused outlet's word: ${RULE}`);
  }
  return found;
}

/** The key a credit goes by in REFUSED_CREDIT_LEGACY, or null for a row with no slug of its own. */
export const creditKey = (file, item, credit) => {
  const key = momentKey(file, item);
  return key === null ? null : `${key} | ${credit}`;
};

/** The photo credits of a row that name a refused outlet: `[{ credit, key }]`. */
export function refusedCredits(file, item) {
  const photos = item?.moment?.photos;
  return (Array.isArray(photos) ? photos : [])
    .map((photo) => photo?.credit)
    .filter(namesRefusedOutlet)
    .map((credit) => ({ credit, key: creditKey(file, item, credit) }));
}

export const refusedCreditMessage = (credit) =>
  `photo credit "${credit}" names a refused outlet: ${RULE}. Credit the photographer or agency, or use another photo`;

// Photo credits that named a refused outlet the day the gate went up
// (2026-12-12). Each is a photo taken from a tabloid's page: what to do with
// the photo is the owner's call, so the gate does not force it, and these stay
// listed until that call is made. Same ratchet as PHOTO_HOST_LEGACY
// (scripts/lib/photo-host-gate.mjs):
//   * NEVER add a line to make a build pass. A new photo needs a credit that
//     is not a refused outlet.
//   * A line whose photo is gone or re-credited must be REMOVED:
//     validate-content.mjs errors on a stale line, so the list only shrinks.
export const REFUSED_CREDIT_LEGACY = new Set([
  '1989.mjs#calvin-harris-and-taylor-go-public-at-the-billboard-music-awards | Getty Images, via Us Weekly',
  'lover.mjs#city-of-lover-paris | Dave Hogan, via HollywoodLife',
  'lover.mjs#the-full-call-leaks-and-she-was-telling-the-truth | Rex, via HollywoodLife',
  'midnights.mjs#the-game-the-world-decided-made-it-official | TMZ.com',
  'midnights.mjs#the-game-the-world-decided-made-it-official | X/@paytonsun, via TMZ',
  'midnights.mjs#a-wordless-snl-cameo-then-dinner-at-nobu | TMZ',
  'midnights.mjs#a-girls-only-night-out-on-bond-street | TMZ',
  'midnights.mjs#a-golf-cart-date-night-in-singapore-mid-eras-tour | TMZ (Getty composite)',
  'the-life-of-a-showgirl.mjs#showgirl-newlyweds-rumored-dog-wendy | Backgrid, via TMZ',
  'the-life-of-a-showgirl.mjs#showgirl-newlyweds-rumored-dog-wendy | TMZ',
  'the-life-of-a-showgirl.mjs#showgirl-wedding-bands-first-look | SplashNews.com, via TMZ',
  'the-life-of-a-showgirl.mjs#first-newlywed-appearance-juju-wedding | TMZ.com',
  'the-life-of-a-showgirl.mjs#showgirl-first-solo-outing-since-wedding-london | Page Six, via Yahoo',
  'the-life-of-a-showgirl.mjs#showgirl-sisk-jacobs-wedding-navy-costarellos | SplashNews.com, via TMZ',
  'the-life-of-a-showgirl.mjs#showgirl-imagination-library-donation | TMZ',
  'tortured-poets.mjs#unseen-at-the-eagles-rematch-then-photographed-at-mahomes-birthday | Kane Brown / Instagram, via TMZ',
  'tortured-poets.mjs#vmas-2024-seven-wins | MTV footage (via Page Six / YouTube)',
  'tortured-poets.mjs#a-second-straight-nyc-date-night-hand-in-hand | Backgrid, via TMZ',
  'tortured-poets.mjs#a-plaid-vivienne-westwood-corset-for-monday-night-football | Getty Images, via TMZ',
  'tortured-poets.mjs#a-field-kiss-after-the-afc-championship-win | David Eulitt/Getty Images, via Us Weekly',
]);
