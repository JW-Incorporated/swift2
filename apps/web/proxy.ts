import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server';
import { API_VERSION } from '@swift2/shared';

import { campaignVisitScope, recordCampaignVisit } from './lib/campaign-visit';
import {
  STORY_GONE_HEADERS,
  storyGonePage,
  type WithdrawnStory,
} from './lib/longlive/story-gone-page';
import { STORY_GONE } from './lib/longlive/story-ledger.generated';
import { contentSecurityPolicy, FRAME_DENY_HEADER, isEmbedPath } from './lib/security-headers.mjs';

/**
 * The ledger's entry for `/story/<name>` when that name was withdrawn for good
 * (docs/specs/2026-12-12-findable-pages.md §4.3). A page cannot set its own
 * status, so the notice that the story is gone is answered from here, whole,
 * with a 410 (`story-gone-page.ts`). It is a response of our own and not a
 * rewrite to a route: Vercel answered a rewrite that carried a 410 with its own
 * "GONE" error page (docs/decisions.md 2026-12-13).
 */
export function withdrawnStory(pathname: string): WithdrawnStory | undefined {
  // A name can be written with percent-escapes: `/story/a%2Dname` is the story `a-name`.
  const path = decodedPathname(pathname) ?? '';
  const name = path.startsWith('/story/') ? path.slice('/story/'.length) : '';
  return name !== '' && Object.hasOwn(STORY_GONE, name) ? STORY_GONE[name] : undefined;
}

export function isWithdrawnStoryPath(pathname: string): boolean {
  return withdrawnStory(pathname) !== undefined;
}

/** The path with its percent-escapes decoded, or undefined when one is malformed (`/story/%`). */
export function decodedPathname(pathname: string): string | undefined {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return undefined;
  }
}

// A path with a malformed escape names nothing, but the router throws on it while matching a
// dynamic segment and the visitor gets a 500. Sent here instead: a path no route has, so the site's
// own not-found page answers, with a 404. Unlike the 410 above, this rewrite does render on Vercel
// (checked live, `/story/%FF`); `/story/%` itself never gets this far there, the platform answers 400.
const NOT_FOUND_PATH = '/_not-found';

export function proxy(request: NextRequest, event?: NextFetchEvent) {
  const embed = isEmbedPath(request.nextUrl.pathname);
  const nonce = btoa(crypto.randomUUID());
  const policy = contentSecurityPolicy({
    nonce,
    dev: process.env.NODE_ENV !== 'production',
    embed,
  }).join('; ');

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('Content-Security-Policy', policy);
  requestHeaders.set('x-nonce', nonce);

  const forward = { request: { headers: requestHeaders } };
  const { pathname } = request.nextUrl;
  const gone = withdrawnStory(pathname);
  const response =
    decodedPathname(pathname) === undefined
      ? NextResponse.rewrite(new URL(NOT_FOUND_PATH, request.url), { status: 404, ...forward })
      : gone
        ? new NextResponse(request.method === 'HEAD' ? null : storyGonePage(gone, nonce), {
            status: 410,
            headers: STORY_GONE_HEADERS,
          })
        : NextResponse.next(forward);
  response.headers.set('Content-Security-Policy', policy);
  if (!embed) response.headers.set(FRAME_DENY_HEADER.key, FRAME_DENY_HEADER.value);
  if (request.nextUrl.pathname.startsWith('/api/')) {
    response.headers.set('x-api-version', String(API_VERSION));
  }
  const visitScope = campaignVisitScope(request.method, request.nextUrl, request.headers);
  if (visitScope) {
    const counted = recordCampaignVisit(visitScope);
    if (event) event.waitUntil(counted);
  }
  return response;
}

export const config = {
  matcher: [
    {
      source: '/((?!_next/static|_next/image|favicon.ico).*)',
    },
  ],
};