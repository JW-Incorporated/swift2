import { describe, expect, it } from 'vitest';
import {
  candidateFromRaw,
  recordStorySourcesWithStore,
  type ExistingSourceRow,
  type RawItemRow,
  type StorySourceStore,
} from './story-source-store';
import { storySourceConflictKey } from './story-sources';

const STORY = 'story-1';
const FEED_NAME = 'Google News — "Taylor Swift" search';
const GOOGLE = (id: string) => `https://news.google.com/rss/articles/${id}?oc=5`;

function raw(id: string, overrides: Partial<RawItemRow> = {}): RawItemRow {
  return {
    id,
    external_id: id,
    url: GOOGLE(id),
    title: `Taylor Swift story ${id} - Billboard`,
    snippet: '',
    author: null,
    publisher: null,
    publisher_url: null,
    resolved_tier: 'unverified',
    news_source: { name: FEED_NAME, tier: 'unverified', source_type: 'google_news' },
    ...overrides,
  };
}

function stored(id: string, outletName: string, rawItemId: string, overrides: Partial<ExistingSourceRow> = {}): ExistingSourceRow {
  return { id, story_id: STORY, raw_item_id: rawItemId, outlet_name: outletName, url: GOOGLE(rawItemId), tier: 'unverified', ...overrides };
}

/** In-memory store with the table's (story_id, outlet_name) unique key. */
function memoryStore(raws: RawItemRow[], rows: ExistingSourceRow[]) {
  const deleted: string[] = [];
  let nextId = 0;
  const store: StorySourceStore = {
    loadRawItems: async (ids) => raws.filter((row) => ids.includes(row.id)),
    loadExisting: async (storyIds) => rows.filter((row) => storyIds.includes(row.story_id)).map((row) => ({ ...row })),
    async upsertSources(batch) {
      const keys = batch.map(storySourceConflictKey);
      if (new Set(keys).size !== keys.length) throw new Error('ON CONFLICT DO UPDATE command cannot affect row a second time');
      for (const row of batch) {
        const hit = rows.find((existing) => storySourceConflictKey(existing) === storySourceConflictKey(row));
        if (hit) Object.assign(hit, { raw_item_id: row.raw_item_id, url: row.url, tier: row.tier });
        else rows.push({ id: `new-${++nextId}`, ...row });
      }
    },
    async deleteSources(ids) {
      deleted.push(...ids);
      for (const id of ids) rows.splice(rows.findIndex((row) => row.id === id), 1);
    },
    updateStory: async () => {},
  };
  return { store, rows, deleted };
}

async function attach(store: StorySourceStore, rawIds: string[]): Promise<string[]> {
  const errors: string[] = [];
  await recordStorySourcesWithStore(store, rawIds.map((id) => ({ storyId: STORY, rawItem: { id } })), errors);
  return errors;
}

const names = (rows: ExistingSourceRow[]) => rows.map((row) => row.outlet_name).sort();

describe('candidateFromRaw publisher', () => {
  it('names a Google News item by its title suffix and the outlet list, never by the feed', () => {
    const candidate = candidateFromRaw(STORY, raw('a'));
    expect(candidate.outletName).toBe('Billboard');
    expect(candidate.publisherUrl).toBe('https://billboard.com');
    expect(candidate.tier).toBe('unverified');
  });

  it('prefers the stored <source> name and url over the title', () => {
    const candidate = candidateFromRaw(STORY, raw('a', { publisher: ' TV Insider ', publisher_url: 'https://www.tvinsider.com' }));
    expect(candidate).toMatchObject({ outletName: 'TV Insider', publisherUrl: 'https://www.tvinsider.com' });
  });

  it('maps a stored name with no url through the outlet list', () => {
    expect(candidateFromRaw(STORY, raw('a', { publisher: 'The Hollywood Reporter', title: 'No suffix here' })).publisherUrl)
      .toBe('https://hollywoodreporter.com');
  });

  it('leaves a direct feed alone: no title parsing, the feed is the outlet', () => {
    const candidate = candidateFromRaw(STORY, raw('a', {
      url: 'https://variety.com/2026/music/news/a',
      resolved_tier: null,
      news_source: { name: 'Variety — Music', tier: 'established', source_type: 'rss' },
    }));
    expect(candidate).toMatchObject({ outletName: 'Variety — Music', publisherUrl: null, tier: 'established' });
  });
});

describe('re-planning heals an aggregator outlet name', () => {
  it.each([FEED_NAME, 'unknown'])('renames a stored "%s" row once its raw item yields the publisher, leaving no duplicate', async (staleName) => {
    const { store, rows, deleted } = memoryStore(
      [raw('old'), raw('new', { title: 'Another story - Variety', publisher: 'Variety', publisher_url: 'https://variety.com' })],
      [stored('row-old', staleName, 'old')],
    );
    expect(await attach(store, ['new'])).toEqual([]);
    expect(names(rows)).toEqual(['Billboard', 'Variety']);
    expect(rows.find((row) => row.outlet_name === 'Billboard')).toMatchObject({ raw_item_id: 'old', url: GOOGLE('old'), tier: 'unverified' });
    expect(deleted).toEqual(['row-old']);
  });

  it('collapses two items from the same publisher into one row, whichever way each named it', async () => {
    const { store, rows } = memoryStore(
      [raw('titled'), raw('sourced', { title: 'Second story - Billboard', publisher: 'Billboard', publisher_url: 'https://www.billboard.com' })],
      [],
    );
    expect(await attach(store, ['titled', 'sourced'])).toEqual([]);
    expect(names(rows)).toEqual(['Billboard']);
  });

  it('folds a stale aggregator row into the publisher row that already exists', async () => {
    const { store, rows, deleted } = memoryStore(
      [raw('old'), raw('kept', { title: 'Second story - Billboard', publisher: 'Billboard', publisher_url: 'https://www.billboard.com' }), raw('new', { title: 'Third - Variety' })],
      [stored('row-old', FEED_NAME, 'old'), stored('row-kept', 'Billboard', 'kept')],
    );
    expect(await attach(store, ['new'])).toEqual([]);
    expect(names(rows)).toEqual(['Billboard', 'Variety']);
    expect(rows.find((row) => row.outlet_name === 'Billboard')?.id).toBe('row-kept');
    expect(deleted).toEqual(['row-old']);
  });

  it('keeps the tier a resolved link already earned', async () => {
    const { store, rows } = memoryStore(
      [raw('old'), raw('new', { title: 'Another - Variety' })],
      [stored('row-old', 'unknown', 'old', { url: 'https://www.billboard.com/music/a/', tier: 'established' })],
    );
    expect(await attach(store, ['new'])).toEqual([]);
    expect(rows.find((row) => row.outlet_name === 'Billboard')).toMatchObject({ url: 'https://www.billboard.com/music/a/', tier: 'established' });
  });

  it('keeps today\'s "unknown" row when no publisher can be derived', async () => {
    const { store, rows, deleted } = memoryStore(
      [raw('old', { title: 'A headline with no outlet' }), raw('new', { title: 'Seen on - Some Unlisted Blog' })],
      [stored('row-old', 'unknown', 'old')],
    );
    expect(await attach(store, ['new'])).toEqual([]);
    expect(names(rows)).toEqual(['unknown']);
    expect(rows[0]?.id).toBe('row-old');
    expect(deleted).toEqual([]);
  });
});
