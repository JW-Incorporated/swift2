import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  measureRoutes,
  parseRouteManifest,
  READER_ROUTE,
  ROUTE_JS_BUDGET_BYTES,
  ROUTE_MANIFEST,
  routesOverBudget,
} from './lib/route-js.mjs';

const root = resolve(__dirname, '..');

/** A manifest in the form Turbopack writes it: an IIFE that sets one key of `__RSC_MANIFEST`. */
function manifest(route: string, entries: Record<string, string[]>): string {
  const body = JSON.stringify({ clientModules: {}, entryJSFiles: entries });
  return `(() => {\nconst m = ${body};\n(globalThis.__RSC_MANIFEST ??= {})[${JSON.stringify(route)}] = m;\n})();\n`;
}

const LAYOUT = '[project]/apps/web/app/layout';

describe('per-page client JS budget (scripts/lib/route-js.mjs)', () => {
  it('reads a route and its chunk files once each from a manifest', () => {
    const source = manifest('/story/[slug]/page', {
      [LAYOUT]: ['static/chunks/layout.js'],
      '[project]/apps/web/app/error': ['static/chunks/layout.js', 'static/chunks/error.js'],
      '[project]/apps/web/app/story/[slug]/page': ['static/chunks/layout.js', 'static/chunks/page.js'],
    });
    expect(parseRouteManifest(source)).toEqual({
      route: '/story/[slug]/page',
      files: ['static/chunks/error.js', 'static/chunks/layout.js', 'static/chunks/page.js'],
    });
  });

  it('refuses a file it cannot read as a manifest, so the gate never passes on nothing', () => {
    expect(() => parseRouteManifest('globalThis.somethingElse = 1;')).toThrow(/entryJSFiles/);
    expect(() => parseRouteManifest('(globalThis.__RSC_MANIFEST ??= {})["/x/page"] = {};')).toThrow(/entryJSFiles/);
    expect(() => routesOverBudget([{ route: READER_ROUTE, bytes: 9e6, files: [] }])).toThrow(/no page routes/);
    expect(() => measureRoutes(join(tmpdir(), 'no-such-build-output'))).toThrow();
  });

  it('measures a build tree and fails the page a barrel import bloats, never the reader', () => {
    const nextDir = mkdtempSync(join(tmpdir(), 'route-js-'));
    const chunk = (name: string, bytes: number) => {
      mkdirSync(join(nextDir, 'static/chunks'), { recursive: true });
      writeFileSync(join(nextDir, 'static/chunks', name), 'x'.repeat(bytes));
      return `static/chunks/${name}`;
    };
    const route = (dir: string, key: string, entries: Record<string, string[]>) => {
      mkdirSync(join(nextDir, 'server/app', dir), { recursive: true });
      writeFileSync(join(nextDir, 'server/app', dir, ROUTE_MANIFEST), manifest(key, entries));
    };
    // The sizes measured on 2026-12-23: the layout as it was (337 KB) and as it is (31 KB).
    const before = chunk('layout-with-barrels.js', 345_102);
    const after = chunk('layout.js', 32_074);
    const page = chunk('story.js', 16_526);
    const vault = chunk('vault.js', 4_000_000);
    route('', READER_ROUTE, { [LAYOUT]: [after], page: [after, vault] });
    route('story/[slug]', '/story/[slug]/page', { [LAYOUT]: [after], page: [after, page] });
    route('era/[eraId]', '/era/[eraId]/page', { [LAYOUT]: [before], page: [before, page] });

    const routes = measureRoutes(nextDir);
    expect(routes.map((r) => [r.route, r.bytes])).toEqual([
      [READER_ROUTE, 4_032_074],
      ['/era/[eraId]/page', 361_628],
      ['/story/[slug]/page', 48_600],
    ]);
    expect(routesOverBudget(routes).map((r) => r.route)).toEqual(['/era/[eraId]/page']);
    expect(ROUTE_JS_BUDGET_BYTES).toBeLessThan(345_102);
  });
});

// The same rule from the source, so it fails in the unit suite with the import named, before any
// build: the client code every page loads must not reach a package barrel or zod.
const PACKAGE_DIRS = new Map(
  readdirSync(join(root, 'packages'))
    .map((dir) => join(root, 'packages', dir))
    .filter((dir) => existsSync(join(dir, 'package.json')))
    .map((dir) => [JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).name as string, dir]),
);

