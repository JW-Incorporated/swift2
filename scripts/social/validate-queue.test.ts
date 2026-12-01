// Tree Overhaul T5 (docs/specs/tree-overhaul/t5-lessons-ledger.md, spec
// AC#3) — confirms validate-queue.mjs's own wiring: it reads social/lessons.md
// from a real file on disk, parses it via lib/lessons.mjs, and threads the
// active rule ids into validateQueueItem. lib/queue-schema.test.ts already
// covers validateQueueItem's own rulesChecked enforcement in isolation; this
// file is only about the disk-reading glue validate-queue.mjs adds on top,
// against real fixture files (never the repo's own social/lessons.md).
import { describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { contentHash } from './lib/queue.mjs';
import { readActiveLessonIds, unlinkedDuplicateFindings, validateDir, validateLedgersDisjoint, validatePhotoLibrary } from './validate-queue.mjs';

const validCritique = {
  v: 1,
  scores: { onStrategy: 5, onVoice: 4, specific: 5, mediaEarnsItsPlace: 4, notEmbarrassed: 5 },
  total: 23,
  rationale: 'A real pitch sentence, plain English, well under the character cap for this fixture.',
  rulesChecked: [],
  revision: 1,
};

// site-screen (not "photo") so validatePhotoInventoryBinding — which
// validateDir also runs, against the REAL social/photo-library.json — is a
// documented no-op (queue-schema.mjs: `mediaKind !== 'photo' && no photo
// tiles` returns `[]` immediately), independent of this task's fixtures.
function validItem(overrides: Record<string, unknown> = {}) {
  return {
    platform: 'instagram',
    lane: 'calendar',
    body: 'a real caption',
    media: ['/social/library/mood-chat-screen.png'],
    altText: ['A screenshot of the mood chat feature.'],
    mediaKind: 'site-screen',
    scheduledAt: '2026-08-12T23:00:00Z',
    critique: validCritique,
    ...overrides,
  };
}

const oneActiveRuleLedger = [
  '### L002 — Second rule',
  '',
  '- **Status:** active',
  '- **First seen:** 2026-09-01 (PR #1)',
  '- **Times fired:** 1',
  '- **Last fired:** 2026-09-01 (PR #1)',
  '- **Evidence:** [#1 ✏️](https://example.com)',
  '- **Codify:** —',
  '',
  '**You said:** "example"',
  '',
  '**So I:** do the thing.',
].join('\n');

describe('readActiveLessonIds', () => {
  it("reads a fixture ledger's active rule ids from a real file on disk", async () => {
    const root = await mkdtemp(join(tmpdir(), 'validate-queue-test-'));
    try {
      await mkdir(join(root, 'social'), { recursive: true });
      await writeFile(join(root, 'social', 'lessons.md'), oneActiveRuleLedger);
      expect(await readActiveLessonIds(root)).toEqual(['L002']);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it('returns [] when social/lessons.md does not exist yet, rather than throwing', async () => {
    const root = await mkdtemp(join(tmpdir(), 'validate-queue-test-'));
    try {
      expect(await readActiveLessonIds(root)).toEqual([]);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });
});

describe('validateDir wiring of activeLessonIds (spec AC#3)', () => {
  it('fails empty rulesChecked when activeLessonIds is non-empty, passes the identical item when it is empty', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'validate-queue-test-'));
    try {
      await writeFile(join(dir, 'a.json'), JSON.stringify(validItem()));

      const withLessons = await validateDir(dir, ['L001']);
      expect(withLessons.failures).toHaveLength(1);
      expect(withLessons.failures[0].findings.some((f: string) => f.includes('critique.rulesChecked: must be non-empty'))).toBe(true);

      const withoutLessons = await validateDir(dir, []);
      expect(withoutLessons.failures).toEqual([]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('defaults activeLessonIds to [] when the caller omits it, preserving pre-T5 behavior', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'validate-queue-test-'));
    try {
      await writeFile(join(dir, 'a.json'), JSON.stringify(validItem()));
      expect((await validateDir(dir)).failures).toEqual([]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('validatePhotoLibrary', () => {
  it('passes the committed library and reports id + reason for a bad entry', async () => {
    const { readFileSync } = await import('node:fs');
    const photos = JSON.parse(readFileSync('social/photo-library.json', 'utf8')).photos;
    expect(validatePhotoLibrary(photos)).toEqual([]);
    const bad = validatePhotoLibrary([{ ...photos[0], source: 'not-a-url' }]);
    expect(bad).toEqual([`${photos[0].id}: source must be an http(s) URL`]);
    expect(validatePhotoLibrary({} as never)).not.toEqual([]);
  });
});

// Issue #7251 — the importers dedupe on `sha256`, so the same Wikimedia file
// re-imported recompressed (wikimedia-3214601 vs the posted debut-live-2007-4)
// entered the library as a second, "never-used" photo and the pre-compute
// re-offered it every run until check-drafts rejected it. This is the invariant
// that keeps the next one from getting in: the library auto-merges from the
// photo-sourcing bot, so CI is its only reviewer.
describe('unlinkedDuplicateFindings', () => {
  const photo = (id: string, source: string, extra: Record<string, unknown> = {}) => ({
    id, mediaPath: `/social/library/photos/${id}.jpg`, credit: 'Someone (CC BY 2.0)', source, alt: `alt ${id}`, ...extra,
  });
  const SRC = 'https://commons.wikimedia.org/wiki/File:One.jpg';

  it('names two shippable entries that cite one source file without a link, and tells the bot what to add', () => {
    const [finding, ...rest] = unlinkedDuplicateFindings([photo('original', SRC), photo('recompressed-copy', SRC)]);
    expect(rest).toEqual([]);
    expect(finding).toContain('recompressed-copy');
    expect(finding).toContain('"duplicateOf": "original"');
  });

  it('accepts the pair once either link collapses them to one photograph', () => {
    expect(unlinkedDuplicateFindings([photo('original', SRC), photo('copy', SRC, { duplicateOf: 'original' })])).toEqual([]);
    expect(unlinkedDuplicateFindings([photo('original', SRC), photo('original-ig45', SRC, { variantOf: 'original' })])).toEqual([]);
  });

  it('refuses a duplicateOf chain, which canonicalPhotoId resolves only one level', () => {
    const findings = unlinkedDuplicateFindings([
      photo('original', SRC), photo('copy', SRC, { duplicateOf: 'original' }), photo('copy-of-copy', SRC, { duplicateOf: 'copy' }),
    ]);
    expect(findings.some((f) => f.includes('copy-of-copy') && f.includes('itself a duplicate'))).toBe(true);
  });

  it('exempts the official-video stills: many genuinely different frames share one watch?v= URL (#7111)', () => {
    const frame = (n: number) => photo(`official-video-abc-maxres${n}`, 'https://www.youtube.com/watch?v=abc', { credit: 'Taylor Swift (official video)' });
    expect(unlinkedDuplicateFindings([frame(1), frame(2), frame(3)])).toEqual([]);
  });
});

// Issue #6110 — a posted item that was ALSO retired into social/failed/ (the
// stale sweeper measuring a stuck fold-back as a stuck post) made the weekly
// scorecard count a shipped post as a delivery failure. The three records that
// bug produced are deleted in this change; this is the invariant that keeps a
// fourth from going unnoticed.
describe('validateLedgersDisjoint', () => {
  it('names an item sitting in two of queue/posted/failed at once, and passes when each name has one home', () => {
    expect(
      validateLedgersDisjoint({
        queue: ['c.json'],
        posted: ['a.json', 'b.json'],
        failed: ['a.json'],
      }),
    ).toEqual([expect.stringContaining('a.json is in both social/posted/ and social/failed/')]);

    expect(validateLedgersDisjoint({ queue: ['c.json'], posted: ['a.json'], failed: ['b.json'] })).toEqual([]);
    expect(validateLedgersDisjoint({ queue: ['a.json'], posted: ['a.json'], failed: [] })).toHaveLength(1);
  });

  it('holds for the committed social/ ledgers — no shipped post is also recorded as failed', async () => {
    const { readdirSync } = await import('node:fs');
    const names = (dir: string) => readdirSync(join('social', dir)).filter((f) => f.endsWith('.json'));
    expect(validateLedgersDisjoint({ queue: names('queue'), posted: names('posted'), failed: names('failed') })).toEqual([]);
  });
});

describe('validateDir — v4 tree-auto stamps', () => {
  it('a well-formed v4 stamp on a critiqued draft validates with no failure and no unstamped warning; a v4 stamp with a different kind fails', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'validate-queue-test-'));
    try {
      const base = validItem();
      const approval = { v: 4, kind: 'tree-auto', by: 'tree:auto', at: '2026-10-09T00:00:00.000Z', pr: 1, message: 'run 1', contentHash: contentHash(base), mediaDigest: 'sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', sig: 'hmac-sha256:' + '0'.repeat(64) };
      await writeFile(join(dir, 'a.json'), JSON.stringify({ ...base, approval }));
      const ok = await validateDir(dir, []);
      expect(ok.failures).toEqual([]);
      expect(ok.warnings).toEqual([]);

      await writeFile(join(dir, 'a.json'), JSON.stringify({ ...base, approval: { ...approval, kind: 'other' } }));
      const bad = await validateDir(dir, []);
      expect(bad.failures).toHaveLength(1);
      expect(bad.failures[0].findings.join(' ')).toContain('malformed approval record');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
