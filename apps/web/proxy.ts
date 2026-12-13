import { NextResponse, type NextFetchEvent, type NextRequest } from 'next/server';
import { API_VERSION } from '@swift2/shared';

import { campaignVisitScope, recordCampaignVisit } from './lib/campaign-visit';
import { STORY_GONE } from './lib/longlive/story-ledger.generated';
import { contentSecurityPolicy, FRAME_DENY_HEADER, isEmbedPath } from './lib/security-headers.mjs';

/**
 * `/story/<name>` for a name the story ledger withdrew for good
 * (docs/specs/2026-12-12-findable-pages.md §4.3). A page cannot set its own
 * status, so the page that says the story is gone is sent from here with a 410.
 */
export function isWithdrawnStoryPath(pathname: string): boolean {
  // The router decodes a name before it reaches the page, so the same must happen here:
  // `/story/a%2Dname` is the story `a-name`.
  const path = decodedPathname(pathname) ?? '';
  const name = path.startsWith('/story/') ? path.slice('/story/'.length) : '';
  return name !== '' && Object.hasOwn(STORY_GONE, name);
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
// own not-found page answers, with a 404.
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
  const response =
    decodedPathname(pathname) === undefined
      ? NextResponse.rewrite(new URL(NOT_FOUND_PATH, request.url), { status: 404, ...forward })
      : isWithdrawnStoryPath(pathname)
        ? NextResponse.rewrite(request.nextUrl, { status: 410, ...forward })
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