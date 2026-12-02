// The single guarantee that a news-cycle stats file is counts only. The file is
// published to a PUBLIC repo, so nothing but finite numbers, booleans and one
// level of number-valued maps (reason-count tables) may pass: no strings, no
// arrays, no deeper nesting. Generic over keys on purpose: callers never list
// field names, so new counters flow through without touching this file.

const KEY_RE = /^[A-Za-z0-9_:.-]{1,80}$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

// Maps keyed by something derived from a URL (outlet host): publish only the total as <field>Total.
const TOTAL_ONLY_MAPS = new Set(['imageRejectedHosts']);

function isPlainObject(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function isSafeKey(key) {
  return KEY_RE.test(key) && !FORBIDDEN_KEYS.has(key);
}

function isCount(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * @param {unknown} stats
 * @returns {Record<string, number | boolean | Record<string, number>>}
 */
export function sanitizeStats(stats) {
  /** @type {Record<string, number | boolean | Record<string, number>>} */
  const out = {};
  if (!isPlainObject(stats)) return out;
  for (const [key, value] of Object.entries(stats)) {
    if (!isSafeKey(key)) continue;
    if (isCount(value) || typeof value === 'boolean') {
      out[key] = value;
    } else if (isPlainObject(value)) {
      /** @type {Record<string, number>} */
      const inner = {};
      let total = 0;
      for (const [innerKey, innerValue] of Object.entries(value)) {
        if (!isCount(innerValue)) continue;
        total += innerValue;
        if (isSafeKey(innerKey)) inner[innerKey] = innerValue;
      }
      if (TOTAL_ONLY_MAPS.has(key)) out[`${key}Total`] = total;
      else out[key] = inner;
    }
  }
  return out;
}

/**
 * @param {unknown} cycle
 * @returns {{ at: string, ok: boolean, stats: Record<string, number | boolean | Record<string, number>> } | null}
 */
export function sanitizeCycle(cycle) {
  if (!isPlainObject(cycle)) return null;
  const record = /** @type {Record<string, unknown>} */ (cycle);
  if (typeof record.at !== 'string' || typeof record.ok !== 'boolean') return null;
  const time = Date.parse(record.at);
  if (!Number.isFinite(time)) return null;
  return { at: new Date(time).toISOString(), ok: record.ok, stats: sanitizeStats(record.stats) };
}
