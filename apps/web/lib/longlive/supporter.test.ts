import { describe, expect, it } from 'vitest';

import { PAYMENT_HOSTS, supporterOffer } from './supporter';

// The switch of the supporter page. Off is the default, and off is what every doubt resolves to.

const offer = (url: string | undefined, enabled: string | undefined) =>
  supporterOffer({ SUPPORTER_ENABLED: enabled, SUPPORTER_URL: url });
const on = (url: string | undefined) => offer(url, 'true');

describe('supporterOffer', () => {
  it('is off with nothing set, which is how the site ships', () => {
    expect(supporterOffer({})).toBeNull();
    expect(supporterOffer()).toBeNull();
  });

  it('needs the switch to be exactly "true"', () => {
    for (const value of [undefined, '', 'false', 'TRUE', 'True', '1', 'yes', ' true']) {
      expect(offer('https://ko-fi.com/longlivets', value), String(value)).toBeNull();
    }
  });

  it('is off with the switch on and no usable address', () => {
    for (const url of [undefined, '', '   ', 'ko-fi.com/longlivets', 'not a url']) {
      expect(on(url)).toBeNull();
    }
  });

  it('gives the address and the service’s name for each known payment host', () => {
    expect(on(' https://ko-fi.com/longlivets ')).toEqual({
      url: 'https://ko-fi.com/longlivets',
      provider: 'Ko-fi',
    });
    expect(on('https://buymeacoffee.com/longlivets')?.provider).toBe('Buy Me a Coffee');
    expect(on('https://buy.stripe.com/abc123')?.provider).toBe('Stripe');
    for (const host of Object.keys(PAYMENT_HOSTS)) {
      expect(on(`https://${host}/longlivets`)).not.toBeNull();
    }
  });

  it('refuses anything that is not a plain https link to one of those hosts', () => {
    for (const url of [
      'http://ko-fi.com/longlivets',
      'javascript:alert(1)',
      'https://ko-fi.com.example.org/longlivets',
      'https://www.patreon.com/longlivets',
      'https://patreon.com/longlivets',
      'https://evil-ko-fi.com/longlivets',
      'https://shop.ko-fi.com/longlivets',
      'https://example.org/ko-fi.com/longlivets',
      'https://user:pass@ko-fi.com/longlivets',
      'https://ko-fi.com:8443/longlivets',
      'https://ko-fi.com/',
      'https://ko-fi.com',
      'https://constructor/longlivets',
      'https://toString/longlivets',
    ]) {
      expect(on(url), url).toBeNull();
    }
  });
});
