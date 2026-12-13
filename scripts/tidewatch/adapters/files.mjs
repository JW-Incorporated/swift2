import { createHash } from 'node:crypto';
import { tidewatchMomentKey } from '../../lib/moment-legacy-keys.mjs';
import { effectiveSlug } from '../../lib/story-slug.mjs';
import { normalizeUrl, watchCandidate } from '../fingerprint.mjs';

function stableId(value) {
  return createHash('sha1').update(String(value)).digest('hex');
}

export function mapMerch(row, kind, changedAt) {
  const normalized = normalizeUrl(row.url) ?? row.url;
  const evidenceId = row.provenance?.find((entry) => entry?.e1?.productId)?.e1?.productId;
  const id = kind === 'official' ? normalized : evidenceId ?? stableId(normalized);
  return watchCandidate({
    itemKey: `merch:${kind}:${id}`,
    source: 'merch',
    sourceRef: row.sourceId ?? evidenceId ?? id,
    url: row.url,
    title: row.item,
    excerpt: `${row.brand ?? ''} · ${row.retailer ?? ''}`,
    detectedAt: changedAt ?? row.discoveredAt,
  });
}

export function mapSocialPost(row, filename) {
  const id = row.platformPostId ?? filename.replace(/\.json$/i, '');
  return watchCandidate({
    itemKey: `post:${row.platform}:${id}`,
    source: 'social',
    sourceRef: id,
    url: row.url,
    title: row.campaign ?? row.body?.split('\n')[0] ?? filename,
    excerpt: row.body,
    detectedAt: row.postedAt ?? row.scheduledAt,
  });
}

export function mapReply([id, detectedAt]) {
  const [prefix, ...rest] = id.split(':');
  const platform = prefix.startsWith('fb-') ? 'facebook' : 'instagram';
  return watchCandidate({
    itemKey: `reply:${platform}:${prefix}:${rest.join(':')}`,
    source: 'social',
    sourceRef: id,
    title: `${platform} ${prefix.replace('-', ' ')}`,
    detectedAt,
  });
}

/**
 * `names` comes from the seed tree: `slug` is the name a row without a slug
 * of its own goes by (unique in the tree), `aliases` the story ledger's.
 */
export function mapMoment(row, eraSlug, changedAt, names = {}) {
  // A moment that got its slug on 2026-12-12 keeps the key its headline gave it,
  // through any later rename: `watch_item.item_key` rows already hold that one.
  const slug = tidewatchMomentKey(row, names.slug ?? effectiveSlug(row), names.aliases);
  return watchCandidate({
    itemKey: `moment:${eraSlug}:${slug}`,
    source: 'moment',
    sourceRef: `${eraSlug}:${slug}`,
    url: row.sourceUrl,
    title: row.title,
    excerpt: row.snippet,
    detectedAt: changedAt,
  });
}
