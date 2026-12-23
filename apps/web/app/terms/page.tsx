import type { Metadata } from 'next';
import { LegalDocument } from '@swift2/ui/reader/legal/LegalDocument';
import { SiteFooter } from '@/components/longlive/SiteFooter';
import { TERMS_OF_USE, legalRobots } from '@/lib/longlive/legal';
import { pageMetadata } from '@/lib/longlive/page-meta';

// Copy lives in `lib/longlive/legal.ts`. New route for #800 — the LEGAL launch
// gate asked for a privacy policy AND terms; only the privacy route existed.
// The terms also carry the unaffiliated-fan-project position, the third-party
// rights/credit stance, and the takedown contact path.

export const metadata: Metadata = pageMetadata({
  title: `${TERMS_OF_USE.title} — Long Live`,
  description: TERMS_OF_USE.description,
  path: '/terms',
  robots: legalRobots(),
});

export default function TermsPage() {
  return <LegalDocument doc={TERMS_OF_USE} footer={<SiteFooter />} />;
}
