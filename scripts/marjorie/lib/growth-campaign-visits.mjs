// First-party per-campaign social visits for the weekly growth collector
// (#4719). Reads the `usage_daily` rows apps/web/lib/campaign-visit.ts bumps
// (scope `utm-visit:<family>:<source>`, one row per day; rows written before
// 2026-12-17 are `utm-visit:<family>` and count with source `unknown`). Free, no Vercel tier. Counts
// are pageviews (one per arriving document load), not unique visitors, so
// `visitors` is always null. Never throws — a failure is `{ rows: null, note }`.
import { isSchemaPending } from '../../lib/cli.mjs';

export const SCOPE_PREFIX = 'utm-visit:';

export const FIRST_PARTY_NOTE =
  'Visits are first-party counts of arriving utm_medium=social page loads (usage_daily scope utm-visit:<family>:<source>, UTC days, crawlers/prefetch excluded), grouped by campaign family and by channel (utm_source; rows from before the channel was recorded read unknown). Pageviews (best-effort, spoofable, throttled per instance); unique visitors are not collected. Counting began when the site first shipped the counter, so earlier weeks read 0.';

const day = (ms) => new Date(ms).toISOString().slice(0, 10);

/** Pure: `usage_daily` rows → `[{ campaign, pageviews, visitors: null }]`, biggest first. */
export function summarizeCampaignVisits(rows) {
  const totals = new Map();
  for (const r of rows || []) {
    if (typeof r?.scope !== 'string' || !r.scope.startsWith(SCOPE_PREFIX)) continue;
    const n = Number(r.call_count);
    if (!Number.isFinite(n)) continue;
    const campaign = r.scope.slice(SCOPE_PREFIX.length).split(':')[0];
    totals.set(campaign, (totals.get(campaign) ?? 0) + n);
  }
  return [...totals].map(([campaign, pageviews]) => ({ campaign, pageviews, visitors: null })).sort((a, b) => b.pageviews - a.pageviews);
}

/** Pure: `usage_daily` rows → `[{ source, pageviews }]` per channel, biggest first; a row with no channel is `unknown`. */
export function summarizeVisitSources(rows) {
  const totals = new Map();
  for (const r of rows || []) {
    if (typeof r?.scope !== 'string' || !r.scope.startsWith(SCOPE_PREFIX)) continue;
    const n = Number(r.call_count);
    if (!Number.isFinite(n)) continue;
    const source = r.scope.slice(SCOPE_PREFIX.length).split(':')[1] || 'unknown';
    totals.set(source, (totals.get(source) ?? 0) + n);
  }
  return [...totals].map(([source, pageviews]) => ({ source, pageviews })).sort((a, b) => b.pageviews - a.pageviews);
}

/** `{ rows, bySource, note }`: `rows` is `[]` (a real zero) when nothing arrived, `null` only when the read itself failed. */
export async function fetchCampaignVisits(supabase, win) {
  if (!supabase) return { rows: null, bySource: null, note: 'Campaign visits not collected: no Supabase credentials (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY) in this environment.' };
  try {
    const { data, error } = await supabase
      .from('usage_daily')
      .select('scope, call_count')
      .like('scope', `${SCOPE_PREFIX}%`)
      .gt('usage_date', day(win.startMs))
      .lte('usage_date', day(win.endMs));
    if (error) {
      if (isSchemaPending(error)) return { rows: [], bySource: [], note: FIRST_PARTY_NOTE };
      throw error;
    }
    return { rows: summarizeCampaignVisits(data), bySource: summarizeVisitSources(data), note: FIRST_PARTY_NOTE };
  } catch (err) {
    return { rows: null, bySource: null, note: `Campaign visits not collected: ${String(err?.message ?? err).slice(0, 160)}` };
  }
}
