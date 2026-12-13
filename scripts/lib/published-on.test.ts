import { describe, expect, it } from 'vitest';
// @ts-expect-error — plain .mjs module, no type declarations
import { publishedOnErrors, publishedOnFrom, REQUIRED_FROM } from './published-on.mjs';

const TODAY = '2026-12-20';
const item = (over: object = {}) => ({ year: 2026, month: 12, day: 18, publishedOn: '2026-12-19', ...over });

describe('publishedOnErrors', () => {
  it('accepts a real date between the event and today', () => {
    expect(publishedOnErrors(item(), TODAY)).toEqual([]);
    expect(publishedOnErrors(item({ publishedOn: TODAY }), TODAY)).toEqual([]);
  });
  it('requires it for an event on or after the start date, and says what to write', () => {
    expect(publishedOnErrors(item({ publishedOn: undefined }), TODAY).join()).toContain(`publishedOn: '${TODAY}'`);
    expect(publishedOnErrors({ year: 2027, month: 1 }, '2027-01-05')).toHaveLength(1);
  });
  it('lets an older event omit it: a backfill never counts as new', () => {
    expect(publishedOnErrors({ year: 2012, month: 10, day: 22 }, TODAY)).toEqual([]);
    expect(publishedOnErrors({ year: 2026, month: 12, day: 15 }, TODAY)).toEqual([]);
    expect(REQUIRED_FROM).toBe('2026-12-16');
  });
  it.each([
    ['2026-12-21', /future/],
    ['2026-12-17', /before the event/],
    ['2026-02-30', /real YYYY-MM-DD/],
    ['Dec 19', /real YYYY-MM-DD/],
  ])('rejects %s', (publishedOn, message) => {
    expect(publishedOnErrors(item({ publishedOn }), TODAY).join()).toMatch(message);
  });
});

describe('publishedOnFrom', () => {
  it('drops anything that is not a real date', () => {
    expect(publishedOnFrom('2026-12-19')).toBe('2026-12-19');
    for (const bad of [null, undefined, 5, '2026-13-01', 'today']) expect(publishedOnFrom(bad)).toBeUndefined();
  });
});
