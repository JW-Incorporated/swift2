// RSS/Atom adapter — the only adapter shipped in this first pass. Zero cost,
// no API keys, no ToS ambiguity (see docs/proposals/2026-07-18-news-source-
// research.md for the sourced comparison against Reddit/X/YouTube/Bluesky,
// none of which are wired up yet — "which feeds/subreddits/APIs" is a
// product + ToS pass per the architecture proposal §9, not pre-built here).
// Google News search-query URLs are themselves RSS feeds, so they're
// configured as source_type "rss" too — no separate adapter needed.

import Parser from 'rss-parser';
import type { NormalizedNewsItem } from '@swift2/shared/news';
import { lookupOutletUrl } from '@swift2/shared/news';
import { decodeUrlEntities } from '@swift2/shared';
import {
  isFeedOutageError,
  retryOptionsFor,
  withRetry,
  youtubePlaylistFallbackUrl,
  type RetryOptions,
} from './retry';
import { asText } from '../clean-text';
import { normalizeItems } from './normalize-items';
import { SourceSetupError, type NewsSourceRow, type SourceAdapter } from './types';

/**
 * `source` is a standard RSS 2.0 element that Google News sets on every item
 * (`<source url="https://www.forbes.com">Forbes</source>`). rss-parser does not
 * surface it by default, so ask for it explicitly. We were discarding the only
 * publisher attribution the feed gives us — see the 20260720000500 migration.
 */
// `author` is declared alongside `source` because naming the Item generic
// replaces rss-parser's permissive index signature — without it, fields the
// library does not declare (author among them) stop type-checking.
export const USER_AGENT =
  'Swift2KnowledgeEngine/1.0 (+https://longlivets.com; contact via github.com/JW-Incorporated/swift2/issues)';

/** Covers connecting, redirects and the whole body. */
export const FEED_TIMEOUT_MS = 10_000;
/** After the parser's own timeout, so its "timed out" message is the one reported. */
const SOCKET_GRACE_MS = 500;

/**
 * Fetches and parses one feed. rss-parser's `timeout` only rejects its promise and
 * leaves the socket open, as does an error status with an unread body, and an open
 * socket keeps the finished worker process alive. The signal closes it. The parser
 * takes request options once, so each request needs its own.
 */
export function fetchFeed(url: string, timeoutMs = FEED_TIMEOUT_MS) {
  return new Parser<unknown, { source?: unknown; author?: string }>({
    timeout: timeoutMs,
    requestOptions: { signal: AbortSignal.timeout(timeoutMs + SOCKET_GRACE_MS) },
    // keepArray: without it rss-parser flattens the element to its text and the
    // `url` attribute (the publisher's site) never reaches readPublisher.
    customFields: { item: [['source', 'source', { keepArray: true }]] },
    headers: { 'User-Agent': USER_AGENT },
  }).parseURL(url);
}

/**
 * Pull publisher name/url out of an RSS `<source>` element.
 *
 * Shape depends on the parser's XML handling: a bare string when the element
 * has no attributes, or `{ _: 'Forbes', $: { url: '…' } }` when it does, either
 * one wrapped in an array under `keepArray`. All are handled, and anything
 * unrecognised yields undefined rather than throwing — a malformed element
 * must not cost us the whole item.
 */
function readSourceElement(raw: unknown): { publisher?: string; publisherUrl?: string } {
  if (Array.isArray(raw)) return readSourceElement(raw[0]);
  if (!raw) return {};
  if (typeof raw === 'string') {
    const name = raw.trim();
    return name ? { publisher: name } : {};
  }
  if (typeof raw === 'object') {
    const o = raw as { _?: unknown; $?: { url?: unknown }; url?: unknown };
    const name = typeof o._ === 'string' ? o._.trim() : undefined;
    const url = typeof o.$?.url === 'string' ? o.$.url : typeof o.url === 'string' ? o.url : undefined;
    return { publisher: name || undefined, publisherUrl: url || undefined };
  }
  return {};
}

