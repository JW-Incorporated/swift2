// The draft gate for `mediaKind: "video"` (#7318, slice 1). With the committed,
// empty social/library/videos.json and the committed strategy params, every
// video draft is refused — that is the "switch off" this slice ships with.
import { mkdir, mkdtemp, rm, rmdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { checkDraft, checkMedia, isWarningFinding } from './check-drafts.mjs';
import { mergeParams } from './lib/strategy-params.mjs';
import { validateDir } from './validate-queue.mjs';

const PUBLIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'apps', 'web', 'public');
const VIDEO_DIR = path.join(PUBLIC_DIR, 'social', 'library', 'video');
const ID = 'zz-test-fixture-video';

const entry = {
  id: ID,
  path: `/social/library/video/${ID}.mp4`,
  posterPath: `/social/library/video/${ID}.jpg`,
  width: 1080,
  height: 1920,
  durationSec: 9.5,
  bytes: 3_200_000,
  sha256: 'a'.repeat(64),
  posterWidth: 1080,
  posterHeight: 1350,
  itemId: 'moment:red-announcement',
  description: 'The Red announcement card opening and scrolling on longlivets.com.',
  renderedAt: '2026-12-05T10:00:00Z',
  rendererVersion: '1.0.0',
};
const draft = {
  platform: 'instagram',
  lane: 'calendar',
  body: 'the red announcement card, opened and read top to bottom.',
  scheduledAt: '2026-12-06T23:00:00Z',
  campaign: 'heartbeat:on-this-day:red-announcement',
  mediaKind: 'video',
  videoId: ID,
  media: [entry.path],
  posterImage: entry.posterPath,
  altText: [entry.description],
};
const videoOn = mergeParams({ media: { allowedKinds: ['photo', 'site-screen', 'card', 'video'] } });
const hard = (findings: string[]) => findings.filter((f) => !isWarningFinding(f));
const rec = (file: string, data: Record<string, unknown>) => ({ file, full: file, data });

describe('a video draft today: refused twice over', () => {
  it('is refused because the library has no such video', async () => {
    const findings = await checkMedia('v-ig.json', draft, []);
    expect(findings).toContain(
      `videoId: "${ID}" is not in social/library/videos.json — a draft may only reference a video the renderer has already landed in the library (#7318), so this one cannot ship.`,
    );
  });

  it('is refused because social/strategy-params.json does not allow the kind yet', async () => {
    const findings = await checkMedia('v-ig.json', draft, []);
    expect(findings).toContainEqual(expect.stringMatching(/^media: mediaKind "video" is not currently allowed — social\/strategy-params\.json media\.allowedKinds is \["photo","site-screen","card","reel","carousel","story"\]\.$/));
  });

  it('stays refused by the library when the params allow the kind, and by the params when the library holds the video', async () => {
    expect(hard(await checkMedia('v-ig.json', draft, [], [], videoOn)).some((f) => f.includes('is not in social/library/videos.json'))).toBe(true);
    expect(hard(await checkMedia('v-ig.json', draft, [], [], undefined, [entry])).some((f) => f.includes('is not currently allowed'))).toBe(true);
  });

  it('is refused by the CI backstop too (validate-queue reads the same index)', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'video-queue-'));
    try {
      await writeFile(path.join(dir, 'v-ig.json'), JSON.stringify(draft));
      const { failures } = await validateDir(dir);
      expect(failures[0].findings.some((f: string) => f.includes(`videoId: "${ID}" is not in social/library/videos.json`))).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('cannot get through checkDraft on either platform', async () => {
    for (const platform of ['instagram', 'x']) {
      const target = rec(`v-${platform}.json`, { ...draft, platform });
      const findings = hard(await checkDraft(target, { allQueue: [target], allPosted: [], openerContext: [], recentIg: [] }));
      expect(findings.some((f) => f.includes('is not in social/library/videos.json')), platform).toBe(true);
      expect(findings.some((f) => f.includes('mediaKind "video" is not currently allowed')), platform).toBe(true);
    }
  });
});

