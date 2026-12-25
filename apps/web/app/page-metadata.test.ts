import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Metadata } from 'next';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { OG_IMAGE_SIZE } from '@/lib/longlive/og-card';
import { BRAND_CARD, SITE_NAME, pageMetadata } from '@/lib/longlive/page-meta';
import { isIndexableStory, stories, storyKey } from '@/lib/longlive/story';

// Every page says where it lives, and none inherits another page's address.
//
// The root layout used to carry the home page's canonical and og:url. A page that set only a
// title kept them: on the live site `/desk`, `/support`, `/privacy`, `/terms` and
// `/settings/notifications` all sent `og:url = https://www.longlivets.com` with the title
// "Long Live" (a shared link was previewed, and counted, as the home page), and
// `/internal/notifications` named the home page as its canonical. This walks every `page.tsx`
// under `app/`, so a new route cannot ship without its own address.

vi.mock('next/headers', () => ({ headers: async () => new Headers() }));
vi.mock('@/components/longlive/LongLive', () => ({ LongLive: () => null }));

type Props = { params?: Promise<Record<string, string>>; searchParams?: Promise<Record<string, string>> };
type PageModule = {
  metadata?: Metadata;
  generateMetadata?: (props: never, parent: never) => Metadata | Promise<Metadata>;
};
interface Route {
  load: () => Promise<PageModule>;
  /** A real address of the route, for one with a `[param]`. */
  sample?: { path: string; props: Props };
  /** Not a public page: `noindex, nofollow`, and no preview is asked of it. */
  internal?: true;
  /** The picture is a file-based `opengraph-image` beside the page (home, the daily game), which Next adds at render. */
  fileImage?: true;
  /** Server variables a switched-off page needs to exist at all. */
  env?: Record<string, string>;
}

const story = stories().find(isIndexableStory)!;

const ROUTES: Record<string, Route> = {
  '/': { load: () => import('./page'), sample: { path: '/', props: { searchParams: Promise.resolve({}) } }, fileImage: true },
  '/blank-spaces': { load: () => import('./blank-spaces/page') },
  '/daily': { load: () => import('./daily/page'), fileImage: true },
  '/desk': { load: () => import('./desk/page') },
  '/era/[eraId]': {
    load: () => import('./era/[eraId]/page'),
    sample: { path: '/era/red', props: { params: Promise.resolve({ eraId: 'red' }) } },
  },
  '/internal/notifications': { load: () => import('./internal/notifications/page'), internal: true },
  '/on-this-day': {
    load: () => import('./on-this-day/page'),
    sample: { path: '/on-this-day', props: { searchParams: Promise.resolve({}) } },
  },
  '/on-this-day/[day]': {
    load: () => import('./on-this-day/[day]/page'),
    sample: { path: '/on-this-day/december-13', props: { params: Promise.resolve({ day: 'december-13' }) } },
  },
  '/privacy': { load: () => import('./privacy/page') },
  '/settings/notifications': { load: () => import('./settings/notifications/page') },
  '/sky': { load: () => import('./sky/page') },
  '/story/[slug]': {
    load: () => import('./story/[slug]/page'),
    sample: { path: `/story/${storyKey(story)}`, props: { params: Promise.resolve({ slug: storyKey(story) }) } },
  },
  '/support': { load: () => import('./support/page') },
  // Off (the default) it is a 404 with no metadata of its own; this is the page switched on.
  '/supporters': {
    load: () => import('./supporters/page'),
    env: { SUPPORTER_ENABLED: 'true', SUPPORTER_URL: 'https://ko-fi.com/longlivets' },
  },
  '/terms': { load: () => import('./terms/page') },
};

function pageRoutesOnDisk(dir: string, route = ''): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return pageRoutesOnDisk(join(dir, entry.name), `${route}/${entry.name}`);
    return entry.name === 'page.tsx' ? [route || '/'] : [];
  });
}

/** What the root layout hands a page as `parent`: its own metadata, the title already resolved. */
async function layoutParent() {
  const { metadata } = await import('./layout');
  return { ...metadata, title: { absolute: metadata.title as string } };
}

