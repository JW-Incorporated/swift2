'use client';

import { Analytics, type BeforeSendEvent } from '@vercel/analytics/next';
import { isOwnAutomatedBrowser, readStoredFlag } from '@/lib/own-browser';

/** Drops events from automated browsers (our reel recorder) so visitor counts are fans only. */
export function beforeSend(event: BeforeSendEvent): BeforeSendEvent | null {
  const own = isOwnAutomatedBrowser({
    webdriver: navigator.webdriver,
    userAgent: navigator.userAgent,
    storedFlag: readStoredFlag(),
  });
  return own ? null : event;
}

export function SiteAnalytics() {
  return <Analytics beforeSend={beforeSend} />;
}
