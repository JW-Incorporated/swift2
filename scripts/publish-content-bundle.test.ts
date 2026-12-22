// OS-012 tests (docs/specs/2026-09-05-one-source-three-surfaces.md §6):
// scripts/publish-content-bundle.mjs writes writeBundle()'s output plus the
// current.json pointer, and prunes stale versions by default.
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { RESYNC_SCRIPTS } from './build-content-bundle.mjs';
import { SYNC_TARGETS } from './lib/generated-content.mjs';
import { publishBundle } from './publish-content-bundle.mjs';

/** How a script names the published bundle (apps/web/public/content), as a path or as path parts. */
const READS_PUBLISHED_BUNDLE = /public\/content|['"]public['"],\s*['"]content['"]/;
const sourceOf = (script: string) => readFileSync(path.join(process.cwd(), script), 'utf-8');

describe('publishBundle', () => {
  let dir;

  afterEach(async () => {
    if (dir) await rm(dir, { recursive: true, force: true });
  });

  it('writes the bundle and a current.json pointer with the matching bundleVersion', async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'publish-content-bundle-'));
    const { manifest, pointerPath } = await publishBundle({ outRoot: dir, resync: false });

    const pointer = JSON.parse(await readFile(pointerPath, 'utf-8'));
    expect(pointer).toEqual({ bundleVersion: manifest.bundleVersion });
    expect(pointerPath).toBe(path.join(dir, 'current.json'));

    const eras = JSON.parse(await readFile(path.join(dir, manifest.bundleVersion, 'eras.json'), 'utf-8'));
    expect(Array.isArray(eras)).toBe(true);
  }, 60_000);

  it('writes the remote app config next to current.json, never as a manifest entry', async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'publish-content-bundle-appcfg-'));
    const { manifest, appConfigPath } = await publishBundle({ outRoot: dir, resync: false });

    expect(appConfigPath).toBe(path.join(dir, 'app-config.json'));
    const written = JSON.parse(await readFile(appConfigPath, 'utf-8'));
    const source = JSON.parse(await readFile(path.join(process.cwd(), 'config', 'mobile', 'app-config.json'), 'utf-8'));
    expect(written).toEqual(source);
    expect(existsSync(path.join(dir, manifest.bundleVersion, 'app-config.json'))).toBe(false);
    expect(JSON.stringify(manifest.files)).not.toContain('app-config');
  }, 60_000);

  it('fails the publish when the app config is invalid', async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'publish-content-bundle-badcfg-'));
    const badConfig = path.join(dir, 'bad-app-config.json');
    await writeFile(badConfig, JSON.stringify({ routeFlags: { song: 'nope' } }));
    const outRoot = path.join(dir, 'out');

    await expect(
      publishBundle({ outRoot, resync: false, appConfigPath: badConfig }),
    ).rejects.toThrow(/invalid app config/);
    expect(existsSync(path.join(outRoot, 'current.json'))).toBe(false);
  }, 60_000);

  // The first publish on a clean checkout has no published bundle to read yet, so the resync must
  // run first and must not need one. This used to be proven by renaming the real
  // apps/web/public/content away for the length of a publish, which took the bundle from every
  // other test file running at the same time: a week of red content PRs (#7821, #7948). Now the
  // order is watched through an injected resync, and the list is checked as a list.
  it('resyncs before it writes the first published current.json pointer', async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'publish-content-bundle-resync-'));
    const seen: boolean[] = [];
    const { manifest, pointerPath } = await publishBundle({
      outRoot: dir,
      resync: true,
      resyncWith: () => seen.push(existsSync(path.join(dir, 'current.json'))),
    });

    expect(seen).toEqual([false]);
    expect(JSON.parse(await readFile(pointerPath, 'utf-8'))).toEqual({ bundleVersion: manifest.bundleVersion });
  }, 60_000);

  it('never resyncs with a generator that reads the published bundle', () => {
    const needsBundle = SYNC_TARGETS.filter((t) => t.requiresPublishedBundle).map((t) => t.sync);
    expect(needsBundle.length).toBeGreaterThan(0);
    expect(RESYNC_SCRIPTS.filter((script) => needsBundle.includes(script))).toEqual([]);
    expect(RESYNC_SCRIPTS.filter((script) => READS_PUBLISHED_BUNDLE.test(sourceOf(script)))).toEqual([]);
    // And the flag is not forgotten on a generator that does read it.
    const unflagged = SYNC_TARGETS.filter((t) => !t.requiresPublishedBundle && READS_PUBLISHED_BUNDLE.test(sourceOf(t.sync)));
    expect(unflagged.map((t) => t.sync)).toEqual([]);
  });

  it('is deterministic: two publishes of the same content yield the same bundleVersion and pointer', async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'publish-content-bundle-det-'));
    const first = await publishBundle({ outRoot: dir, resync: false, generatedAt: '2026-01-01T00:00:00.000Z' });
    const second = await publishBundle({ outRoot: dir, resync: false, generatedAt: '2026-06-01T00:00:00.000Z' });
    expect(first.manifest.bundleVersion).toBe(second.manifest.bundleVersion);
    const pointer = JSON.parse(await readFile(path.join(dir, 'current.json'), 'utf-8'));
    expect(pointer.bundleVersion).toBe(second.manifest.bundleVersion);
  }, 60_000);

  it('prunes stale <bundleVersion>/ directories by default (keepPrevious: false)', async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'publish-content-bundle-prune-'));
    const staleDir = path.join(dir, 'stale-version-abc123');
    await mkdir(staleDir, { recursive: true });
    await writeFile(path.join(staleDir, 'eras.json'), '[]\n');

    const { manifest } = await publishBundle({ outRoot: dir, resync: false });

    const { readdir } = await import('node:fs/promises');
    const entries = await readdir(dir, { withFileTypes: true });
    const dirNames = entries.filter((e) => e.isDirectory()).map((e) => e.name);
    expect(dirNames).toEqual([manifest.bundleVersion]);
  }, 60_000);

  it('keeps stale <bundleVersion>/ directories when keepPrevious is true', async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'publish-content-bundle-keep-'));
    const staleDir = path.join(dir, 'stale-version-def456');
    await mkdir(staleDir, { recursive: true });
    await writeFile(path.join(staleDir, 'eras.json'), '[]\n');

    const { manifest } = await publishBundle({ outRoot: dir, resync: false, keepPrevious: true });

    const { readdir } = await import('node:fs/promises');
    const entries = await readdir(dir, { withFileTypes: true });
    const dirNames = entries.filter((e) => e.isDirectory()).map((e) => e.name).sort();
    expect(dirNames).toEqual(['stale-version-def456', manifest.bundleVersion].sort());
  }, 60_000);
});