async function metadataOf(route: Route): Promise<Metadata> {
  for (const [name, value] of Object.entries(route.env ?? {})) vi.stubEnv(name, value);
  const mod = await route.load();
  if (mod.metadata) return mod.metadata;
  const parent = Promise.resolve(await layoutParent());
  return mod.generateMetadata!((route.sample?.props ?? {}) as never, parent as never);
}

describe('every page states its own address', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('covers every page.tsx under app/', () => {
    expect(Object.keys(ROUTES).sort()).toEqual(pageRoutesOnDisk(__dirname).sort());
  });

  it('the root layout carries no address for a page to inherit', async () => {
    const { metadata } = await import('./layout');
    expect(metadata.alternates).toBeUndefined();
    expect(metadata.openGraph).not.toHaveProperty('url');
    expect(metadata.openGraph).toMatchObject({ siteName: SITE_NAME });
    expect(String(metadata.metadataBase)).toBe('https://www.longlivets.com/');
  });

  it.each(Object.entries(ROUTES).filter(([, route]) => !route.internal))(
    '%s: canonical and og:url are the page itself, with a complete preview',
    async (name, route) => {
      const path = route.sample?.path ?? name;
      const meta = await metadataOf(route);
      const og = meta.openGraph as Record<string, unknown>;
      const twitter = meta.twitter as Record<string, unknown>;
      expect(meta.alternates?.canonical).toBe(path);
      expect(og.url).toBe(path);
      expect(og.siteName).toBe(SITE_NAME);
      expect(String(og.title ?? '')).not.toBe('');
      expect(String(og.description ?? '')).not.toBe('');
      expect(String(twitter.title ?? '')).not.toBe('');
      expect(twitter.card).toBe('summary_large_image');
      if (!route.fileImage) {
        expect(og.images).toHaveLength(1);
        expect(twitter.images).toHaveLength(1);
      }
    },
  );

  it.each(Object.entries(ROUTES).filter(([, route]) => route.internal))(
    '%s: an internal page is kept out of search',
    async (_name, route) => {
      const meta = await metadataOf(route);
      expect(meta.robots).toEqual({ index: false, follow: false });
      expect(String(meta.title)).not.toBe('');
    },
  );

  it('a deep link into the reader keeps the home canonical and is previewed as itself', async () => {
    const { generateMetadata } = await import('./page');
    const parent = Promise.resolve(await layoutParent()) as never;
    const meta = await generateMetadata({ searchParams: Promise.resolve({ era: 'red' }) }, parent);
    expect(meta.alternates?.canonical).toBe('/');
    expect(meta.openGraph).toMatchObject({ url: '/?era=red', siteName: SITE_NAME });
  });

  it('the 404 page has no canonical and is not indexed', async () => {
    const { metadata } = await import('./not-found');
    expect(metadata.alternates?.canonical).toBeNull();
    expect(metadata.robots).toMatchObject({ index: false });
  });
});

describe('pageMetadata', () => {
  it('names the page in its preview and points the preview at the page', () => {
    const meta = pageMetadata({ title: 'Support — Long Live', description: 'Help.', path: '/support' });
    expect(meta).toMatchObject({
      title: 'Support — Long Live',
      alternates: { canonical: '/support' },
      openGraph: { title: 'Support — Long Live', description: 'Help.', url: '/support', type: 'website' },
      twitter: { title: 'Support — Long Live', description: 'Help.' },
    });
    expect(meta).not.toHaveProperty('robots');
    const draft = pageMetadata({ title: 't', description: 'd', path: '/terms', robots: { index: false, follow: true } });
    expect(draft.robots).toEqual({ index: false, follow: true });
  });

  it('uses the brand card exactly as app/opengraph-image.tsx draws it', async () => {
    const card = await import('./opengraph-image');
    expect(BRAND_CARD).toEqual({ url: '/opengraph-image', ...card.size, alt: card.alt });
    expect(card.size).toEqual(OG_IMAGE_SIZE);
  });
});
