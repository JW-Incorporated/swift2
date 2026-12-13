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
  const name = pathname.startsWith('/story/') ? pathname.slice('/story/'.length) : '';
  return name !== '' && Object.hasOwn(STORY_GONE, name);
}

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

  const response = isWithdrawnStoryPath(request.nextUrl.pathname)
    ? NextResponse.rewrite(request.nextUrl, { status: 410, request: { headers: requestHeaders } })
    : NextResponse.next({ request: { headers: requestHeaders } });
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