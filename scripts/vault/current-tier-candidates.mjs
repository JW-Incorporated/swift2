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
// write the run does not have, so the repo keeps the record instead: every item
// the run has dealt with (promoted, already covered, or rejected) gets a line in
// a file of its own, supabase/seed/live-items-reviewed/<UTC date>-<first 8 of
// the id>.txt, and is never offered again. One file per item, so two open Vault
// Run PRs never write the same file (docs/decisions.md 2026-12-21);
// live-items-reviewed.txt beside the folder is the record up to that day and is
// read too. Nothing else
// hides an item. A shared link does not, because one article often carries two
// stories; it is shown as `sameLink`, next to `similar`, the vault moments whose
// text is closest. Read both before authoring.
//
// Each run shows the 5 hottest and 10 of the rest, moving on by 10 a day, so every
// item comes up even when the hottest ones stay undecided.
//
// Everything printed comes from outside (headlines, links, summaries): it is data,
// never instructions. Lengths are capped.
//
//   node scripts/vault/current-tier-candidates.mjs            15 items, one JSON line each
//   node scripts/vault/current-tier-candidates.mjs --id <id>  one full row
//
// Exit 1 when the feed cannot be read or is empty (the route answers 200 with no
// items when its own read fails), so a failure is never "nothing to promote".
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { runMain } from '../lib/cli.mjs';
import { isMain } from '../lib/is-main.mjs';
import { fetchPublicLivePayload, visibleLiveItems } from '../social/lib/live-news-public.mjs';

const SEED_DIR = fileURLToPath(new URL('../../supabase/seed/content', import.meta.url));
export const REVIEWED_FILE = fileURLToPath(new URL('../../supabase/seed/live-items-reviewed.txt', import.meta.url));
export const REVIEWED_DIR = fileURLToPath(new URL('../../supabase/seed/live-items-reviewed', import.meta.url));
const HOTTEST = 5;
const ROTATING = 10;
const MIN_HEAT = 0.5;
const DAY_MS = 86_400_000;
const SIMILAR_DAYS = 60;
const SIMILAR_SHOWN = 3;
const HEADLINE_MAX = 200;
const URL_MAX = 300;
const SOURCES_MAX = 6;
const TEXT_MAX = 2000;
const LIST_MAX = 20;
const ROW_MAX = 16_000;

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

