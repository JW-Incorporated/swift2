import { describe, expect, it } from 'vitest';
import { decodeUrlEntities } from './image-url';

describe('decodeUrlEntities', () => {
  it('decodes &amp;, &#38;, &#038; and &#x26; in any case', () => {
    const want = 'https://variety.com/i.jpg?w=1000&h=563&crop=1';
    expect(decodeUrlEntities('https://variety.com/i.jpg?w=1000&#038;h=563&#038;crop=1')).toBe(want);
    expect(decodeUrlEntities('https://variety.com/i.jpg?w=1000&amp;h=563&#38;crop=1')).toBe(want);
    expect(decodeUrlEntities('https://variety.com/i.jpg?w=1000&#x26;h=563&#X26;crop=1')).toBe(want);
  });

  it('resolves a double-encoded &amp;#038; and leaves clean URLs alone', () => {
    expect(decodeUrlEntities('https://a.com/i.jpg?w=1&amp;#038;h=2')).toBe('https://a.com/i.jpg?w=1&h=2');
    expect(decodeUrlEntities('https://a.com/i.jpg?w=1&h=2')).toBe('https://a.com/i.jpg?w=1&h=2');
  });
});
