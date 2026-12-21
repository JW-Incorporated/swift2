// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isOwnAutomatedBrowser, RECORDER_FLAG_KEY } from '@/lib/own-browser';
import { beforeSend } from './SiteAnalytics';

const event = { type: 'pageview', url: 'https://www.longlivets.com/' } as const;

afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

describe('beforeSend', () => {
  it('keeps the event for a normal browser', () => {
    expect(beforeSend(event)).toBe(event);
  });

  it('drops the event when navigator.webdriver is true', () => {
    vi.stubGlobal('navigator', { webdriver: true, userAgent: 'Mozilla/5.0 Chrome/120' });
    expect(beforeSend(event)).toBeNull();
  });

  it('drops the event when the recorder flag is stored', () => {
    window.localStorage.setItem(RECORDER_FLAG_KEY, '1');
    expect(beforeSend(event)).toBeNull();
  });
});

describe('beforeSend edge cases', () => {
  it('drops the event for a HeadlessChrome user agent', () => {
    vi.stubGlobal('navigator', { webdriver: false, userAgent: 'Mozilla/5.0 HeadlessChrome/120' });
    expect(beforeSend(event)).toBeNull();
  });

  it('keeps the event when storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(beforeSend(event)).toBe(event);
    vi.restoreAllMocks();
  });
});

describe('isOwnAutomatedBrowser', () => {
  it('flags headless user agents and passes real ones', () => {
    expect(isOwnAutomatedBrowser({ userAgent: 'Mozilla/5.0 HeadlessChrome/120' })).toBe(true);
    expect(isOwnAutomatedBrowser({ webdriver: false, userAgent: 'Mozilla/5.0 Safari', storedFlag: null })).toBe(false);
  });
});
