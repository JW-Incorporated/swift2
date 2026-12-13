// What the alarm (scripts/watchdog/check-social-engine.mjs) cannot see by
// itself: since when reels are switched on, and when the Meta token ends. The
// daily snapshot has the keys, so it writes both to social/metrics/reels/health.json.
// Dates only: no token, no id, nothing that identifies an account.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { isSocialFrozen } from './breaking.mjs';
import { reelsEnabled } from './reel-lane.mjs';
import { makeGraph, scrub } from './reply-sources.mjs';

export const HEALTH_FILE = 'social/metrics/reels/health.json';

/** `null` when there is none yet, or it is unreadable. */
export function readHealth(root) {
  try {
    const data = JSON.parse(readFileSync(path.join(root, HEALTH_FILE), 'utf8'));
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}

/** Both switches on and no freeze: only then is silence a fault. */
export const reelsRun = (env, params) => reelsEnabled(env, params) && !isSocialFrozen(env);

/**
 * `{ token, mayReadPageInsights }`. `token` is `{ endsAt, dataEndsAt }`, each a
 * date or null for "no end", or `null` when Meta did not say. Meta documents no
 * meaning for 0; it is what a token without an end returns.
 */
export async function readMetaAccess(env, { fetchImpl = fetch, log = console.error } = {}) {
  const token = env.IG_ACCESS_TOKEN;
  if (!token) return { token: null, mayReadPageInsights: null };
  const graph = makeGraph({ token, fetchImpl });
  const ask = async (what, call) => {
    try {
      return await call();
    } catch (err) {
      log(`growth-snapshot: ${what} could not be read: ${scrub(err.message ?? err, token)}`);
      return null;
    }
  };
  const info = (await ask("the Meta token's end", () => graph.get('debug_token', { input_token: token })))?.data;
  const rights = (await ask("the Meta token's permissions", () => graph.get('me/permissions')))?.data;
  const date = (seconds) => (seconds > 0 ? new Date(seconds * 1000).toISOString() : null);
  return {
    token: Number.isFinite(info?.expires_at) ? { endsAt: date(info.expires_at), dataEndsAt: date(info.data_access_expires_at) } : null,
    mayReadPageInsights: Array.isArray(rights) ? rights.some((r) => r.permission === 'read_insights' && r.status === 'granted') : null,
  };
}

/** The new health record. An unreadable token keeps the last known dates: not knowing is not "no end". */
export function updateHealth(previous, { env, params, meta, now }) {
  const at = now.toISOString();
  return {
    checkedAt: at,
    reelsOnSince: reelsRun(env, params) ? (previous?.reelsOnSince ?? at) : null,
    metaToken: meta.token ? { ...meta.token, readAt: at } : (previous?.metaToken ?? null),
    mayReadPageInsights: meta.mayReadPageInsights ?? previous?.mayReadPageInsights ?? null,
  };
}