/**
 * The outlet in an aggregator headline: Google News ends every title " - Publisher".
 * Only a plausible name is returned (has a letter or digit, at most 80 characters), and only as a
 * display name: it gets a publisher URL solely through an exact match in the outlet list.
 */
function publisherFromTitle(title: string): string | undefined {
  const at = title.lastIndexOf(' - ');
  const name = at > 0 ? title.slice(at + 3).trim() : '';
  return name.length <= 80 && /[\p{L}\p{N}]/u.test(name) ? name : undefined;
}

/**
 * The publisher of one feed item (or stored raw item). Pass `aggregatorTitle`
 * only for an aggregator feed (Google News): a missing `<source>` name is then
 * read from the title suffix, and a missing publisher URL from the one outlet
 * list when the name is on it — so the aggregator is never credited itself.
 */
export function readPublisher(
  raw: unknown,
  aggregatorTitle?: string,
): { publisher?: string; publisherUrl?: string } {
  const read = readSourceElement(raw);
  if (aggregatorTitle === undefined) return read;
  const publisher = read.publisher ?? publisherFromTitle(aggregatorTitle);
  return {
    publisher,
    publisherUrl: read.publisherUrl ?? (publisher ? lookupOutletUrl(publisher) : undefined),
  };
}

/** Per-source item cap — config, not a deploy (proposal §6). */
const MAX_ITEMS_PER_SOURCE = 30;

export type ParsedFeed = Awaited<ReturnType<typeof fetchFeed>> & { viaFallbackUrl?: string };

export async function parseFeed(
  url: string,
  parse: (url: string) => ReturnType<typeof fetchFeed> = (u) => fetchFeed(u),
  sleep?: RetryOptions['sleep'],
): Promise<ParsedFeed> {
  try {
    return await withRetry(() => parse(url), { ...retryOptionsFor(url), sleep });
  } catch (err) {
    const fallbackUrl = youtubePlaylistFallbackUrl(url);
    if (!fallbackUrl || !isFeedOutageError(err)) throw err;
    try {
      return { ...(await parse(fallbackUrl)), viaFallbackUrl: fallbackUrl };
    } catch {
      throw err;
    }
  }
}

export const rssAdapter: SourceAdapter = {
  async fetch(source: NewsSourceRow): Promise<NormalizedNewsItem[]> {
    const url = source.config.url;
    if (typeof url !== 'string' || !url) {
      throw new SourceSetupError(`rss source "${source.name}" has no config.url`);
    }
    const feed = await parseFeed(url);
    if (feed.viaFallbackUrl) {
      console.warn(`news-worker: "${source.name}" channel feed failed; used uploads-playlist fallback ${feed.viaFallbackUrl}`);
    }
    const aggregated = source.sourceType === 'google_news';
    const items = normalizeItems((feed.items ?? []).slice(0, MAX_ITEMS_PER_SOURCE), (item): NormalizedNewsItem => {
      const link = asText(item.link);
      const title = asText(item.title);
      return {
        externalId: asText(item.guid) ?? link ?? title ?? '',
        url: link ?? '',
        title: title ?? '(untitled)',
        snippet: (asText(item.contentSnippet) ?? asText(item.summary) ?? asText(item.content) ?? '').slice(0, 2000),
        author: asText(item.creator) ?? asText(item.author),
        publishedAt: item.isoDate,
        imageUrl: item.enclosure?.url ? decodeUrlEntities(item.enclosure.url) : undefined,
        // A direct feed's own host is its outlet; its <source url> names an origin feed, so only
        // the name is kept there.
        ...(aggregated
          ? readPublisher(item.source, title ?? '')
          : { publisher: readPublisher(item.source).publisher }),
      };
    });
    const unresolved = aggregated ? items.filter((i) => !i.publisher || !i.publisherUrl) : [];
    if (unresolved[0]) {
      console.warn(`news-worker: publisher unresolved for ${unresolved.length} of ${items.length} item(s) from "${source.name}" (first: "${unresolved[0].title}")`);
    }
    return items;
  },
};
