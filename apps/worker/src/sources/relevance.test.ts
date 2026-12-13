import type { NormalizedNewsItem } from '@swift2/shared/news';
import { describe, expect, it } from 'vitest';
import { filterRelevantItems } from './relevance';

const item = (title: string, snippet = ''): NormalizedNewsItem => ({
  externalId: title,
  url: `https://example.com/${encodeURIComponent(title)}`,
  title,
  snippet,
});

describe('filterRelevantItems', () => {
  it('keeps label-feed items only when title or summary mentions Taylor Swift', () => {
    const items = [
      item('Drake announces a tour'),
      item('TAYLOR SWIFT announces a new project'),
      item('Label news', 'A collaboration with Taylor Swift is coming.'),
    ];

    expect(filterRelevantItems({ requiredMention: 'Taylor Swift' }, items)).toEqual([
      items[1],
      items[2],
    ]);
  });

  it('matches the title alone when the source is title-scoped', () => {
    const items = [
      item('Taylor Swift Reveals a Secret | The Tonight Show'),
      item('Pop News Roundup', 'Rod Stewart, then Taylor Swift at the Hall of Fame.'),
      item('Swifties React to the Trailer'),
    ];

    expect(
      filterRelevantItems({ requiredMention: 'Taylor Swift', mentionScope: 'title' }, items),
    ).toEqual([items[0]]);
  });

  it('accepts the hashtag in the title of a title-scoped source only', () => {
    const items = [item('#TaylorSwift reflects on her career'), item('Gala clips', '#TaylorSwift was there')];
    expect(filterRelevantItems({ requiredMention: 'Taylor Swift', mentionScope: 'title' }, items)).toEqual([items[0]]);
    expect(filterRelevantItems({ requiredMention: 'Taylor Swift' }, items)).toEqual([]);
  });

  it('keeps all items from an official channel with no subject guard', () => {
    const items = [item('A message from the official channel')];
    expect(filterRelevantItems({}, items)).toEqual(items);
  });
});