function fileAt(base: string): string | null {
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]) {
    if (existsSync(c) && statSync(c).isFile()) return c;
  }
  return null;
}

/** A workspace import through the package's own `exports` map, as every bundler resolves it. */
function workspaceFile(spec: string): string | null {
  const name = spec.split('/').slice(0, 2).join('/');
  const dir = PACKAGE_DIRS.get(name);
  if (!dir) return null;
  const sub = `.${spec.slice(name.length)}`;
  const exportsMap: Record<string, string> = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).exports;
  for (const [key, target] of Object.entries(exportsMap)) {
    if (key === sub) return fileAt(join(dir, target));
    const [head, tail] = key.split('*');
    if (tail !== undefined && sub.startsWith(head!) && sub.endsWith(tail)) {
      return fileAt(join(dir, target.replaceAll('*', sub.slice(head!.length, sub.length - tail.length))));
    }
  }
  return null;
}

const STATIC_IMPORT = /(?:^|\n)\s*(?:import|export)\s+([^'";]*?)\s*from\s*['"]([^'"]+)['"]|(?:^|\n)\s*import\s*['"]([^'"]+)['"]/g;

/** True for `import type …` and for `import { type A, type B } …`: nothing is left to load. */
function typeOnly(clause: string): boolean {
  if (/^type\s/.test(clause)) return true;
  const named = clause.match(/^\{([\s\S]*)\}$/);
  return !!named && named[1]!.split(',').every((s) => s.trim() === '' || /^type\s/.test(s.trim()));
}

/** Every file and bare package the entry loads at runtime, with the import chain that reached it. */
function runtimeGraph(entry: string): Map<string, string[]> {
  const reached = new Map<string, string[]>([[entry, [entry]]]);
  const queue = [entry];
  while (queue.length > 0) {
    const file = queue.shift()!;
    for (const m of readFileSync(file, 'utf8').matchAll(STATIC_IMPORT)) {
      const spec = m[2] ?? m[3]!;
      if (m[2] && typeOnly(m[1]!.trim())) continue;
      const target = spec.startsWith('.')
        ? fileAt(resolve(dirname(file), spec))
        : spec.startsWith('@/')
          ? fileAt(join(root, 'apps/web', spec.slice(2)))
          : spec.startsWith('@swift2/')
            ? workspaceFile(spec)
            : spec;
      if (target === null) throw new Error(`cannot resolve "${spec}" from ${file}`);
      if (reached.has(target)) continue;
      reached.set(target, [...reached.get(file)!, target]);
      if (target !== spec && /\.tsx?$/.test(target)) queue.push(target);
    }
  }
  return reached;
}

describe('the client code every page loads stays off the package barrels', () => {
  const FORBIDDEN = [
    join(root, 'packages/ui/src/index.ts'),
    join(root, 'packages/content/src/index.ts'),
    join(root, 'packages/experience/src/index.ts'),
    'zod',
  ];
  // The root layout's two client components, and the shared ones the findable pages render.
  const ENTRIES = [
    'apps/web/lib/host-adapter-provider.tsx',
    'apps/web/components/SiteAnalytics.tsx',
    'packages/ui/src/reader/legal/SiteFooter.tsx',
    'packages/ui/src/reader/era/MomentVideo.tsx',
    'packages/ui/src/reader/era/SignificanceBadge.tsx',
  ];

  it.each(ENTRIES)('%s', (entry) => {
    const graph = runtimeGraph(join(root, entry));
    const short = (p: string) => p.replace(root, '').replace(/\\/g, '/');
    const hits = FORBIDDEN.filter((f) => graph.has(f)).map((f) => graph.get(f)!.map(short).join(' -> '));
    expect(hits, 'import the one file (a package subpath) instead of the barrel').toEqual([]);
    // The walk really followed something: each entry reaches React or the host seam.
    expect(graph.size).toBeGreaterThan(1);
  });

  it('the walk sees a barrel when one is imported (the reader does)', () => {
    const graph = runtimeGraph(join(root, 'apps/web/components/longlive/LongLive.tsx'));
    expect(graph.has(join(root, 'packages/experience/src/index.ts'))).toBe(true);
  });
});
