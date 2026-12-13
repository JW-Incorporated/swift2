import { afterEach, describe, expect, it, vi } from 'vitest';
import { asText, cleanJsonBody, cleanText } from './clean-text';
import { cleaningFetch } from './db/client';

afterEach(() => vi.unstubAllGlobals());

describe('cleanText', () => {
  it('removes NUL bytes and half emoji, and keeps whole ones', () => {
    expect(cleanText('a\u0000b\ud83dc\ude00d😀')).toBe('abcd😀');
  });
});

describe('asText', () => {
  it('never turns an object into a key', () => {
    for (const value of [{ $: { isPermaLink: 'false' } }, {}, [], null, undefined, '', '  ', '\u0000', true]) {
      expect(asText(value)).toBeUndefined();
    }
    expect(asText(12)).toBe('12');
    expect(asText(' kept as is ')).toBe(' kept as is ');
  });
});

describe('cleanJsonBody', () => {
  it('cleans nested fields and leaves every other character alone', () => {
    const value = { a: 'x\ud83d', deep: [{ 'k\u0000': 'y\ude00\u0000z 😀' }], path: 'C:\\ud83d \\\\u0000 "q" \n\u0001' };
    expect(JSON.parse(cleanJsonBody(JSON.stringify(value)))).toEqual({
      a: 'x', deep: [{ k: 'yz 😀' }], path: value.path,
    });
  });

  it('is applied to every database write', async () => {
    const real = vi.fn<typeof fetch>(async () => new Response('{}'));
    vi.stubGlobal('fetch', real);
    await cleaningFetch('https://db.test', { method: 'POST', body: JSON.stringify({ summary: 'cut \ud83d' }) });
    await cleaningFetch('https://db.test');
    expect(real.mock.calls[0]?.[1]).toEqual({ method: 'POST', body: '{"summary":"cut "}' });
    expect(real.mock.calls[1]?.[1]).toBeUndefined();
  });
});
