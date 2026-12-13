import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';

// A withdrawn story (the ledger's `gone`, spec §4.3). The ledger withdraws
// nothing today, so the names here stand in for it.
vi.mock('@/lib/longlive/story-ledger.generated', () => ({
  STORY_GONE: {
    'a-story-we-withdrew': { on: '2026-12-13', reason: 'It repeated another story.', era: 'red' },
    'withdrawn-with-no-era': { on: '2026-12-01', reason: 'It was published in error.' },
  },
}));
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-nonce': 'test-nonce' }) }));

import { CONTENT } from '@/lib/longlive/content';
import { findablePaths } from '@/lib/longlive/findable';
import { findStory, storyKey, storyNames } from '@/lib/longlive/story';
import { TestHostProvider } from '@/lib/test-host';
import { decodedPathname, isWithdrawnStoryPath, proxy } from '@/proxy';
import Page, { generateMetadata, generateStaticParams } from './page';

const params = (slug: string) => ({ params: Promise.resolve({ slug }) });

describe('a withdrawn story', () => {
  it('is a name the router knows, so it reaches the page and not the 404', () => {
    expect(storyNames()).toEqual(
      expect.arrayContaining(['a-story-we-withdrew', 'withdrawn-with-no-era']),
    );
    expect(generateStaticParams()).toContainEqual({ slug: 'a-story-we-withdrew' });
    expect(findStory('a-story-we-withdrew')).toMatchObject({
      kind: 'gone',
      on: '2026-12-13',
      era: { id: 'red' },
    });
    expect(findStory('withdrawn-with-no-era')).toMatchObject({ kind: 'gone', era: undefined });
    expect(findablePaths()).not.toContain('/story/a-story-we-withdrew');
  });

  it('is sent with a 410 and the same security headers as every page', () => {
    expect(isWithdrawnStoryPath('/story/a-story-we-withdrew')).toBe(true);
    const gone = proxy(new NextRequest('http://localhost/story/a-story-we-withdrew'));
    expect(gone.status).toBe(410);
    expect(gone.headers.get('Content-Security-Policy')).toBeTruthy();
    expect(gone.headers.get('x-frame-options')).toBe('DENY');
    expect(gone.headers.get('x-middleware-rewrite')).toBe(
      'http://localhost/story/a-story-we-withdrew',
    );
  });

  // The router decodes a name before the page sees it, so an escaped spelling renders the same
  // "no longer here" page; without the same decoding here it would go out as a 200.
  it('is still a 410 when its name is written with percent-escapes', () => {
    for (const path of [
      '/story/a%2Dstory%2Dwe%2Dwithdrew',
      '/story/%61-story-we-withdrew',
      '/story/withdrawn%2dwith%2dno%2dera',
    ]) {
      expect(isWithdrawnStoryPath(path), path).toBe(true);
      const gone = proxy(new NextRequest(`http://localhost${path}`));
      expect(gone.status, path).toBe(410);
      expect(gone.headers.get('x-middleware-rewrite')).toBe(`http://localhost${path}`);
    }
  });

  // The router throws on a malformed escape while matching `/story/[slug]` or `/era/[eraId]`,
  // which reached the visitor as a 500. It names nothing: the not-found page, with a 404.
  it('answers a malformed escape with the not-found page, not a server error', () => {
    for (const path of ['/story/%', '/era/%', '/%', '/story/%E0%A4%A', '/era/%zz']) {
      expect(decodedPathname(path), path).toBeUndefined();
      expect(isWithdrawnStoryPath(path), path).toBe(false);
      const missing = proxy(new NextRequest(`http://localhost${path}`));
      expect(missing.status, path).toBe(404);
      expect(missing.headers.get('x-middleware-rewrite')).toBe('http://localhost/_not-found');
      expect(missing.headers.get('Content-Security-Policy')).toBeTruthy();
      expect(missing.headers.get('x-frame-options')).toBe('DENY');
    }
    expect(decodedPathname('/era/r%65d')).toBe('/era/red');
  });

  it('leaves every other address alone: a live story, an unknown one, a lookalike path', () => {
    const live = storyKey(CONTENT[0]!);
    for (const path of [
      `/story/${live}`,
      '/story/no-such-story',
      '/story/',
      '/story',
      '/',
      '/era/red',
      '/api/story/a-story-we-withdrew',
      '/story/a-story-we-withdrew/more',
    ]) {
      expect(isWithdrawnStoryPath(path), path).toBe(false);
      expect(proxy(new NextRequest(`http://localhost${path}`)).status, path).toBe(200);
    }
    // A name every object has must not read as withdrawn.
    expect(isWithdrawnStoryPath('/story/constructor')).toBe(false);
    expect(findStory('constructor')).toBeUndefined();
  });

  it('says so, with the day and the reason, links to its era, and asks not to be indexed', async () => {
    const html = renderToStaticMarkup(
      <TestHostProvider>{await Page(params('a-story-we-withdrew'))}</TestHostProvider>,
    );
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
    expect(html).toContain('This story is no longer on Long Live');
    expect(html).toContain('<time dateTime="2026-12-13">December 13, 2026</time>');
    expect(html).toContain('It repeated another story.');
    expect(html).toContain('href="/era/red"');
    expect(html).not.toContain('application/ld+json');
    expect(await generateMetadata(params('a-story-we-withdrew'))).toEqual({
      title: 'Story withdrawn — Long Live',
      robots: { index: false, follow: true },
    });
  });

  it('links home when the ledger names no era', async () => {
    const html = renderToStaticMarkup(
      <TestHostProvider>{await Page(params('withdrawn-with-no-era'))}</TestHostProvider>,
    );
    expect(html).toContain('It was published in error.');
    expect(html).toContain('Back to Long Live');
    expect(html).not.toContain('href="/era/');
  });
});
