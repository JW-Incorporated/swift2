import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { transformSync } = require('@babel/core');
const plugin = require('./lucide-per-icon.js');
const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '../../..');

const transform = (code: string): string =>
  transformSync(code, {
    configFile: false,
    babelrc: false,
    plugins: [plugin],
    parserOpts: { plugins: ['typescript', 'jsx'] },
  }).code;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter((e) => e.isFile() && /(?<!\.test)\.tsx?$/.test(e.name))
    .map((e) => join(e.parentPath, e.name));
}

describe('lucide-per-icon', () => {
  it('imports each icon from its own file, following aliases and local names', () => {
    expect(transform(`import { Heart, AlertTriangle as Warn } from 'lucide-react';`)).toBe(
      'import Heart from "lucide-react/dist/esm/icons/heart.mjs";\n' +
        'import Warn from "lucide-react/dist/esm/icons/triangle-alert.mjs";',
    );
  });

  it('leaves types, non-icon exports and other packages on their original import', () => {
    expect(transform(`import { Heart, type LucideIcon } from 'lucide-react';`)).toContain(
      'import { type LucideIcon } from "lucide-react"',
    );
    for (const code of [
      `import type { LucideIcon } from 'lucide-react';`,
      `import { LucideProvider } from 'lucide-react';`,
      `import { Heart } from 'other-icons';`,
    ]) {
      expect(transform(code)).toBe(code);
    }
  });

  // One value import left on the barrel puts every icon back in the app bundle.
  it('resolves every icon the shared UI uses, so the barrel never ships', () => {
    const offenders: string[] = [];
    let rewritten = 0;
    const dirs = ['packages/ui/src', 'packages/experience/src', 'packages/shared/src', 'packages/content/src', 'apps/mobile/dom'];
    for (const file of dirs.flatMap((dir) => sourceFiles(join(repoRoot, dir)))) {
      const code = readFileSync(file, 'utf8');
      if (!/['"]lucide-react['"]/.test(code)) continue;
      const out = transform(code);
      if (out.includes('lucide-react/dist/esm/icons/')) rewritten += 1;
      const left = [...out.matchAll(/import (?!type )([^;]*?) from ["']lucide-react["']/g)].map((m) => m[1]);
      if (left.some((s) => s.replace(/[{}\s]/g, '').length > 0 && !/^\{\s*(type \w+(,\s*)?)+\s*\}$/.test(s))) {
        offenders.push(file);
      }
      // Forms the plugin does not rewrite.
      if (/export (?!type )[^;]*? from ["']lucide-react["']|(?:import|require)\(\s*["']lucide-react["']/.test(out)) offenders.push(file);
    }
    expect(offenders).toEqual([]);
    expect(rewritten).toBeGreaterThan(10);
  });
});
