import type { ReactNode } from 'react';
import type { Metadata, Viewport } from 'next';
import { headers } from 'next/headers';
import { SiteAnalytics } from '@/components/SiteAnalytics';
import fontManifest from '@swift2/ui/fonts/fonts.manifest.json';
import { HOME_DESCRIPTION, HOME_TITLE } from '@/lib/longlive/home-meta';
import { inAppPlatformFromUserAgent } from '@/lib/longlive/in-app';
import { SITE_NAME } from '@/lib/longlive/page-meta';
import { WebHostProvider } from '@/lib/host-adapter-provider';
import '@/lib/longlive/vault-wiring';
import '@swift2/ui/fonts/fonts.web.css';
import './globals.css';

// metadataBase closes part of the #653 SEO gap (Nils, 2026-07-15): every
// page's canonical resolves against www.longlivets.com, the real production
// host (docs/deploy.md), not the redirecting bare domain.
//
// No address here. Whatever this object says is inherited by every page that
// does not replace it, so it must be true of all of them. It used to carry
// the home page's canonical and og:url (`/`): `/support` and `/desk` then
// told Facebook they were the home page, and a page with no canonical of its
// own named the home page as its canonical. The home page states its own
// address in `app/page.tsx`; `app/page-metadata.test.ts` holds every page.
export const metadata: Metadata = {
  metadataBase: new URL('https://www.longlivets.com'),
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
  openGraph: {
    title: 'Long Live',
    description: 'Step into any era of Taylor Swift’s career and discover the lore.',
    type: 'website',
    siteName: SITE_NAME,
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Long Live',
    description: 'Step into any era of Taylor Swift’s career and discover the lore.',
  },
  // Google Search Console property verification (HTML-tag method, added
  // 2026-07-24 setting up the property for the first time — no property
  // existed before this). Chosen over the DNS-record method since it ships
  // through the normal deploy path rather than needing registrar access.
  // Do not remove: Search Console re-checks this tag periodically and
  // un-verifies the property if it disappears.
  verification: {
    google: 'h3r6ptt1df72mDjumVEE1aCth8SI3NFDFBddJSctudk',
  },
  icons: {
    icon: [
      { url: '/favicons/heart-hands-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicons/heart-hands-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicons/heart-hands-48x48.png', sizes: '48x48', type: 'image/png' },
      { url: '/favicons/heart-hands-192x192.png', sizes: '192x192', type: 'image/png' },
      { url: '/favicons/heart-hands-512x512.png', sizes: '512x512', type: 'image/png' },
      { url: '/favicons/heart-hands.svg', type: 'image/svg+xml' },
    ],
    apple: [{ url: '/favicons/heart-hands-180x180.png', sizes: '180x180', type: 'image/png' }],
    shortcut: ['/favicon.ico'],
  },
  manifest: '/favicons/site.webmanifest',
};

export const viewport: Viewport = {
  themeColor: '#0c0c0c',
  colorScheme: 'dark',
};

// Closes the JSON-LD half of #653 (Nils, 2026-07-15): no structured data
// existed for Google to build a rich result from. Conservative WebSite +
// Organization only — no SearchAction, since the site's own search overlay
// dead-ends per Nils's separate finding (#652); claiming a working
// sitelinks searchbox that doesn't work would make this worse, not better.
const jsonLd = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      name: 'Long Live',
      url: 'https://www.longlivets.com/',
      description: HOME_DESCRIPTION,
    },
    {
      '@type': 'Organization',
      name: 'Long Live',
      url: 'https://www.longlivets.com/',
      logo: 'https://www.longlivets.com/favicons/heart-hands-512x512.png',
    },
  ],
};

const ABOVE_FOLD_FONT = /^\/fonts\/(inter|playfair-display)\./;

export default async function RootLayout({ children }: { children: ReactNode }) {
  const hdrs = await headers();
  const nonce = hdrs.get('x-nonce') ?? undefined;
  const inAppPlatform = inAppPlatformFromUserAgent(hdrs.get('user-agent'));

  return (
    <html lang="en" className="bg-bg" {...(inAppPlatform ? { 'data-app': inAppPlatform } : {})}>
      <head>
        {fontManifest.preload.filter((href) => ABOVE_FOLD_FONT.test(href)).map((href) => (
          <link
            key={href}
            rel="preload"
            href={href}
            as="font"
            type="font/woff2"
            crossOrigin="anonymous"
          />
        ))}
      </head>
      <body>
        <script
          nonce={nonce}
          type="application/ld+json"
          // Static, hardcoded object with no user input — safe without extra
          // escaping, but stripping `<` defensively costs nothing.
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c'),
          }}
        />
        <WebHostProvider>{children}</WebHostProvider>
        <SiteAnalytics />
      </body>
    </html>
  );
}
