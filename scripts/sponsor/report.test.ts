// The sponsor command against a checkout on disk, the real one included.
// Spec: docs/specs/2026-12-24-sponsor.md.
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkout } from './lib/checkout.test-helper';
import { readCommitted, readPrograms, ROOT } from './lib/read.mjs';
import { insideCheckout, main, mediaKit, NOT_READY, parseArgs, readRules, realLocation, tracker } from './report.mjs';

const run = (argv: string[], root: string) => {
  const out: string[] = [];
  const errs: string[] = [];
  const code = main(argv, { root, log: (s: string) => out.push(s), err: (s: string) => errs.push(s) });
  return { code, out: out.join('\n'), err: errs.join('\n') };
};

describe('reading the checkout', () => {
  it('takes only the dated snapshot files: nothing from groups/, nothing with another name', () => {
    const { snapshots, postMetrics, posted } = readCommitted(checkout(4));
    expect(snapshots.map((s: { date: string }) => s.date)).toEqual(['2026-12-01', '2026-12-24']);
    expect(postMetrics).toHaveLength(1);
    expect(posted).toHaveLength(1);
  });

  it('an empty folder gives an empty tracker, not a crash', () => {
    const t = tracker({ root: mkdtempSync(path.join(tmpdir(), 'sponsor-empty-')) });
    expect(t.asOf).toBeNull();
    expect(t.fired).toEqual([]);
  });
});

