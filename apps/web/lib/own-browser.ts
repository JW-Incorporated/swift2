/**
 * Our own automated browsers (the reel recorder, screenshot captures) load the
 * live site and would otherwise be counted as fans. Pure so it is testable
 * without a browser; `scripts/social/lib/recorder-mark.mjs` plants the marker.
 */
export const RECORDER_FLAG_KEY = 'll-recorder';

export interface BrowserSignals {
  webdriver?: boolean;
  userAgent?: string;
  storedFlag?: string | null;
}

export function isOwnAutomatedBrowser({ webdriver, userAgent, storedFlag }: BrowserSignals): boolean {
  if (webdriver === true) return true;
  if (storedFlag === '1') return true;
  return /HeadlessChrome/i.test(userAgent ?? '');
}

export function readStoredFlag(): string | null {
  try {
    return window.localStorage.getItem(RECORDER_FLAG_KEY);
  } catch {
    return null;
  }
}
