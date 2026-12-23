import { SOCIAL_LINKS } from '@swift2/ui/reader/legal/lib/social';
import { CANONICAL_ORIGIN } from '../canonical-origin';

// What a search result shows for `/` (docs/decisions.md 2026-12-18). Search Console showed the
// home page found mostly for "long live" and "long live taylor swift", so the title opens on the
// site's name and says at once that this is a Taylor Swift fan site; the description says it is
// unofficial and fan-made, and what a visitor finds there.
export const HOME_TITLE = 'Long Live: a Taylor Swift fan site, every era and story';

export const HOME_DESCRIPTION =
  'Long Live is an unofficial, fan-made Taylor Swift site: every era from debut to today, the songs, the news, the lore, and who she dated when.';

// The site described for a search engine, printed on every page by the root layout. Closes the
// JSON-LD half of #653 (Nils, 2026-07-15): no structured data existed for Google to build a rich
// result from. Conservative WebSite + Organization only: no SearchAction, since the site's own
// search overlay dead-ends per Nils's separate finding (#652), and claiming a sitelinks searchbox
// that does not work would make this worse, not better.
//
// `sameAs` names the site's own social accounts, the ones its footer links (`SOCIAL_LINKS`),
// without the footer's tracking parameters. It is how a search engine learns that those
// accounts and this site are one publisher; it lists nothing the footer does not.
export const SITE_JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      name: 'Long Live',
      url: `${CANONICAL_ORIGIN}/`,
      description: HOME_DESCRIPTION,
    },
    {
      '@type': 'Organization',
      name: 'Long Live',
      url: `${CANONICAL_ORIGIN}/`,
      logo: `${CANONICAL_ORIGIN}/favicons/heart-hands-512x512.png`,
      sameAs: SOCIAL_LINKS.map((link) => link.href.split('?')[0]),
    },
  ],
};
