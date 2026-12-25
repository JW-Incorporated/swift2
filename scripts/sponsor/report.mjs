#!/usr/bin/env node
// Sponsor lane tools (spec docs/specs/2026-12-24-sponsor.md).
// Both read committed files only: no network, no secret, no clock.
//
//   node scripts/sponsor/report.mjs tracker [--json] [--out <file>]
//     How far we are from each creator program and sponsor tier, and when today's pace gets there.
//
//   node scripts/sponsor/report.mjs media-kit --out-dir <folder> [--draft] [--evidence <file>] [--contact "<line>"] [--rules <file>]
//     Writes media-kit.md and media-kit.html. Below the floor in programs.json it refuses (exit 3)
//     unless --draft, and a draft is stamped as one. --evidence is a weekly file from
//     scripts/marjorie/growth-data.mjs --out, for the site's visitors. --rules is a local file of
//     partner terms, one a line (or a JSON list); without it the kit has no such section. The
//     folder must be outside the checkout, or under .scratch/: a kit carries what the owner chose
//     to say to one partner, and is never committed or published.
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { runMain } from '../lib/cli.mjs';
import { isMain } from '../lib/is-main.mjs';
import { metricsFrom } from './lib/metrics.mjs';
import { buildTracker, renderTrackerMarkdown } from './lib/tracker.mjs';
import { buildMediaKit, siteFromEvidence } from './lib/media-kit.mjs';
import { renderMediaKitHtml, renderMediaKitMarkdown } from './lib/media-kit-render.mjs';
import { ROOT, readCommitted, readJson, readPrograms, readProperty } from './lib/read.mjs';

export const NOT_READY = 3;
const USAGE = 'usage: report.mjs tracker [--json] [--out <file>] | media-kit --out-dir <folder> [--draft] [--evidence <file>] [--contact "<line>"] [--rules <file>]';

export function parseArgs(argv) {
  const flags = {};
  const rest = [];
  for (let i = 0; i < argv.length; i += 1) {
    if (!argv[i].startsWith('--')) { rest.push(argv[i]); continue; }
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) flags[argv[i].slice(2)] = true;
    else { flags[argv[i].slice(2)] = next; i += 1; }
  }
  return { command: rest[0], flags };
}

/**
 * Where `target` really is: links and junctions followed on the part of the path that exists, the
 * rest (folders the command would make) put back on the end.
 */
export function realLocation(target) {
  let existing = path.resolve(target);
  const rest = [];
  for (;;) {
    try {
      // .native also expands Windows 8.3 short names (MO421A~1), which the JS version leaves as they are.
      return path.join(realpathSync.native(existing), ...rest);
    } catch {
      const parent = path.dirname(existing);
      if (parent === existing) return path.resolve(target);
      rest.unshift(path.basename(existing));
      existing = parent;
    }
  }
}

/**
 * True when `dir` would put a kit where git could pick it up: inside the checkout and not under
 * .scratch/. Judged on the real location, so a link or junction that points into the checkout is
 * inside it, and on whole path parts, so a folder named `..kit` in the checkout is inside too.
 */
export function insideCheckout(dir, root = ROOT) {
  const rel = path.relative(realLocation(root), realLocation(dir));
  if (rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) return false;
  return rel.split(path.sep)[0] !== '.scratch';
}

/** Partner terms from a local file: a JSON list of lines, or plain text with one a line. Empty when the file cannot be read. */
export function readRules(file) {
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return [];
  }
  let lines;
  try {
    lines = JSON.parse(text);
  } catch {
    lines = text.split(/\r?\n/);
  }
  return (Array.isArray(lines) ? lines : []).filter((l) => typeof l === 'string').map((l) => l.replace(/^\s*[-*]\s+/, '').trim()).filter(Boolean);
}

export function tracker({ root = ROOT, programs = readPrograms() } = {}) {
  const { snapshots, postMetrics } = readCommitted(root);
  return buildTracker({ metrics: metricsFrom({ snapshots, postMetrics }), programs });
}

export function mediaKit({ root = ROOT, programs = readPrograms(), property = readProperty(), evidence = null, contact = null, rules = [] } = {}) {
  const { snapshots, postMetrics, posted } = readCommitted(root);
  const metrics = metricsFrom({ snapshots, postMetrics });
  return buildMediaKit({ metrics, snapshots, posted, postMetrics, property, programs, site: siteFromEvidence(evidence), contact, rules });
}

export function main(argv = process.argv.slice(2), { root = ROOT, log = console.log, err = console.error } = {}) {
  const { command, flags } = parseArgs(argv);
  if (command === 'tracker') {
    const result = tracker({ root });
    const text = flags.json === true ? `${JSON.stringify(result, null, 2)}\n` : renderTrackerMarkdown(result);
    if (typeof flags.out === 'string') writeFileSync(flags.out, text);
    else log(text.trimEnd());
    return 0;
  }
  if (command === 'media-kit') {
    const dir = flags['out-dir'];
    if (typeof dir !== 'string') { err(USAGE); return 2; }
    if (insideCheckout(dir, root)) { err(`sponsor: ${dir} is inside the checkout; a media kit is never committed. Use a folder outside it, or .scratch/.`); return 2; }
    const kit = mediaKit({
      root,
      evidence: typeof flags.evidence === 'string' ? readJson(flags.evidence) : null,
      contact: typeof flags.contact === 'string' ? flags.contact : null,
      rules: typeof flags.rules === 'string' ? readRules(flags.rules) : [],
    });
    if (!kit.ready && flags.draft !== true) {
      err(`sponsor: no media kit written. ${kit.reasons.join(' ')} Pass --draft to see the layout.`);
      return NOT_READY;
    }
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'media-kit.md'), renderMediaKitMarkdown(kit));
    writeFileSync(path.join(dir, 'media-kit.html'), renderMediaKitHtml(kit));
    log(`sponsor: wrote media-kit.md and media-kit.html to ${dir}${kit.ready ? '' : ' (DRAFT)'}`);
    return 0;
  }
  err(USAGE);
  return 2;
}

if (isMain(import.meta.url, process.argv[1])) runMain(() => main(), { name: 'sponsor-report' });
