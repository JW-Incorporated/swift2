// A CI checkout holds only the POINTER of a Git LFS file (.lfsconfig fetchexclude), about 130 bytes
// of text. A job that reads such a file as if it were the picture gets a wrong answer, not an error:
// the Blank Spaces job read its posters that way and called every one "broken" for 26 hours (#7945,
// fixed by #7963). This sweep makes that a decision instead of an accident: a script that reads files
// and names an LFS-tracked folder must either know about pointers or say why it need not.
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { readLfsFile } from './lib/lfs-pointer.mjs';
import { posterFault } from './series-drafts.mjs';

const root = path.join(__dirname, '../..');
const POINTER = `version https://git-lfs.github.com/spec/v1\noid sha256:${'a'.repeat(64)}\nsize 3\n`;

/** The LFS-tracked folders, as the last two path parts code names them by: `library/photos`, `social/scheduled`. */
const lfsFolders = readFileSync(path.join(root, '.gitattributes'), 'utf8')
  .split('\n')
  .filter((line) => /\bfilter=lfs\b/.test(line))
  .map((line) => path.posix.dirname(line.split(/\s+/)[0].replace(/\/\*\*$/, '/x')).split('/').slice(-2).join('/'));
const READS_FILES = /\b(readFileSync|readFile|createReadStream|copyFileSync|statSync|openAsBlob)\s*\(|\bsharp\s*\(/;
const KNOWS_POINTERS = /['"][./\w-]*\/(lfs-pointer|image-ledger)\.mjs['"]/;

/** Readers that need no pointer check, each with the reason. A new reader is not added here lightly. */
const NO_POINTER_CHECK: Record<string, string> = {
  'scripts/social/import-site-photos.mjs': 'a tool run by hand on a full clone; sharp throws on a pointer, it cannot pass for a photo',
  'scripts/social/lib/photo-variants.mjs': 'gets the bytes from its caller (make-ig-variants.mjs, which checks for pointers)',
  'scripts/social/lib/piece-memory.mjs': 'reads the .json items of social/scheduled only; the LFS files there are the .jpg posters',
  'scripts/social/lib/video-library.mjs': 'reads index.json only, which is a plain git file',
  'scripts/social/render-site-video.mjs': 'reads the files it has just rendered, before git ever turns them into pointers',
  'scripts/social/source-openverse-photos.mjs': 'reads a .json list of candidates only',
  'scripts/social/store-reel.mjs': 'reads the video and poster it has just been handed by the renderer, and writes them',
};

const scripts = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : scripts(path.join(dir, entry.name));
    return /\.mjs$/.test(entry.name) && !/\.test\./.test(entry.name) ? [path.join(dir, entry.name)] : [];
  });

describe('scripts that read from an LFS-tracked folder', () => {
  const readers = scripts(path.join(root, 'scripts'))
    .map((file) => ({ rel: path.relative(root, file).split(path.sep).join('/'), text: readFileSync(file, 'utf8') }))
    .filter(({ text }) => READS_FILES.test(text) && (lfsFolders.some((folder) => text.includes(folder)) || /\bSCHEDULED_DIR\b/.test(text)));

  it('reads the tracked folders from .gitattributes', () => {
    expect(lfsFolders).toEqual(expect.arrayContaining(['library/photos', 'library/reels', 'social/scheduled']));
  });

  it('each knows about pointers, or is listed here with the reason it need not', () => {
    const blind = readers.filter(({ text }) => !KNOWS_POINTERS.test(text)).map(({ rel }) => rel);
    expect(blind.filter((rel) => !(rel in NO_POINTER_CHECK))).toEqual([]);
    // The list holds no file that has since learned about pointers, moved or gone.
    expect(Object.keys(NO_POINTER_CHECK).filter((rel) => !blind.includes(rel))).toEqual([]);
  });
});

describe('a job that reads LFS files from its checkout pulls them first', () => {
  // The scripts that read real LFS bytes from the working tree (every other reader fetches by URL).
  const NEEDS_PULL = ['scripts/social/series-drafts.mjs due', 'scripts/social/series-drafts.mjs same'];
  const dir = path.join(root, '.github/workflows');
  for (const needle of NEEDS_PULL) {
    it(`${needle}: an earlier line of the same job runs git lfs pull`, () => {
      let found = 0;
      for (const file of readdirSync(dir).filter((f) => /\.ya?ml$/.test(f))) {
        const jobs = (parse(readFileSync(path.join(dir, file), 'utf8')).jobs ?? {}) as Record<string, { steps?: { run?: string }[] }>;
        for (const [name, job] of Object.entries(jobs)) {
          const script = (job.steps ?? []).map((step) => step.run ?? '').join('\n');
          const at = script.indexOf(needle);
          if (at === -1) continue;
          found += 1;
          const pull = script.indexOf('git lfs pull --include "social/scheduled/');
          expect(pull, `${file} job ${name}`).toBeGreaterThan(-1);
          expect(pull, `${file} job ${name}`).toBeLessThan(at);
        }
      }
      expect(found).toBeGreaterThan(0);
    });
  }
});

describe('a pointer is never mistaken for the file', () => {
  it('readLfsFile throws on a pointer, naming the cause, and returns real bytes', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'lfs-readers-'));
    try {
      writeFileSync(path.join(dir, 'p.jpg'), POINTER);
      writeFileSync(path.join(dir, 'r.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xe0]));
      expect(() => readLfsFile(path.join(dir, 'p.jpg'))).toThrow(/is a Git LFS pointer, not the file: this job has not pulled its LFS files/);
      expect(readLfsFile(path.join(dir, 'r.jpg'))).toHaveLength(4);
      // The series job says "not pulled", not "broken poster".
      expect(posterFault(path.join(dir, 'p.jpg'))).toMatch(/Git LFS pointer: this job has not pulled the posters/);
      expect(posterFault(path.join(dir, 'r.jpg'))).toBeNull();
      writeFileSync(path.join(dir, 'text.jpg'), 'not a picture');
      expect(posterFault(path.join(dir, 'text.jpg'))).toBe('text.jpg is not a JPEG');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
