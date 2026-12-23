import type { Metadata } from 'next';
import { LegalDocument } from '@swift2/ui/reader/legal/LegalDocument';
import { SiteFooter } from '@/components/longlive/SiteFooter';
import { PRIVACY_POLICY, legalRobots } from '@/lib/longlive/legal';
import { pageMetadata } from '@/lib/longlive/page-meta';

// The copy lives in `lib/longlive/legal.ts` — including the standing rule that
// any change to what the site collects must update it in the SAME change. This
// page is only the route.
//
// This replaces the July 2026 policy, which described a read-only app with no
// analytics and no forms. Three things shipped after it and none of them
// updated it: the feedback button (#427), the mood chat, and Vercel Web
// Analytics (#799). See #800.

export const metadata: Metadata = pageMetadata({
  title: `${PRIVACY_POLICY.title} — Long Live`,
  description: PRIVACY_POLICY.description,
  path: '/privacy',
  robots: legalRobots(),
});

export default function PrivacyPage() {
  return <LegalDocument doc={PRIVACY_POLICY} footer={<SiteFooter />} />;
}
