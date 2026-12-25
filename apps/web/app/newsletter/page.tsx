import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';

import { NewsletterPage } from '@/components/findable/NewsletterPage';
import { newsletterOn, signupState } from '@/lib/longlive/newsletter';
import { SITE_NAME, pageMetadata } from '@/lib/longlive/page-meta';
import { NEWSLETTER_NAME, NEWSLETTER_PATH, weeklyDigest } from '@/lib/longlive/weekly-digest';

// The weekly email's sign-up page (docs/specs/2026-12-24-audience.md §5).
// Switched off: a 404 unless `newsletterOn()` (the `NEWSLETTER_ENABLED` switch
// and the email service's key, both in the site's environment). Rendered per
// request like every page here, from baked vault data and the server's clock.

export const viewport: Viewport = { colorScheme: 'dark' };

// A function, not a static `metadata` export: Next writes a page's metadata
// into the response even when the page itself answers 404, so a static export
// would print the email's name and this address on the "not found" page.
// Off, the page says nothing of its own.
export function generateMetadata(): Metadata {
  if (!newsletterOn()) return {};
  return pageMetadata({
    title: `${NEWSLETTER_NAME}: this week in Taylor Swift history, by email — ${SITE_NAME}`,
    description:
      'A free weekly email from Long Live: what happened on each date of the week in Taylor Swift history, and what is new in the vault. Fan-made, unofficial, one click to unsubscribe.',
    path: NEWSLETTER_PATH,
  });
}

type Search = { searchParams: Promise<{ signup?: string | string[] }> };

export default async function Page({ searchParams }: Search) {
  if (!newsletterOn()) notFound();
  const { signup } = await searchParams;
  return <NewsletterPage digest={weeklyDigest(new Date())} state={signupState(signup)} />;
}
