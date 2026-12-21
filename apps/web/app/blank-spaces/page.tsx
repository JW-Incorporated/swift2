import type { Metadata, Viewport } from 'next';
import { getEra } from '@swift2/experience';

import { BlankSpacesPage } from '@/components/findable/BlankSpacesPage';
import { blankSpacesMeta } from '@/lib/longlive/blank-spaces';
import { OG_IMAGE_SIZE } from '@/lib/longlive/og-card';

// The Blank Spaces timeline as its own indexable page (docs/decisions.md 2026-12-18). The reader's
// `/?lens=love-story` stays the experience; this is the address a search engine can rank for
// "Taylor Swift dating timeline". Server-rendered from baked data only, like the era pages.

export const viewport: Viewport = { themeColor: getEra('lover').theme.bg, colorScheme: 'dark' };

export function generateMetadata(): Metadata {
  const meta = blankSpacesMeta();
  const images = [{ url: meta.ogImage.url, ...OG_IMAGE_SIZE, alt: meta.ogImage.alt }];
  // Next merges `openGraph`/`twitter` shallowly, so each is spelled out whole.
  return {
    title: meta.title,
    description: meta.description,
    alternates: { canonical: meta.path },
    openGraph: {
      title: meta.title,
      description: meta.description,
      type: 'website',
      siteName: 'Long Live',
      url: meta.path,
      images,
    },
    twitter: {
      card: 'summary_large_image',
      title: meta.title,
      description: meta.description,
      images,
    },
  };
}

export default function Page() {
  return <BlankSpacesPage />;
}
