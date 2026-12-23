// social-video-render.yml and the video library's storage config (#7318,
// slice 2): source-text checks, in the style of the other workflow tests.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (rel: string) => readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');

describe('storage: the video library is Git LFS, like the photo library', () => {
  it('.gitattributes, .lfsconfig and .vercelignore cover library/video', () => {
    expect(read('.gitattributes')).toContain('\napps/web/public/social/library/video/** filter=lfs diff=lfs merge=lfs -text\n');
    expect(read('.lfsconfig')).toMatch(/fetchexclude = .*apps\/web\/public\/social\/library\/video\/\*\*/);
    expect(read('.lfsconfig')).toMatch(/fetchexclude = .*apps\/web\/public\/social\/library\/photos\/\*\*/);
    expect(read('apps/web/.vercelignore').split('\n')).toContain('public/social/library/video/');
  });

  it('next.config.mjs redirects /social/library/video/* to the LFS media endpoint, never serving a pointer', async () => {
    const config = await import('../../apps/web/next.config.mjs');
    const rule = (await config.default.redirects()).find((r: { source: string }) => r.source === '/social/library/video/:path*');
    expect(rule?.destination).toBe(`${config.PHOTO_MEDIA_BASE_URL}/social/library/video/:path*`);
    expect(rule?.permanent).toBe(false);
  });
});

describe('social-video-render.yml', () => {
  const text = read('.github/workflows/social-video-render.yml');
  const code = text.split('\n').filter((line) => !/^\s*#/.test(line)).join('\n');

  it('is main-only, manual plus weekly, one run at a time, never pull_request_target', () => {
    expect(code).toContain("if: github.ref == 'refs/heads/main'");
    expect(code).toMatch(/workflow_dispatch:/);
    expect(code).toMatch(/schedule:\n\s+- cron: '14 9 \* \* 0'/);
    expect(code).toMatch(/concurrency:\n\s+group: social-video-render\n\s+cancel-in-progress: false/);
    expect(code).not.toMatch(/pull_request/);
  });

  it('grants the job token read-only contents and nothing else', () => {
    expect(code).toMatch(/\npermissions:\n {2}contents: read\n\n/);
    expect(code.match(/permissions:/g)).toHaveLength(1);
  });

  it('never checks out LFS; adds files through the LFS clean filter with the git CLI', () => {
    expect(code).not.toMatch(/lfs:\s*true/);
    expect(code).toMatch(/git lfs install --local/);
    expect(code).toMatch(/git config lfs\.locksverify false/);
    expect(code).not.toMatch(/sign-commits/);
    expect(code).toContain('git lfs ls-files origin/video-render-head --name-only');
    expect(text).not.toContain('social/library/photos');
  });

  it('passes inputs through env only and never interpolates an expression into a run line', () => {
    const interpolated = code.split('\n').filter((line) => /\$\{\{\s*inputs\./.test(line));
    expect(interpolated.length).toBe(2);
    for (const line of interpolated) expect(line).toMatch(/^\s+[A-Z_]+:\s/);
    const runBlocks = [...code.matchAll(/\n(\s+)run: \|\n((?:\1 {2}.*\n|\n)+)/g)].map((m) => m[2]);
    expect(runBlocks.length).toBeGreaterThanOrEqual(4);
    for (const block of runBlocks) expect(block).not.toContain('${{');
    for (const line of code.split('\n').filter((l) => /^\s+run: [^|]/.test(l))) expect(line).not.toContain('${{');
    expect(code).toContain('node scripts/social/render-site-video.mjs "${args[@]}"');
    expect(code).toContain('args=(--items "$ITEM_IDS" --newest 3)');
  });

  it('uses the existing PAT by name on the PR step only, and never arms auto-merge', () => {
    const secrets = code.split('\n').filter((line) => line.includes('secrets.'));
    expect(secrets).toEqual(['          token: ${{ secrets.SOCIAL_POSTER_PAT }}']);
    expect(code).toMatch(/uses: peter-evans\/create-pull-request@[0-9a-f]{40} # v8\./); // a commit, never a tag (check-workflow-security.mjs)
    expect(code).not.toMatch(/gh pr merge|auto-merge|automerge/);
    expect(code).not.toMatch(/post-queue|delete-media|social-poster/);
  });

  it('validates the index before any PR and only opens one when validation passed', () => {
    expect(code.indexOf('npm run validate:social')).toBeGreaterThan(code.indexOf('render-site-video.mjs'));
    expect(code.indexOf('peter-evans/create-pull-request')).toBeGreaterThan(code.indexOf('npm run validate:social'));
    expect(code).toMatch(/id: open-pr\n\s+if: \$\{\{ !cancelled\(\) && steps\.validate\.outcome == 'success' \}\}/);
  });
});
