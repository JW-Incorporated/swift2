#!/usr/bin/env node
// Content Shift's queue source (0), read without database access.
//
// Prints the live items that qualify for promotion into the permanent vault
// (docs/agents/content-shift.md "Current-tier promotion"), taken from the site's
// own public feed, /vault/live/<era>. The route already drops rows that are
// promoted, merged, retracted, expired or held, so nothing else is needed to
// choose one. Plain node and no packages: the agent job never runs `npm ci`.
//
// Promoting means authoring the seed row. Setting `promoted_to` needs a database
// write the run does not have, so "already promoted" is judged here instead: an
// item one of whose source links is already cited in supabase/seed/content is
// counted as covered and never offered again. The same story cited from another
// outlet is not caught by that, so each line also lists `nearby`: the vault
// moments dated within two days. Read them before authoring.
//
//   node scripts/vault/current-tier-candidates.mjs            top 15, one JSON line each
//   node scripts/vault/current-tier-candidates.mjs --id <id>  one full row
//
// Exit 1 when the feed cannot be read or is empty (the route answers 200 with no
// items when its own read fails), so a failure is never "nothing to promote".
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { isMain } from '../lib/is-main.mjs';
import { loadSeedFiles } from '../lib/wikimedia-original-gate.mjs';
import { fetchPublicLivePayload, visibleLiveItems } from '../social/lib/live-news-public.mjs';

const SEED_DIR = fileURLToPath(new URL('../../supabase/seed/content', import.meta.url));
const SHOWN = 15;
const MIN_HEAT = 0.5;
const NEARBY_MS = 2 * 86_400_000;

/** Host without www, plus path: the same article with other tracking parameters still matches. */
export function urlKey(url) {
  try {
    const u = new URL(url);
    const video = u.searchParams.get('v');
    return `${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/$/, '')}${video ? `?v=${video}` : ''}`.toLowerCase();
  } catch {
    return null;
  }
}

/** Every link cited anywhere in the vault's seed text, as urlKeys. */
export function citedUrls(texts) {
  const keys = texts.flatMap((t) => [...t.matchAll(/https?:\/\/[^\s'"`\\)]+/g)].map((m) => urlKey(m[0])));
  return new Set(keys.filter(Boolean));
}

/** The charter's filter and order → `{ candidates, live, qualifying, covered }`. */
export function selectCandidates(items, cited, nowMs) {
  const live = visibleLiveItems(items, nowMs);
  const qualifying = live.filter(
    (i) =>
      ['reported', 'confirmed'].includes(i.status) &&
      ['official', 'established'].includes(i.sourceTier) &&
      i.heat >= MIN_HEAT,
  );
  const candidates = qualifying
    .filter((i) => !(i.sources ?? []).some((s) => cited.has(urlKey(s.url))))
    .sort((a, b) => b.heat - a.heat || String(b.observedOn).localeCompare(String(a.observedOn)));
  return { candidates, live: live.length, qualifying: qualifying.length, covered: qualifying.length - candidates.length };
}

/** Titles of the vault moments dated within two days of a live item. */
export function nearbyMoments(item, moments) {
  const at = Date.parse(item.observedOn);
  return moments
    .filter((m) => m.day && Math.abs(Date.UTC(m.year, m.month - 1, m.day) - at) <= NEARBY_MS)
    .map((m) => m.title);
}

/** One printed line. Google News redirects are left out: they are not citable publisher links. */
export function candidateLine(item, moments) {
  const { id, observedOn, heat, status, category, headline } = item;
  const sources = (item.sources ?? []).map((s) => s.url).filter((u) => !u.startsWith('https://news.google.com/'));
  return JSON.stringify({ id, observedOn, heat, status, category, headline, sources, nearby: nearbyMoments(item, moments) });
}

async function loadMoments() {
  const files = readdirSync(SEED_DIR).filter((f) => f.endsWith('.mjs') && !f.startsWith('_'));
  const seeds = await Promise.all(files.map((f) => import(pathToFileURL(join(SEED_DIR, f)).href)));
  return seeds.flatMap((s) => s.default?.items ?? []);
}

async function main() {
  const idAt = process.argv.indexOf('--id');
  const nowMs = Date.now();
  const payload = await fetchPublicLivePayload();
  if (idAt > -1) {
    const row = visibleLiveItems(payload.items, nowMs).find((i) => i.id === process.argv[idAt + 1]);
    if (!row) throw new Error('no live item with that id');
    console.log(JSON.stringify(row, null, 2));
    return 0;
  }
  const cited = citedUrls(loadSeedFiles(SEED_DIR).map((f) => f.text));
  const result = selectCandidates(payload.items, cited, nowMs);
  if (!result.live) throw new Error('the public live feed returned no items, same as a failed read on the site');
  console.log(
    `current-tier: source=public-feed live=${result.live} qualifying=${result.qualifying} ` +
      `already-in-vault=${result.covered} candidates=${result.candidates.length} shown=${Math.min(SHOWN, result.candidates.length)}`,
  );
  const moments = await loadMoments();
  for (const item of result.candidates.slice(0, SHOWN)) console.log(candidateLine(item, moments));
  return 0;
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'current-tier-candidates' });
