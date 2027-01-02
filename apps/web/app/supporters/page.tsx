import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { VAULT_THEME } from '@swift2/ui/reader/lib/theme';

import { SupporterPage } from '@/components/supporter/SupporterPage';
import { pageMetadata } from '@/lib/longlive/page-meta';
import { SUPPORTER_PATH, supporterOffer } from '@/lib/longlive/supporter';

// The supporter page (docs/specs/2026-12-24-supporter.md, docs/decisions.md 2026-12-24).
// SWITCHED OFF: it answers 404 until SUPPORTER_ENABLED and SUPPORTER_URL are set, on the owner's instruction
// (`lib/longlive/supporter.ts`). Rendered per request like every page here, so the switch is
// read when the page is asked for. Never in the sitemap and never indexed: it is a page for a
// fan who already knows the site, not one to be found by search.
//
// The title and description are made per request too, and only while the page is on. A static
// `metadata` export was sent with the 404 (review round 1): the page's title, description and
// address sat in the HTML and flight data of a page that was meant to be absent.

export const viewport: Viewport = { themeColor: VAULT_THEME.bg, colorScheme: 'dark' };

export function generateMetadata(): Metadata {
  // Off: nothing of this page's own. The 404 page's metadata stands.
  if (!supporterOffer()) return {};
  return pageMetadata({
    title: 'Keep Long Live free — Long Live',
    description:
      'Long Live is a free, fan-made Taylor Swift site, not official. How a tip helps with the running costs, and what will never be for sale.',
    path: SUPPORTER_PATH,
    robots: { index: false, follow: true },
  });
}

export default function Page() {
  const offer = supporterOffer();
  if (!offer) notFound();
  return <SupporterPage offer={offer} />;
}
