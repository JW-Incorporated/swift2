// The judge reads a draft's pictures from its PR worktree, where a story's or
// carousel's still is a Git LFS pointer and the picture itself is not on main
// yet. It must fetch the real picture at the PR head (sha256-checked against
// the pointer) or refuse naming the pointer as the cause (PRs #7788, #7811).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { judgeItem } from './judge-drafts.mjs';
import { resolveImageBytes } from './lib/image-ledger.mjs';
import { judgeStory, storyEvidence } from './lib/story-judge.mjs';
import { story, type Story } from './lib/story-test-item.ts';

const HEAD = 'a'.repeat(40);
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
const pointerFor = (b: Buffer) => Buffer.from(`version https://git-lfs.github.com/spec/v1\noid sha256:${sha(b)}\nsize ${b.length}\n`);
const body = (b: Buffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);

/** GitHub's media endpoint: the picture exists only at the PR head commit. */
function mediaEndpoint(real: Buffer) {
  const urls: string[] = [];
  const impl = (async (url: string) => {
    urls.push(url);
    if (url.startsWith(`https://media.githubusercontent.com/media/JW-Incorporated/swift2/${HEAD}/`)) return { ok: true, status: 200, arrayBuffer: async () => body(real) };
    return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) };
  }) as unknown as typeof fetch;
  return { impl, urls };
}

const scores = { onVoice: 5, specific: 5, formula: 5, notEmbarrassed: 5, onVoice_reason: '', specific_reason: '', formula_reason: '', notEmbarrassed_reason: '', framesReadable: true, claimsSupported: true, onScreenTextMatches: true, noSiteError: true, checks_reason: '' };

describe('the judge reads LFS pictures of a draft from its PR head', () => {
  let root: string;
  let real: Buffer;
  let item: Story;
  beforeEach(async () => {
    vi.stubEnv('LFS_MEDIA_REF', '');
    vi.stubEnv('GITHUB_SHA', '');
    vi.stubEnv('GITHUB_REPOSITORY', 'JW-Incorporated/swift2');
    const { default: sharp } = await import('sharp');
    real = await sharp({ create: { width: 1080, height: 1920, channels: 3, background: '#335' } }).jpeg().toBuffer();
    item = await story('day', {}, { render: async () => [real] });
    root = await mkdtemp(path.join(tmpdir(), 'judge-lfs-'));
    await mkdir(path.join(root, 'apps/web/public/social/library/stories'), { recursive: true });
    await writeFile(path.join(root, 'apps/web/public', item.media[0]), pointerFor(real));
  });
  afterEach(async () => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    await rm(root, { recursive: true, force: true });
  });

  it('fetches the picture at LFS_MEDIA_REF first and checks it against the pointer', async () => {
    vi.stubEnv('LFS_MEDIA_REF', HEAD);
    const { impl, urls } = mediaEndpoint(real);
    const bytes = await resolveImageBytes(item.media[0], { root, fetchImpl: impl, retryDelayMs: 1 });
    expect(bytes.equals(real)).toBe(true);
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain(`/${HEAD}/apps/web/public/social/library/stories/`);
  });

  it('refuses with the cause named when the picture is only a pointer and no ref serves it', async () => {
    const { impl } = mediaEndpoint(real);
    const err = await resolveImageBytes(item.media[0], { root, fetchImpl: impl, retryDelayMs: 1 }).catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toContain(`could not read the bytes of ${item.media[0]}`);
    expect(err.message).toContain('Git LFS pointer');
    expect(err.message).toContain('not a picture');
    expect(err.message).toContain('main: HTTP 404');
  });

  it('refuses bytes whose size or sha256 differ from the pointer (the type and size checks stay)', async () => {
    vi.stubEnv('LFS_MEDIA_REF', HEAD);
    const other = Buffer.concat([real, Buffer.from('x')]);
    const { impl } = mediaEndpoint(other);
    await expect(resolveImageBytes(item.media[0], { root, fetchImpl: impl, retryDelayMs: 1 })).rejects.toThrow(/served \d+ bytes, the pointer says \d+/);
    const same = Buffer.from(real);
    same[same.length - 3] ^= 0xff;
    await expect(resolveImageBytes(item.media[0], { root, fetchImpl: mediaEndpoint(same).impl, retryDelayMs: 1 })).rejects.toThrow('sha256 differs');
  });

  const judge = (claude: ReturnType<typeof vi.fn>) =>
    judgeItem(item, {
      root,
      claude,
      storyJudge: (i: Story, o: object) => judgeStory(i, { ...o, evidence: (x: Story) => storyEvidence(x, { root, sources: async (ids: string[]) => ids.map((id) => `STORY ${id}:\nthe stored story`).join('\n\n') } as never) } as never),
    } as never);

  it('a story whose still is an LFS pointer is judged with LFS_MEDIA_REF set to the PR head, as the workflow sets it', async () => {
    vi.stubEnv('LFS_MEDIA_REF', HEAD);
    vi.stubGlobal('fetch', mediaEndpoint(real).impl);
    const claude = vi.fn(async (req: { images: { buffer: Buffer }[] }) => ({ status: 'ok', data: scores, seen: req.images.length }));
    const judged = await judge(claude);
    expect(judged.outcome.status).toBe('ok');
    expect(claude).toHaveBeenCalledTimes(1);
    expect(claude.mock.calls[0][0].images[0].buffer.equals(real)).toBe(true);
  });

  it('without the PR head the story is NOT judged and the reason names the LFS pointer', async () => {
    vi.stubGlobal('fetch', mediaEndpoint(real).impl);
    const claude = vi.fn();
    const judged = await judge(claude);
    expect(judged.outcome.status).toBe('invalid');
    expect(judged.outcome.reason).toMatch(/the story could not be shown to the judge: could not read the bytes of .+: it is a Git LFS pointer .*not a picture/);
    expect(claude).not.toHaveBeenCalled();
  });
});

describe('every step that reads a draft\'s pictures before merge has LFS_MEDIA_REF = the PR head', () => {
  type Step = { run?: string; env?: Record<string, string> };
  type Job = { env?: Record<string, string>; steps?: Step[] };
  const stepsRunning = (name: string, script: string) => {
    const wf = parse(readFileSync(path.resolve(import.meta.dirname, '../../.github/workflows', name), 'utf8')) as { jobs: Record<string, Job> };
    return Object.values(wf.jobs).flatMap((job) => (job.steps ?? []).filter((s) => s.run?.includes(`node scripts/social/${script}`)).map((s) => ({ ...job.env, ...s.env }).LFS_MEDIA_REF));
  };
  it.each([
    // Three judge passes and two rewrite rounds since docs/decisions.md 2026-12-23; each reads the draft's pictures.
    ['social-draft-judge.yml', 'judge-drafts.mjs --pass', 3, '${{ needs.resolve.outputs.head_sha }}'],
    ['social-draft-judge.yml', 'rewrite-drafts.mjs', 2, '${{ needs.resolve.outputs.head_sha }}'],
    ['social-tree-approve.yml', 'stamp-tree-auto.mjs', 1, '${{ steps.pin.outputs.head_sha }}'],
    ['auto-merge-content.yml', 'check-drafts.mjs', 1, '${{ github.event.pull_request.head.sha }}'],
  ])('%s: the steps running %s', (name, script, count, ref) => expect(stepsRunning(name, script)).toEqual(Array(count).fill(ref)));
});
