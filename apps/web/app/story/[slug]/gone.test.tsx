import { NextRequest } from 'next/server';
import { describe, expect, it, vi } from 'vitest';

// A withdrawn story (the ledger's `gone`, spec §4.3). The names here stand in for the ledger's,
// so the test does not move when a story is withdrawn.
vi.mock('@/lib/longlive/story-ledger.generated', () => ({
  STORY_GONE: {
    'a-story-we-withdrew': { on: '2026-12-13', reason: 'It repeated another story.', era: 'red' },
    'withdrawn-with-no-era': { on: '2026-12-01', reason: 'It was published in error.' },
    'withdrawn-with-markup': {
      on: '2026-12-02',
      reason: 'A <script>alert(1)</script> & a "quote".',
      era: '"><b>',
    },
  },
}));
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-nonce': 'test-nonce' }) }));

import { CONTENT } from '@/lib/longlive/content';
import { findablePaths } from '@/lib/longlive/findable';
import { findStory, storyKey, storyNames } from '@/lib/longlive/story';
import { decodedPathname, isWithdrawnStoryPath, proxy } from '@/proxy';
import { generateStaticParams } from './page';

const ask = (path: string, method = 'GET') =>
  proxy(new NextRequest(`http://localhost${path}`, { method }));

describe('a withdrawn story', () => {
  // The proxy answers before the router, so the route has nothing to say about these names:
  // were one ever to reach it, it would be a 404 and never a page with a 200.
  it('is not a name the story route knows, and is not listed anywhere', () => {
    expect(storyNames()).not.toContain('a-story-we-withdrew');
    expect(generateStaticParams()).not.toContainEqual({ slug: 'a-story-we-withdrew' });
    expect(findStory('a-story-we-withdrew')).toBeUndefined();
    expect(findablePaths()).not.toContain('/story/a-story-we-withdrew');
  });

  it('is answered by the proxy itself: a 410 and a whole page, not a rewrite', async () => {
    expect(isWithdrawnStoryPath('/story/a-story-we-withdrew')).toBe(true);
    const gone = ask('/story/a-story-we-withdrew');
    expect(gone.status).toBe(410);
    // Either header would hand the request on to the router, and on Vercel a 410 handed on
    // comes back as the platform's own error page.
    expect(gone.headers.get('x-middleware-rewrite')).toBeNull();
    expect(gone.headers.get('x-middleware-next')).toBeNull();
    expect(gone.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(gone.headers.get('x-robots-tag')).toBe('noindex');
    expect(gone.headers.get('cache-control')).toContain('no-store');

    const html = await gone.text();
    expect(html).toContain('This story is no longer on Long Live');
    expect(html).toContain('<time datetime="2026-12-13">December 13, 2026</time>');
    expect(html).toContain('It repeated another story.');
    expect(html).toContain('<a href="/era/red">Every story of the Red era</a>');
    expect(html).toContain('<meta name="robots" content="noindex, follow">');
  });

  it('has the same security headers as every page, and a policy its own stylesheet passes', async () => {
    const gone = ask('/story/a-story-we-withdrew');
    const live = ask(`/story/${storyKey(CONTENT[0]!)}`);
    const withoutNonce = (policy: string | null) => policy?.replace(/'nonce-[^']+'/g, "'nonce-'");
    const policy = gone.headers.get('Content-Security-Policy');
    expect(withoutNonce(policy)).toBe(withoutNonce(live.headers.get('Content-Security-Policy')));
    expect(policy).toContain("frame-ancestors 'none'");
    expect(gone.headers.get('x-frame-options')).toBe('DENY');
    expect(live.headers.get('x-frame-options')).toBe('DENY');

    // The one inline stylesheet carries the nonce the policy names; a second request gets another.
    const nonce = /style-src 'self' 'nonce-([^']+)'/.exec(policy ?? '')?.[1];
    expect(nonce).toBeTruthy();
    expect(await gone.text()).toContain(`<style nonce="${nonce}">`);
    expect(ask('/story/a-story-we-withdrew').headers.get('Content-Security-Policy')).not.toBe(
      policy,
    );
  });

  it('links home when the ledger names no era', async () => {
    const html = await ask('/story/withdrawn-with-no-era').text();
    expect(html).toContain('It was published in error.');
    expect(html).toContain('<a href="/">Back to Long Live</a>');
    expect(html).not.toContain('href="/era/');
  });

  it('escapes what the ledger says', async () => {
    const html = await ask('/story/withdrawn-with-markup').text();
    expect(html).not.toContain('<script');
    expect(html).not.toContain('<b>');
    expect(html).toContain('A &lt;script&gt;alert(1)&lt;/script&gt; &amp; a &quot;quote&quot;.');
    expect(html).toContain('<a href="/">Back to Long Live</a>');
  });

  // A name can be written with percent-escapes; it is the same story, so the same answer.
  it('is still a 410 with the page when its name is written with percent-escapes', async () => {
    for (const path of [
      '/story/a%2Dstory%2Dwe%2Dwithdrew',
      '/story/%61-story-we-withdrew',
      '/story/withdrawn%2dwith%2dno%2dera',
    ]) {
      expect(isWithdrawnStoryPath(path), path).toBe(true);
      const gone = ask(path);
      expect(gone.status, path).toBe(410);
      expect(gone.headers.get('x-middleware-rewrite'), path).toBeNull();
      expect(await gone.text(), path).toContain('This story is no longer on Long Live');
    }
  });

  it('answers HEAD with the same status and headers and no body', async () => {
    const head = ask('/story/a-story-we-withdrew', 'HEAD');
    expect(head.status).toBe(410);
    expect(head.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(head.headers.get('x-robots-tag')).toBe('noindex');
    expect(head.headers.get('Content-Security-Policy')).toBeTruthy();
    expect(head.headers.get('x-frame-options')).toBe('DENY');
    expect(head.body).toBeNull();
    expect(await head.text()).toBe('');
  });

  it('is gone whatever the method or the query', async () => {
    for (const method of ['POST', 'PUT', 'DELETE', 'OPTIONS'])
      expect(ask('/story/a-story-we-withdrew', method).status, method).toBe(410);
    const withQuery = ask('/story/a-story-we-withdrew?utm_source=x&_rsc=abc');
    expect(withQuery.status).toBe(410);
    expect(await withQuery.text()).toContain('This story is no longer on Long Live');
  });

  // The router throws on a malformed escape while matching `/story/[slug]` or `/era/[eraId]`,
  // which reached the visitor as a 500. It names nothing: the not-found page, with a 404.
  it('answers a malformed escape with the not-found page, not a server error', () => {
    for (const path of ['/story/%', '/era/%', '/%', '/story/%E0%A4%A', '/era/%zz', '/story/%FF']) {
      expect(decodedPathname(path), path).toBeUndefined();
      expect(isWithdrawnStoryPath(path), path).toBe(false);
      const missing = ask(path);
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
      '/STORY/a-story-we-withdrew',
      '/story/A-Story-We-Withdrew',
    ]) {
      expect(isWithdrawnStoryPath(path), path).toBe(false);
      const passed = ask(path);
      expect(passed.status, path).toBe(200);
      // Handed on to the router untouched: no body of the proxy's own, no rewrite.
      expect(passed.headers.get('x-middleware-next'), path).toBe('1');
      expect(passed.headers.get('x-middleware-rewrite'), path).toBeNull();
      expect(passed.body, path).toBeNull();
      expect(passed.headers.get('x-robots-tag'), path).toBeNull();
    }
    // A name every object has must not read as withdrawn.
    expect(isWithdrawnStoryPath('/story/constructor')).toBe(false);
    expect(findStory('constructor')).toBeUndefined();
  });
});