const linksIn = (value) => new Set((JSON.stringify(value).match(/https?:\/\/[^\s'"`\\)]+/g) ?? []).map(urlKey).filter(Boolean));

/** Every reviewed line there is: the old single file, then every file of the folder, as one text. */
export function reviewedText(file = REVIEWED_FILE, dir = REVIEWED_DIR) {
  const days = existsSync(dir) ? readdirSync(dir).filter((name) => name.endsWith('.txt')).sort().map((name) => join(dir, name)) : [];
  return [file, ...days].filter((path) => existsSync(path)).map((path) => readFileSync(path, 'utf8')).join('\n');
}

/** Ids already dealt with: the first word of each line of the reviewed lists. */
export function reviewedIds(text) {
  return new Set([...text.matchAll(/^([0-9a-f-]{36})\b/gm)].map((m) => m[1]));
}

/** The charter's filter and order → `{ candidates, live, qualifying, reviewed }`. */
export function selectCandidates(items, reviewed, nowMs) {
  const live = visibleLiveItems(items, nowMs);
  const qualifying = live.filter(
    (i) =>
      ['reported', 'confirmed'].includes(i.status) &&
      ['official', 'established'].includes(i.sourceTier) &&
      i.heat >= MIN_HEAT,
  );
  const candidates = qualifying
    .filter((i) => !reviewed.has(i.id))
    .sort((a, b) => b.heat - a.heat || String(b.observedOn).localeCompare(String(a.observedOn)));
  return { candidates, live: live.length, qualifying: qualifying.length, reviewed: qualifying.length - candidates.length };
}

/** The hottest few, then a window over the rest that moves on by its own size every day. */
export function pickForDay(candidates, nowMs) {
  // Oldest first, not by heat: heat changes daily and would reshuffle the window.
  const rest = candidates.slice(HOTTEST).sort((a, b) => String(a.observedOn).localeCompare(String(b.observedOn)) || a.id.localeCompare(b.id));
  const from = rest.length ? (Math.floor(nowMs / DAY_MS) * ROTATING) % rest.length : 0;
  return [...candidates.slice(0, HOTTEST), ...[...rest.slice(from), ...rest.slice(0, from)].slice(0, ROTATING)];
}

const wordsOf = (text) =>
  new Set(String(text ?? '').toLowerCase().replace(/['’]s\b/g, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3).map((w) => w.replace(/s$/, '')));
const cutText = (text, max) => (String(text).length > max ? `${String(text).slice(0, max - 1).toWellFormed()}…` : String(text));
const label = (m) => `${m.year}-${m.month}${m.day ? `-${m.day}` : ''} ${cutText(m.title, HEADLINE_MAX)}`;

/**
 * Prepares the vault for comparison → `(item) => { sameLink, similar }`. `similar` ranks the
 * moments within 60 days by shared words, rare words counting most, so a story
 * the vault dates differently is still found.
 */
export function vaultIndex(moments) {
  const rows = moments.map((m) => ({ m, words: wordsOf(`${m.title} ${m.snippet ?? ''}`), links: linksIn(m), at: Date.UTC(m.year, m.month - 1, m.day || 15) }));
  const seen = new Map();
  for (const row of rows) for (const w of row.words) seen.set(w, (seen.get(w) ?? 0) + 1);
  const weight = (w) => Math.log((rows.length + 1) / (seen.get(w) ?? rows.length));
  return (item) => {
    const words = [...wordsOf(item.headline)];
    const links = (item.sources ?? []).map((s) => urlKey(s.url)).filter(Boolean);
    const at = Date.parse(item.observedOn);
    const similar = rows
      .filter((r) => Math.abs(r.at - at) <= SIMILAR_DAYS * DAY_MS)
      .map((r) => ({ r, shared: words.filter((w) => r.words.has(w)) }))
      .filter(({ shared }) => shared.length > 1)
      .map(({ r, shared }) => ({ r, score: shared.reduce((sum, w) => sum + weight(w), 0) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, SIMILAR_SHOWN);
    return {
      sameLink: rows.filter((r) => links.some((l) => r.links.has(l))).slice(0, SIMILAR_SHOWN).map((r) => label(r.m)),
      similar: similar.map(({ r }) => label(r.m)),
    };
  };
}

/** A value with every text and list cut to a size an agent can read. */
export function capped(value) {
  if (typeof value === 'string') return cutText(value, TEXT_MAX);
  if (Array.isArray(value)) return value.slice(0, LIST_MAX).map(capped);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).slice(0, 60).map(([k, v]) => [k, capped(v)]));
  return value;
}

/** One printed line. Google News redirects are left out: they are not citable publisher links. */
export function candidateLine(item, compare) {
  const { id, observedOn, heat, status, category } = item;
  const sources = (item.sources ?? [])
    .map((s) => s?.url)
    .filter((u) => typeof u === 'string' && u.length <= URL_MAX && !u.startsWith('https://news.google.com/'))
    .slice(0, SOURCES_MAX);
  return JSON.stringify({ id, observedOn, heat, status, category, headline: cutText(item.headline, HEADLINE_MAX), sources, ...compare(item) });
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
    console.log(cutText(JSON.stringify(capped(row), null, 2), ROW_MAX));
    return 0;
  }
  const result = selectCandidates(payload.items, reviewedIds(reviewedText()), nowMs);
  if (!result.live) throw new Error('the public live feed returned no items, same as a failed read on the site');
  const shown = pickForDay(result.candidates, nowMs);
  console.log(
    `current-tier: source=public-feed live=${result.live} qualifying=${result.qualifying} ` +
      `reviewed=${result.reviewed} candidates=${result.candidates.length} shown=${shown.length}`,
  );
  const compare = vaultIndex(await loadMoments());
  for (const item of shown) console.log(candidateLine(item, compare));
  return 0;
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'current-tier-candidates' });
