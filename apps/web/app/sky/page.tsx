import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { VAULT_THEME } from '@swift2/ui/reader/lib/theme';

import { JsonLd } from '@/components/findable/JsonLd';
import { SkyPage } from '@/components/sky/SkyPage';
import { skyJsonLd, skyMeta } from '@/lib/longlive/sky-page';

// The Sky (docs/specs/2026-12-23-the-sky.md, docs/decisions.md 2026-12-23): every story in the
// vault as a star in one galaxy. The page is server-rendered from baked data and lists every
// story as a link; the canvas over it is loaded on demand (`components/sky/SkyStage`).

export const viewport: Viewport = { themeColor: VAULT_THEME.bg, colorScheme: 'dark' };

export function generateMetadata(): Metadata {
  const meta = skyMeta();
  const images = [meta.ogImage];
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

export default async function Page() {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  return (
    <>
      <JsonLd data={skyJsonLd()} nonce={nonce} />
      <SkyPage />
    </>
  );
}
