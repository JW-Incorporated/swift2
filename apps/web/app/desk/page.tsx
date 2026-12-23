import type { Metadata } from 'next';
import { DeskPage } from '@swift2/ui/reader/legal/DeskPage';
import { SiteFooter } from '@/components/longlive/SiteFooter';
import { pageMetadata } from '@/lib/longlive/page-meta';

export const metadata: Metadata = pageMetadata({
  title: 'Meet the desk — Long Live',
  description: 'The four editorial characters who write Long Live: Theo, Loren, Vera and Deb.',
  path: '/desk',
});

export default function Page() {
  return <DeskPage footer={<SiteFooter />} />;
}
