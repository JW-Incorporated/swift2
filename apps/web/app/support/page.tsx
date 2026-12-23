import type { Metadata } from 'next';
import { SupportPage } from '@swift2/ui/reader/legal/SupportPage';
import { SiteFooter } from '@/components/longlive/SiteFooter';
import { pageMetadata } from '@/lib/longlive/page-meta';

export const metadata: Metadata = pageMetadata({
  title: 'Support — Long Live',
  description: 'How to get help with the Long Live app and website.',
  path: '/support',
});

export default function Page() {
  return <SupportPage footer={<SiteFooter />} />;
}
