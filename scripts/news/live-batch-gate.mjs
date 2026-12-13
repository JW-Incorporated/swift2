// The read-time publish gate for a batch's working copy of an item. The feed drops any item that fails
// passesCurrentItemQualityGate (packages/experience/src/current-feed.ts), so a correction that would
// push an item under the gate takes it off the site. The input is built the way packages/core's
// current-map.ts builds the CurrentItem the feed filters: decoded image url, facts only when the
// column is an array, sources with a url and the normalised outlet label, refused outlets left out.

import { decodeUrlEntities, evaluateCurrentItemQuality, isRefusedSource, outletLabel, withoutRefusedFacts } from '@swift2/shared';

export function gateVerdict(cur) {
  const sources = (Array.isArray(cur.sources) ? cur.sources : [])
    .filter((source) => source && typeof source === 'object' && String(source.url ?? '') !== '')
    .map((source) => ({ name: outletLabel({ name: String(source.name ?? ''), url: String(source.url) }), url: String(source.url) }))
    .filter((source) => !isRefusedSource(source));
  const result = evaluateCurrentItemQuality({
    headline: cur.headline,
    summary: cur.summary,
    detail: cur.detail,
    ...(cur.image_url ? { imageUrl: decodeUrlEntities(cur.image_url) } : {}),
    redlineOk: cur.redline_ok !== false,
    facts: Array.isArray(cur.facts) ? withoutRefusedFacts(cur.facts) : null,
    sources,
  });
  return result.ok ? 'ok' : result.reason;
}
