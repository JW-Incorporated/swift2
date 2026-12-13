import { describe, expect, it } from 'vitest';
import { toStorable } from './normalize-items';

describe('toStorable', () => {
  const item = { externalId: 'a', url: 'https://www.yahoo.com/a', title: 'A story', snippet: '' };

  it.each([
    ["drops a refused outlet's picture and keeps the item", 'https://media.zenfs.com/en/us_magazine_896/a4a28013', undefined],
    ['drops one behind the resizer', 'https://s.yimg.com/lo/mysterio/api/5cd0/lightyear_networkapi/resizefill_w976%3Bquality_80/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fpage_six_articles_559%2Fe2c3.jpg', undefined],
    ["keeps another supplier's picture", 'https://media.zenfs.com/en/people_218/c537ab3e', 'https://media.zenfs.com/en/people_218/c537ab3e'],
    ['passes an item with no picture', undefined, undefined],
  ])('%s', (_, imageUrl, stored) => {
    expect(toStorable({ ...item, imageUrl })).toMatchObject({ url: item.url, title: item.title });
    expect(toStorable({ ...item, imageUrl })?.imageUrl).toBe(stored);
  });
});