describe('the video gate against a library that holds the video', () => {
  beforeAll(async () => {
    await mkdir(VIDEO_DIR, { recursive: true });
    await writeFile(path.join(VIDEO_DIR, `${ID}.mp4`), 'not a real video');
    await writeFile(path.join(VIDEO_DIR, `${ID}.jpg`), 'not a real image');
  });
  afterAll(async () => {
    await rm(path.join(VIDEO_DIR, `${ID}.mp4`), { force: true });
    await rm(path.join(VIDEO_DIR, `${ID}.jpg`), { force: true });
    await rmdir(VIDEO_DIR).catch(() => {});
  });

  it('passes a bound video on both platforms, reading the poster size from the index', async () => {
    expect(hard(await checkMedia('v-ig.json', draft, [], [], videoOn, [entry]))).toEqual([]);
    expect(hard(await checkMedia('v-x.json', { ...draft, platform: 'x' }, [], [], videoOn, [entry]))).toEqual([]);
  });

  it('refuses an unknown videoId', async () => {
    const other = { ...draft, videoId: 'nope', media: ['/social/library/video/nope.mp4'], posterImage: '/social/library/video/nope.jpg' };
    const findings = await checkMedia('v-ig.json', other, [], [], videoOn, [entry]);
    expect(findings.some((f) => f.includes('videoId: "nope" is not in social/library/videos.json'))).toBe(true);
    expect(findings).toContain('media: "/social/library/video/nope.jpg" does not exist under apps/web/public/ — commit it in this PR.');
  });

  it('refuses a missing poster: the field, then the file', async () => {
    const noField = await checkMedia('v-ig.json', { ...draft, posterImage: undefined }, [], [], videoOn, [entry]);
    expect(noField.some((f) => f.startsWith('posterImage: required when mediaKind is "video"'))).toBe(true);

    const gone = { ...entry, id: 'zz-test-fixture-gone', path: '/social/library/video/zz-test-fixture-gone.mp4', posterPath: '/social/library/video/zz-test-fixture-gone.jpg' };
    const noFile = await checkMedia('v-ig.json', { ...draft, videoId: gone.id, media: [gone.path], posterImage: gone.posterPath }, [], [], videoOn, [gone]);
    expect(noFile).toContain(`media: "${gone.posterPath}" does not exist under apps/web/public/ — commit it in this PR.`);
    expect(noFile).toContain(`media: "${gone.path}" does not exist under apps/web/public/ — a library video is landed by the renderer's own PR, never by a draft.`);
  });

  it('refuses a video whose recorded bounds are outside the limits', async () => {
    const long = await checkMedia('v-ig.json', draft, [], [], videoOn, [{ ...entry, durationSec: 45 }]);
    expect(long.some((f) => f.includes('outside the video bounds') && f.includes('durationSec is 45'))).toBe(true);
    const tallPoster = await checkMedia('v-ig.json', draft, [], [], videoOn, [{ ...entry, posterHeight: 1920 }]);
    expect(tallPoster.some((f) => f.includes("outside Instagram's accepted 0.8–1.91 range"))).toBe(true);
    expect(tallPoster.some((f) => f.includes('outside the video bounds'))).toBe(true);
  });

  it('refuses a reused video id, and allows the pair to share it', async () => {
    const target = rec('v-ig.json', draft);
    const sibling = rec('v-x.json', { ...draft, platform: 'x' });
    const ctx = { openerContext: [], recentIg: [], params: videoOn, videoLibrary: [entry] };
    const posted = [rec('old-ig.json', { ...draft, campaign: 'heartbeat:other', postedAt: '2026-11-01T23:00:00Z' })];
    expect((await checkDraft(target, { ...ctx, allQueue: [target, sibling], allPosted: posted })).some((f) => f.includes(`videoId: "${ID}" was already shipped in social/posted/old-ig.json`))).toBe(true);
    const queued = rec('other-ig.json', { ...draft, campaign: 'heartbeat:other' });
    expect((await checkDraft(target, { ...ctx, allQueue: [target, sibling, queued], allPosted: [] })).some((f) => f.includes('already queued in social/queue/other-ig.json'))).toBe(true);
    expect((await checkDraft(target, { ...ctx, allQueue: [target, sibling], allPosted: [] })).some((f) => f.startsWith('videoId:'))).toBe(false);
  });

  it('runs the same-picture check on the poster, never on the .mp4', async () => {
    const asked: string[] = [];
    const fingerprintOf = async (p: string) => {
      asked.push(p);
      return null;
    };
    const imageContext = { ledger: [], library: [], engineMissing: false, fingerprintOf };
    const target = rec('v-ig.json', draft);
    const sibling = rec('v-x.json', { ...draft, platform: 'x' });
    const queued = rec('other-ig.json', { ...draft, campaign: 'heartbeat:other', videoId: 'other' });
    const findings = await checkDraft(target, { allQueue: [target, sibling, queued], allPosted: [], openerContext: [], recentIg: [], params: videoOn, videoLibrary: [entry], imageContext });
    expect(asked).toEqual([entry.posterPath]);
    expect(findings).toContain(`media: "${entry.posterPath}" could not be fetched or decoded, so the same-picture check (#5990) could not run — refusing (fail closed). Re-run if the media host was down; otherwise replace the image.`);
  });
});

describe('an .mp4 anywhere else still fails as before', () => {
  it('on a non-video item, and as a second entry on a video item', async () => {
    const onPhoto = await checkMedia('a.json', { platform: 'instagram', mediaKind: 'photo', media: [entry.path] }, []);
    expect(onPhoto).toContain(`media: "${entry.path}" has an unsupported extension — only png/jpg/jpeg are produced/uploaded by this pipeline today.`);
    expect(onPhoto.some((f) => f.includes('only a mediaKind "video" item may reference /social/library/video/'))).toBe(true);

    const second = await checkMedia('a.json', { ...draft, media: [entry.path, '/social/library/video/extra.mp4'], altText: [entry.description, 'x'] }, [], [], videoOn, [entry]);
    expect(second).toContain('media: "/social/library/video/extra.mp4" has an unsupported extension — only png/jpg/jpeg are produced/uploaded by this pipeline today.');
    expect(second.some((f) => f.startsWith('media: mediaKind "video" takes exactly one entry'))).toBe(true);
  });

  it('a video item whose media[0] is an image is refused, not waved through', async () => {
    const findings = await checkMedia('a.json', { ...draft, media: ['/social/library/mood-chat-screen.png'] }, [], [], videoOn, [entry]);
    expect(findings.some((f) => f.includes('must be a library video under /social/library/video/ ending .mp4'))).toBe(true);
  });
});
