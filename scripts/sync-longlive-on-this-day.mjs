#!/usr/bin/env node
// Regenerates apps/web/lib/longlive/on-this-day-ledger.generated.ts: every
// tour night and every release, by date, for the On This Day pages
// (docs/specs/2026-12-23-on-this-day.md). Mirrors
// scripts/sync-longlive-era-secrets.mjs: local seed files only, no database.
//
// Source of truth: supabase/seed/tours/tours.mjs (`dates[]`, the per-city
// ledger transcribed from each tour's cited "Tour dates" table) and
// supabase/seed/releases/releases.mjs, with each release day taken only when
// supabase/seed/releases/_day-check.mjs has checked it against a source that
// is not Wikipedia. Until this script, tours and releases reached only the
// database. Runs at build time (`prebuild` in apps/web/package.json), so
// the pages stay static: no per-request read.
//
// It also reads the story seeds (supabase/seed/content) and stops, with the
// build, when a ledger date and a vault story date one event two ways
// (scripts/lib/on-this-day-guard.mjs; spec §11).
//
// Pure normalization lives in the exported functions so it can be unit-tested
// (scripts/sync-longlive-on-this-day.test.ts); `main` only runs when the file
// is invoked directly.

import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, SLUG_TO_ERA_ID, esc } from './lib/longlive-sync-shared.mjs';
import { runMain } from './lib/cli.mjs';
import { EXCEPTIONS_FILE, assertLedgerAgreesWithStories, loadExceptions, loadStories } from './lib/on-this-day-guard.mjs';

const TOURS_FILE = path.join(ROOT, 'supabase', 'seed', 'tours', 'tours.mjs');
const RELEASES_FILE = path.join(ROOT, 'supabase', 'seed', 'releases', 'releases.mjs');
const DAY_CHECK_FILE = path.join(ROOT, 'supabase', 'seed', 'releases', '_day-check.mjs');
const STORIES_DIR = path.join(ROOT, 'supabase', 'seed', 'content');
const OUT_FILE = path.join(ROOT, 'apps', 'web', 'lib', 'longlive', 'on-this-day-ledger.generated.ts');

const ISO_DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const trimmed = (v) => (typeof v === 'string' ? v.trim() : '');

/** A real calendar date: `2023-02-30` matches the pattern and is still dropped. */
export function isIsoDay(value) {
  if (typeof value !== 'string' || !ISO_DAY.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

const cited = (source) => ({ name: trimmed(source.publisher) || 'Source', url: trimmed(source.source_url) });

/**
 * The citation a tour night stands on: the tour's first source. Every night
 * was transcribed from that source's "Tour dates" table (the header of
 * supabase/seed/tours/tours.mjs), and the tour's press sources are about the
 * staging or the gross, not the nights, so citing one of them for a night
 * would point a reader at a page that does not list it.
 */
function tourSource(sources) {
  const first = (Array.isArray(sources) ? sources : []).find((s) => trimmed(s?.source_url));
  return first ? cited(first) : null;
}

const isWikipedia = (url) => {
  try {
    return /(^|\.)wikipedia\.org$/i.test(new URL(trimmed(url)).hostname);
  } catch {
    return true; // not a URL at all: not a source to print either
  }
};

/** A day-check entry (supabase/seed/releases/_day-check.mjs) that settles a day: a day, a publisher and a page that is not Wikipedia. */
const settles = (entry) =>
  Boolean(entry) && !entry.unconfirmed && isIsoDay(entry.day) && trimmed(entry.publisher) && !isWikipedia(entry.url);

/**
 * Where the release seed and the day check disagree, as messages. Any of
 * these stops the build: a releaseDate changed without re-checking the day,
 * or a check entry for a release that is not in the seed.
 */
export function releaseDayProblems(releases, dayCheck) {
  const rows = Array.isArray(releases) ? releases : [];
  const check = dayCheck ?? {};
  const problems = [];
  for (const release of rows) {
    const entry = check[release?.slug];
    if (!entry || entry.unconfirmed) continue;
    if (!settles(entry)) problems.push(`${release.slug}: its day check needs a day, a publisher and a source that is not Wikipedia`);
    else if (entry.day !== release.releaseDate)
      problems.push(`${release.slug}: releases.mjs says ${release.releaseDate}, but the day checked against ${entry.publisher} is ${entry.day}`);
  }
  const known = new Set(rows.map((r) => r?.slug));
  for (const slug of Object.keys(check)) if (!known.has(slug)) problems.push(`${slug}: checked in _day-check.mjs but not a release in releases.mjs`);
  return problems;
}

/**
 * Every tour night with a date, a city and a venue, oldest first. A tour with
 * no cited source contributes nothing: an unsourced row is never printed.
 */
export function buildTourNights(tours) {
  const nights = [];
  for (const tour of Array.isArray(tours) ? tours : []) {
    const title = trimmed(tour?.title);
    const source = tourSource(tour?.sources);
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

/**
 * Every release whose day has been checked, oldest first, cited to the source
 * the check names. A release with no check, or one marked unconfirmed, is left
 * out: a date page states a day as fact, so an unchecked day is not printed.
 */
export function buildReleases(releases, dayCheck) {
  const check = dayCheck ?? {};
  const out = [];
  for (const release of Array.isArray(releases) ? releases : []) {
    const title = trimmed(release?.title);
    const entry = check[release?.slug];
    if (!title || !isIsoDay(release?.releaseDate) || !settles(entry) || entry.day !== release.releaseDate) continue;
    out.push({
      date: release.releaseDate,
      title,
      kind: trimmed(release.kind) || 'album',
      eraId: SLUG_TO_ERA_ID[release.eraSlug] ?? release.eraSlug,
      source: { name: trimmed(entry.publisher), url: trimmed(entry.url) },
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
  const dayCheck = (await import(pathToFileURL(DAY_CHECK_FILE).href)).default;
  const problems = releaseDayProblems(releases, dayCheck);
  if (problems.length > 0) {
    throw new Error(
      ['On This Day: the release seed and its day check disagree.', ...problems.map((p) => `  - ${p}`), 'Check the day against the source, then make supabase/seed/releases/releases.mjs and _day-check.mjs agree.'].join('\n'),
    );
  }
  const ledger = { nights: buildTourNights(tours), releases: buildReleases(releases, dayCheck) };
  // A date the vault's own stories contradict stops the build (scripts/lib/on-this-day-guard.mjs).
  const printed = new Map(ledger.releases.map((r) => [r.title, r.date]));
  assertLedgerAgreesWithStories({
    releases: (Array.isArray(releases) ? releases : []).map((r) => ({ title: r?.title, date: printed.get(trimmed(r?.title)) ?? null })),
    nights: ledger.nights,
    stories: await loadStories(STORIES_DIR),
    exceptions: await loadExceptions(path.join(ROOT, EXCEPTIONS_FILE)),
  });
  await writeFile(OUT_FILE, renderModule(ledger), 'utf-8');
  const held = (Array.isArray(releases) ? releases : []).filter((r) => !printed.has(trimmed(r?.title))).map((r) => r.slug);
  console.log(
    `Synced ${ledger.nights.length} tour nights and ${ledger.releases.length} releases -> ${path.relative(ROOT, OUT_FILE)}` +
      (held.length > 0 ? ` (kept off the date pages, day not settled: ${held.join(', ')})` : ''),
  );
}

// Only run when invoked directly: importing for the pure functions (tests)
// must not write files.
const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (invokedDirectly) {
  runMain(main, { name: 'sync-longlive-on-this-day' });
}
