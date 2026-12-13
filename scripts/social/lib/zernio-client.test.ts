import { describe, expect, it } from 'vitest';
import { createZernioClient } from './zernio-client.mjs';

const KEY = 'zrk_test_0123456789abcdef';
const client = () => createZernioClient({ apiKey: KEY, fetch: async () => new Response('') });

describe('cleaning text from Zernio', () => {
  it('cleans a huge odd answer quickly', () => {
    const start = Date.now();
    client().quote('\\'.repeat(200_000));
    expect(Date.now() - start).toBeLessThan(5_000);
  });

  it('leaves no part of a key that the cut runs through', () => {
    for (let kept = 1; kept < KEY.length; kept += 1) {
      const text = 'x '.repeat(10_000).slice(0, 20_000 - kept) + KEY + ' tail'.repeat(50);
      expect(client().quote(text, Infinity)).not.toContain(KEY.slice(0, 4));
    }
  });

  it.each([
    'X-Amz-Signature: SECRET1',
    '"X-Amz-Signature":"SECRET1"',
    '\\"X-Amz-Signature\\":\\"SECRET1\\"',
    'X-Amz-Signature=SECRET1',
    'X-Amz-Signature%3ASECRET1',
  ])('hides a signature written as %s', (text) => {
    expect(client().quote(text)).not.toContain('SECRET1');
    expect(client().quote(text)).toContain('X-Amz-Signature');
  });
});
