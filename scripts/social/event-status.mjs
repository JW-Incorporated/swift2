#!/usr/bin/env node
// Social event-status sensor (t_4ebbe8ba, implementing t_60c73aaa's
// approved design comment — reused verbatim, not re-derived).
//
// Read-only. Queries the current era's live `current_item` rows and
// `live_theory` rows via the SAME public/anon-key path the website itself
// reads (packages/core/src/knowledge/client.ts's getCurrentItems for
// current_item; apps/web/lib/current.ts's REST-based loadLiveTheories for
// live_theory, since live_theory isn't in the knowledge client yet — see
// that file's own header for why), and hands both to
// `pickBannerCandidate` from `@swift2/experience` — the EXACT function the
// website's pin banner uses, never a forked copy (card step 3/8).
//
// Prints one JSON line to stdout:
//   { mode: 'event'|'normal', kind: 'countdown'|'theory'|null, id,
//     target?, heat?, daysToResolution?, blendTier, reservedBeats,
//     windingDown }
//
// Consumed by:
//   - docs/agents/runner-prompts/tree-weekly-plan.md (step 0.6)
//   - docs/agents/runner-prompts/tree-daily-draft.md (event-status step)
//   - .github/workflows/social-event-status.yml (4h hash-diff trigger)
//
// Two sources, and one line on stderr naming the one used (#7389):
//   - `supabase`: the path above, when NEXT_PUBLIC_SUPABASE_URL and a
//     publishable/anon key are set. A failed read throws.
//   - `public feed`: with no credentials (every GitHub runner so far), the
//     site's own `/vault/live/<era>` route, which serves the same two reads
//     (apps/web/app/vault/live/[eraId]/route.ts) as the banner sees them.
// A feed that cannot be read (network, non-200, bad JSON, no `items` or
// `theories` array, or zero items, which is what the route returns when its
// own read fails) throws too: exit 1 and no stdout line, never a default
// `mode: 'normal'` that looks like a quiet day. Callers already treat a
// sensor that did not run as "unknown, draft as normal" and say so, and the
// 4h trigger neither rewrites its state file nor replans on a failed read.
//
// This is the ONLY new "sensor" per the design — every consumer reads this
// script's output, nobody re-derives current_item/live_theory queries or
// the tie-break independently.

import { createKnowledgeClient } from '@swift2/core';
// Imported directly from source, same convention as
// scripts/social/lib/era-palette.mjs uses for eras.ts: current-feed.ts and
// eras.ts only ever `import type` from the rest of @swift2/experience, so
// going through the package barrel (index.ts) would pull in every other
// module's runtime code (including lenses.ts, which needs the generated
// content bundle this read-only sensor has no reason to require).
import { pickBannerCandidate } from '../../packages/experience/src/current-feed.ts';
import { CURRENT_ERA_ID } from '../../packages/experience/src/eras.ts';
import { runMain } from '../lib/cli.mjs';
import { isMain } from '../lib/is-main.mjs';
import { buildEventStatus } from './lib/event-status.mjs';
import { fetchPublicLivePayload, publicLiveUrl, visibleLiveItems } from './lib/live-news-public.mjs';

const LIVE_THEORY_COLS =
  'id,name,claim,first_seen_on,last_seen_on,origin,status,outcome,evidence_ids,symbols,heat,resolution,promoted_to,expires_at,mention_count,communities,stance,persistent';

function publicEnv(env = process.env) {
  const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseKey) return null;
  return { supabaseUrl, supabaseKey };
}

// live_theory has no era_id column (same note apps/web/lib/current.ts's
// header carries) and isn't wired into @swift2/core's knowledge client yet
// — mirrors that file's own REST-select approach rather than duplicating a
// second SDK client instantiation.
async function loadLiveTheories(env, fetchImpl) {
  const url = `${env.supabaseUrl}/rest/v1/live_theory?select=${LIVE_THEORY_COLS}&order=heat.desc&limit=200`;
  const res = await fetchImpl(url, {
    headers: { apikey: env.supabaseKey, Authorization: `Bearer ${env.supabaseKey}` },
  });
  if (!res.ok) throw new Error(`live_theory: HTTP ${res.status}`);
  const rows = await res.json();
  return rows.map((row) => ({
    id: row.id,
    heat: row.heat,
    status: row.status,
  }));
}

// The route answers 200 with empty arrays when its own read fails, so an empty
// `items` is a failed read here, not a quiet day. Rows are re-filtered to what is
// still live at `nowMs` because the route is cached for up to 15 minutes.
async function loadPublicFeed(fetchImpl, nowMs) {
  let payload;
  try {
    payload = await fetchPublicLivePayload({ fetchImpl, url: publicLiveUrl(CURRENT_ERA_ID) });
    if (!Array.isArray(payload.theories)) throw new Error('unexpected response shape: no theories array');
    if (!payload.items.length) throw new Error('no items, same as a failed read on the site');
  } catch (err) {
    throw new Error(`event sensor could not read: no Supabase credentials, public feed failed (${err.message})`, { cause: err });
  }
  const theories = payload.theories
    .filter((t) => t && typeof t.id === 'string' && (!t.expiresAt || Date.parse(t.expiresAt) > nowMs))
    .map((t) => ({ id: t.id, heat: t.heat, status: t.status }));
  return { items: visibleLiveItems(payload.items, nowMs), theories };
}

/**
 * The status object `main` prints. Everything that touches the outside world is
 * injectable, so tests never open a socket; `log` gets the one source line.
 */
export async function readEventStatus({
  env = process.env,
  nowMs = Date.now(),
  fetchImpl = globalThis.fetch,
  createClient = createKnowledgeClient,
  log = console.error,
} = {}) {
  const creds = publicEnv(env);
  let source = 'public feed';
  let items;
  let theories;
  if (creds) {
    source = 'supabase';
    [items, theories] = await Promise.all([
      createClient(creds).getCurrentItems(CURRENT_ERA_ID),
      loadLiveTheories(creds, fetchImpl),
    ]);
  } else {
    ({ items, theories } = await loadPublicFeed(fetchImpl, nowMs));
  }
  log(`event-status: source=${source} (${items.length} items, ${theories.length} theories)`);
  return buildEventStatus(pickBannerCandidate(items, theories, nowMs), nowMs);
}

async function main() {
  console.log(JSON.stringify(await readEventStatus()));
  return 0;
}

if (isMain(import.meta.url, process.argv[1])) {
  runMain(main, { name: 'event-status' });
}
