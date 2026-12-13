import { describe, expect, it } from 'vitest';
import { validTimestamp } from './source-health';

describe('validTimestamp', () => {
  it('normalizes a readable date', () => {
    expect(validTimestamp('Mon, 01 Dec 2026 10:00:00 GMT')).toBe('2026-12-01T10:00:00.000Z');
    expect(validTimestamp('9999-12-31T23:59:59Z')).toBe('9999-12-31T23:59:59.000Z');
  });

  // JavaScript parses these; Postgres refuses them and the source's whole batch with them.
  it.each([
    ['a five-digit year', 'Mon, 01 Dec 20261 10:00:00 GMT'],
    ['milliseconds read as seconds', new Date(1_700_000_000_000 * 1000).toISOString()],
    ['year 0', '0000-06-01T00:00:00Z'],
    ['a negative year', '-000001-06-01T00:00:00Z'],
    ['an unreadable date', 'yesterday-ish'],
    ['an empty string', ''],
    ['nothing', undefined],
  ])('drops %s', (_label, value) => {
    expect(validTimestamp(value)).toBeNull();
  });
});
