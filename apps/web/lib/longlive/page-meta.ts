import type { Metadata } from 'next';

// Metadata for a page with no share card of its own (`/desk`, `/support`, the legal pages, the
// notification settings).
//
// Next merges `openGraph` and `twitter` shallowly: a page that sets only `title` and
// `description` keeps its parent's whole preview. Until 2026-12-23 the root layout's preview
// carried the home page's address (`og:url` and the canonical, both `/`), so a shared `/support`
// link told Facebook it was the home page and was titled "Long Live", and a page with no
// canonical of its own (`/internal/notifications`) named the home page as its canonical. The
// home page's address now lives on the home page (`app/page.tsx`), and a plain page states its
// own here. `app/page-metadata.test.ts` holds every page route to it.

export const SITE_NAME = 'Long Live';

/**
 * The generic brand card, drawn by `app/opengraph-image.tsx`. Its size and `alt` are written out
 * (and kept equal to that file's by test) so the root layout, which imports this module for
 * `SITE_NAME`, does not load the card renderer.
 */
export const BRAND_CARD = {
  url: '/opengraph-image',
  width: 1200,
  height: 630,
  alt: 'Long Live — the Taylor Swift time machine',
};

export interface PlainPage {
  title: string;
  description: string;
  /** Site-relative path of the page itself: its canonical and its `og:url`. */
  path: string;
  robots?: Metadata['robots'];
}

export function pageMetadata({ title, description, path, robots }: PlainPage): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    ...(robots ? { robots } : {}),
    openGraph: {
      title,
      description,
      type: 'website',
      siteName: SITE_NAME,
      url: path,
      images: [BRAND_CARD],
    },
    twitter: { card: 'summary_large_image', title, description, images: [BRAND_CARD] },
  };
}
