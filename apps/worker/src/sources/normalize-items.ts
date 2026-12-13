import { withoutRefusedImage } from '@swift2/shared';
import type { NormalizedNewsItem } from '@swift2/shared/news';
import { asText, cleanText } from '../clean-text';
import { runStats } from '../run-stats';

/**
 * Maps a source's items one by one: an item that throws, or lacks an id, url or
 * title, is dropped and counted (`itemsMalformed` in the cycle stats), and the
 * rest are kept. A list with no usable item at all is a broken source, so it
 * throws.
 */
export function normalizeItems<R, I extends NormalizedNewsItem>(
  raw: readonly R[],
  normalize: (item: R) => I | null,
): I[] {
  const items: I[] = [];
  for (const entry of raw) {
    try {
      const item = normalize(entry);
      if (item?.externalId && item.url && item.title) items.push(item);
    } catch {
      // counted below
    }
  }
  runStats.itemsMalformed += raw.length - items.length;
  if (raw.length > 0 && items.length === 0) throw new Error(`all ${raw.length} item(s) were malformed`);
  return items;
}

// Limits of the news_raw_item table: check constraints on title and snippet, and
// the 2704-byte row limit of the unique index on (source_id, external_id).
const TITLE_MAX = 500;
const SNIPPET_MAX = 2000;
const EXTERNAL_ID_MAX_BYTES = 2600;

/** The item with every text field in a form news_raw_item accepts, or null when it cannot be stored. */
export function toStorable(item: NormalizedNewsItem): NormalizedNewsItem | null {
  const externalId = asText(item.externalId);
  const url = asText(item.url);
  const title = asText(item.title);
  if (!externalId || !url || !title || Buffer.byteLength(externalId) > EXTERNAL_ID_MAX_BYTES) return null;
  return {
    ...item,
    externalId,
    url,
    title: cleanText(title.slice(0, TITLE_MAX)),
    snippet: cleanText((asText(item.snippet) ?? '').slice(0, SNIPPET_MAX)),
    author: asText(item.author),
    publishedAt: asText(item.publishedAt),
    imageUrl: withoutRefusedImage(asText(item.imageUrl)),
    publisher: asText(item.publisher),
    publisherUrl: asText(item.publisherUrl),
  };
}