describe('report.mjs tracker', () => {
  it('prints the page, or JSON, or writes the file asked for', () => {
    const root = checkout(4);
    expect(run(['tracker'], root)).toMatchObject({ code: 0, err: '' });
    expect(run(['tracker'], root).out).toContain('video views in 30 days: 133 of 100,000');
    expect(JSON.parse(run(['tracker', '--json'], root).out).followers['followers.instagram']).toBe(4);
    const file = path.join(root, 'tracker.md');
    expect(run(['tracker', '--out', file], root).out).toBe('');
    expect(readFileSync(file, 'utf8')).toMatch(/^# Sponsor and creator-program thresholds\n/);
  });

  it('an unknown command prints the usage and changes nothing', () => {
    expect(run([], checkout(4))).toMatchObject({ code: 2, out: '' });
    expect(run(['--help'], checkout(4)).code).toBe(2);
  });
});

describe('report.mjs media-kit', () => {
  it('writes nothing below the floor unless --draft, and a draft is stamped', () => {
    const root = checkout(4);
    const dir = path.join(mkdtempSync(path.join(tmpdir(), 'sponsor-out-')), 'kit');
    const refused = run(['media-kit', '--out-dir', dir], root);
    expect(refused.code).toBe(NOT_READY);
    expect(refused.err).toContain('no media kit written');
    expect(existsSync(dir)).toBe(false);
    expect(run(['media-kit', '--out-dir', dir, '--draft'], root)).toMatchObject({ code: 0 });
    expect(readFileSync(path.join(dir, 'media-kit.md'), 'utf8')).toContain('DRAFT, not for sending');
    expect(readFileSync(path.join(dir, 'media-kit.html'), 'utf8')).toMatch(/^<!DOCTYPE html>/);
  });

  it('writes a clean kit at the floor, with the evidence week and the contact line given', () => {
    const root = checkout(1200);
    const dir = mkdtempSync(path.join(tmpdir(), 'sponsor-out-'));
    const evidence = path.join(dir, 'evidence.json');
    writeFileSync(evidence, JSON.stringify({ generatedFor: { end: '2026-12-20T23:59:59.999Z' }, traffic: { visitors: 99, pageviews: 365 } }));
    expect(run(['media-kit', '--out-dir', dir, '--evidence', evidence, '--contact', 'ask at the site'], root).code).toBe(0);
    const md = readFileSync(path.join(dir, 'media-kit.md'), 'utf8');
    expect(md).not.toMatch(/draft/i);
    expect(md).toContain('Site: 99 visitors and 365 pageviews in the week ending 2026-12-20');
    expect(md).toContain('Contact: ask at the site');
  });

  it('refuses a folder git could pick up, and needs a folder at all', () => {
    const root = checkout(1200);
    expect(run(['media-kit', '--out-dir', path.join(root, 'docs', 'kit'), '--draft'], root)).toMatchObject({ code: 2 });
    expect(existsSync(path.join(root, 'docs'))).toBe(false);
    expect(run(['media-kit'], root).code).toBe(2);
    expect(insideCheckout(path.join(root, '.scratch', 'kit'), root)).toBe(false);
    expect(insideCheckout(path.join(root, '.scratchy'), root)).toBe(true);
    expect(insideCheckout(root, root)).toBe(true);
    expect(insideCheckout(path.join(root, '..', 'elsewhere'), root)).toBe(false);
  });

  it('a folder in the checkout whose name starts with two dots is still inside it', () => {
    const root = checkout(1200);
    const dir = path.join(root, '..kit');
    expect(insideCheckout(dir, root)).toBe(true);
    expect(insideCheckout(path.join(root, '..kit', 'deep'), root)).toBe(true);
    expect(run(['media-kit', '--out-dir', dir, '--draft'], root)).toMatchObject({ code: 2 });
    expect(existsSync(dir)).toBe(false);
    expect(insideCheckout(path.join(root, '..'), root)).toBe(false);
    expect(insideCheckout(`${root}..kit`, root)).toBe(false);
  });

  it('a Windows 8.3 short name for the checkout does not get a kit past the guard', (ctx) => {
    if (process.platform !== 'win32') return ctx.skip();
    const root = checkout(1200);
    const out = spawnSync('cmd', ['/c', 'dir', '/x', '/ad', path.dirname(root)], { encoding: 'utf8' }).stdout ?? '';
    const line = out.split(/\r?\n/).find((l) => l.trimEnd().endsWith(` ${path.basename(root)}`) && /\s\S+~\d\s/.test(l));
    const short = line?.match(/\s(\S+~\d+)\s/)?.[1];
    if (!short) return ctx.skip(); // 8.3 names are off on this volume
    const viaShort = path.join(path.dirname(root), short, 'kit');
    expect(insideCheckout(viaShort, root)).toBe(true);
    expect(run(['media-kit', '--out-dir', viaShort, '--draft'], root)).toMatchObject({ code: 2 });
  });

  it('a link or junction that points into the checkout does not get a kit past the guard', (ctx) => {
    const root = checkout(1200);
    mkdirSync(path.join(root, 'docs'));
    const outside = mkdtempSync(path.join(tmpdir(), 'sponsor-link-'));
    const link = path.join(outside, 'looks-outside');
    const rootLink = path.join(outside, 'root-link');
    try {
      symlinkSync(path.join(root, 'docs'), link, 'junction');
      symlinkSync(root, rootLink, 'junction');
    } catch {
      ctx.skip(); // this machine does not let a test make a link
    }
    expect(realLocation(path.join(link, 'kit', 'new'))).toBe(path.join(realLocation(root), 'docs', 'kit', 'new'));
    expect(insideCheckout(link, root)).toBe(true);
    expect(insideCheckout(path.join(link, 'kit'), root)).toBe(true);
    expect(run(['media-kit', '--out-dir', path.join(link, 'kit')], root)).toMatchObject({ code: 2 });
    expect(readdirSync(path.join(root, 'docs'))).toEqual([]);
    // The checkout itself reached through a link: its real folders are still inside it.
    expect(insideCheckout(path.join(root, 'docs'), rootLink)).toBe(true);
    expect(insideCheckout(path.join(rootLink, 'docs', 'kit'), root)).toBe(true);
    // A real folder outside stays outside, whichever way the checkout is named.
    expect(insideCheckout(path.join(outside, 'kit'), rootLink)).toBe(false);
    expect(run(['media-kit', '--out-dir', path.join(outside, 'kit')], rootLink).code).toBe(0);
  });

  it('takes partner terms only from a local file handed to it', () => {
    const root = checkout(1200);
    const dir = mkdtempSync(path.join(tmpdir(), 'sponsor-out-'));
    const rules = path.join(dir, 'rules.txt');
    writeFileSync(rules, '- Every paid post is labelled as paid.\n\n* A second line.\n');
    expect(readRules(rules)).toEqual(['Every paid post is labelled as paid.', 'A second line.']);
    writeFileSync(path.join(dir, 'rules.json'), JSON.stringify(['One.', 2, ' Two. ']));
    expect(readRules(path.join(dir, 'rules.json'))).toEqual(['One.', 'Two.']);
    expect(readRules(path.join(dir, 'missing.txt'))).toEqual([]);
    expect(run(['media-kit', '--out-dir', dir], root).code).toBe(0);
    expect(readFileSync(path.join(dir, 'media-kit.md'), 'utf8')).not.toContain('How we work with partners');
    expect(run(['media-kit', '--out-dir', dir, '--rules', rules], root).code).toBe(0);
    expect(readFileSync(path.join(dir, 'media-kit.md'), 'utf8')).toContain('- A second line.');
  });

  it('parses flags with and without a value', () => {
    expect(parseArgs(['media-kit', '--draft', '--out-dir', 'x'])).toEqual({ command: 'media-kit', flags: { draft: true, 'out-dir': 'x' } });
  });
});

describe('against the real committed data', () => {
  it('builds the tracker and a kit from this checkout, the same twice', () => {
    const t = tracker();
    expect(t.asOf).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(t.programs).toHaveLength(readPrograms().programs.length);
    expect(JSON.stringify(tracker())).toBe(JSON.stringify(t));
    const kit = mediaKit();
    expect(kit.accounts.map((a: { platform: string }) => a.platform)).toEqual(['instagram', 'facebook', 'x', 'tiktok', 'youtube']);
    expect(kit.ready).toBe(t.fired.includes('kit-floor'));
    expect(existsSync(path.join(ROOT, 'social', 'metrics'))).toBe(true);
  });
});
