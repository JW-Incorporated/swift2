#!/usr/bin/env node
// Regenerates apps/web/lib/longlive/on-this-day-ledger.generated.ts: every
// tour night and every release, by date, for the On This Day pages
// (docs/specs/2026-12-23-on-this-day.md). Mirrors
// scripts/sync-longlive-era-secrets.mjs: local seed files only, no database.
//
// Source of truth: supabase/seed/tours/tours.mjs (`dates[]`, the per-city
// ledger transcribed from each tour's cited "Tour dates" table) and
// supabase/seed/releases/releases.mjs. Until this script, both reached only
// the database. Runs at build time (`prebuild` in apps/web/package.json), so
// the pages stay static: no per-request read.
//
// Pure normalization lives in the exported functions so it can be unit-tested
// (scripts/sync-longlive-on-this-day.test.ts); `main` only runs when the file
// is invoked directly.

import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, SLUG_TO_ERA_ID, esc } from './lib/longlive-sync-shared.mjs';
import { runMain } from './lib/cli.mjs';

const TOURS_FILE = path.join(ROOT, 'supabase', 'seed', 'tours', 'tours.mjs');
const RELEASES_FILE = path.join(ROOT, 'supabase', 'seed', 'releases', 'releases.mjs');
const OUT_FILE = path.join(ROOT, 'apps', 'web', 'lib', 'longlive', 'on-this-day-ledger.generated.ts');

const ISO_DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const trimmed = (v) => (typeof v === 'string' ? v.trim() : '');

/** A real calendar date: `2023-02-30` matches the pattern and is still dropped. */
export function isIsoDay(value) {
  if (typeof value !== 'string' || !ISO_DAY.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** The citation a ledger row stands on: the tour's or release's first source with a URL. */
function firstSource(sources) {
  const source = (Array.isArray(sources) ? sources : []).find((s) => trimmed(s?.source_url));
  if (!source) return null;
  return { name: trimmed(source.publisher) || 'Source', url: trimmed(source.source_url) };
}

/**
 * Every tour night with a date, a city and a venue, oldest first. A tour with
 * no cited source contributes nothing: an unsourced row is never printed.
 */
export function buildTourNights(tours) {
  const nights = [];
  for (const tour of Array.isArray(tours) ? tours : []) {
    const title = trimmed(tour?.title);
    const source = firstSource(tour?.sources);
    if (!title || !source) continue;
    const eraId = SLUG_TO_ERA_ID[tour.eraSlug] ?? tour.eraSlug;
    for (const row of Array.isArray(tour.dates) ? tour.dates : []) {
      const city = trimmed(row?.city);
      const venue = trimmed(row?.venue);
      if (!isIsoDay(row?.date) || !city || !venue) continue;
      nights.push({ date: row.date, tour: title, eraId, city, venue, country: trimmed(row.country), source });
    }
  }
  return nights.sort((a, b) => a.date.localeCompare(b.date) || a.tour.localeCompare(b.tour));
}

/** Every release with a full date and a cited source, oldest first. */
export function buildReleases(releases) {
  const out = [];
  for (const release of Array.isArray(releases) ? releases : []) {
    const title = trimmed(release?.title);
    const source = firstSource(release?.sources);
    if (!title || !source || !isIsoDay(release?.releaseDate)) continue;
    out.push({
      date: release.releaseDate,
      title,
      kind: trimmed(release.kind) || 'album',
      eraId: SLUG_TO_ERA_ID[release.eraSlug] ?? release.eraSlug,
      source,
    });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}

const sourceLiteral = (s) => `{ name: ${esc(s.name)}, url: ${esc(s.url)} }`;

/** Render the generated TypeScript module. Pure string building. */
export function renderModule({ nights, releases }) {
  const lines = [];
  lines.push('// GENERATED FILE — do not hand-edit.');
  lines.push('// Produced by scripts/sync-longlive-on-this-day.mjs from supabase/seed/tours/tours.mjs');
  lines.push("// and supabase/seed/releases/releases.mjs. Re-run that script; don't edit this file directly.");
  lines.push('');
  lines.push("import type { EraId } from '@swift2/experience';");
  lines.push('');
  lines.push('export interface LedgerSource {');
  lines.push('  name: string;');
  lines.push('  url: string;');
  lines.push('}');
  lines.push('');
  lines.push('export interface TourNight {');
  lines.push('  /** YYYY-MM-DD. */');
  lines.push('  date: string;');
  lines.push('  tour: string;');
  lines.push('  eraId: EraId;');
  lines.push('  city: string;');
  lines.push('  venue: string;');
  lines.push('  country: string;');
  lines.push('  source: LedgerSource;');
  lines.push('}');
  lines.push('');
  lines.push('export interface DatedRelease {');
  lines.push('  /** YYYY-MM-DD. */');
  lines.push('  date: string;');
  lines.push('  title: string;');
  lines.push('  /** album | rerecording | deluxe | ep | live */');
  lines.push('  kind: string;');
  lines.push('  eraId: EraId;');
  lines.push('  source: LedgerSource;');
  lines.push('}');
  lines.push('');
  lines.push('export const TOUR_NIGHTS: TourNight[] = [');
  for (const n of nights) {
    lines.push(
      `  { date: ${esc(n.date)}, tour: ${esc(n.tour)}, eraId: ${esc(n.eraId)}, city: ${esc(n.city)}, venue: ${esc(n.venue)}, country: ${esc(n.country)}, source: ${sourceLiteral(n.source)} },`,
    );
  }
  lines.push('];');
  lines.push('');
  lines.push('export const DATED_RELEASES: DatedRelease[] = [');
  for (const r of releases) {
    lines.push(
      `  { date: ${esc(r.date)}, title: ${esc(r.title)}, kind: ${esc(r.kind)}, eraId: ${esc(r.eraId)}, source: ${sourceLiteral(r.source)} },`,
    );
  }
  lines.push('];');
  lines.push('');
  return lines.join('\n');
}

async function main() {
  const tours = (await import(pathToFileURL(TOURS_FILE).href)).default?.tours;
  const releases = (await import(pathToFileURL(RELEASES_FILE).href)).default?.releases;
  const ledger = { nights: buildTourNights(tours), releases: buildReleases(releases) };
  await writeFile(OUT_FILE, renderModule(ledger), 'utf-8');
  console.log(
    `Synced ${ledger.nights.length} tour nights and ${ledger.releases.length} releases -> ${path.relative(ROOT, OUT_FILE)}`,
  );
}

// Only run when invoked directly: importing for the pure functions (tests)
// must not write files.
const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (invokedDirectly) {
  runMain(main, { name: 'sync-longlive-on-this-day' });
}
