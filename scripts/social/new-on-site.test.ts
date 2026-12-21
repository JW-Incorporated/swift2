// @vitest-environment node
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildFeed, isMissingPath, latestFeedFile, newMoments, primaryMedia, run, staleFeedFiles, summaryLine } from './new-on-site.mjs';

const photo = { url: 'https://upload.wikimedia.org/a.jpg', credit: 'x' };
const withMedia = (title: string, extra: Record<string, unknown> = {}) => ({ year: 2026, month: 10, day: 9, category: 'music', title, moment: { photos: [photo] }, ...extra });
const noMedia = (title: string, extra: Record<string, unknown> = {}) => ({ year: 2026, month: 10, title, moment: { photos: [] }, ...extra });

describe('newMoments (pure diff)', () => {
  const baseline = [withMedia('Old one'), noMedia('Was bare')];
  const current = [withMedia('Old one'), withMedia('Fresh with photo'), noMedia('Fresh bare'), withMedia('Was bare'), withMedia('Defining thing', { significance: 'defining', thumbnailUrl: 'https://img.test/t.jpg' })];
  const out = newMoments([{ eraSlug: 'the-life-of-a-showgirl', current, baseline }]);

  it('keeps in-window moments with media, drops an uncategorised no-media row and unchanged ones', () => {
    expect(out.map((m: { title: string }) => m.title)).toEqual(['Defining thing', 'Fresh with photo', 'Was bare']);
  });

  it('sorts by significance then id, and maps the era id and deep link', () => {
    expect(out[0]).toMatchObject({ significance: 'defining', eraId: 'tloas', mediaKind: 'thumbnail', deepLink: 'https://longlivets.com/?item=vault-tloas-defining-thing' });
    expect(out.map((m: { significance: string }) => m.significance)).toEqual(['defining', 'routine', 'routine']);
  });

  it('links a stamped row by its slug, which a headline edit does not change, and names its story page', () => {
    const [stamped] = newMoments([{ eraSlug: 'the-life-of-a-showgirl', current: [withMedia('A headline that may change', { slug: 'the-story' })], baseline: [] }]);
    expect(stamped).toMatchObject({
      id: 'vault-tloas-a-headline-that-may-change',
      slug: 'the-story',
      deepLink: 'https://longlivets.com/?item=the-story',
      storyLink: 'https://www.longlivets.com/story/the-story',
    });
    // A row the stamper has not reached keeps its id link and claims no page.
    expect(out[0]).toMatchObject({ slug: null, storyLink: null });
  });

  it('counts a moment that only gained media inside the window', () => {
    expect(out.find((m: { title: string }) => m.title === 'Was bare')).toBeTruthy();
  });

  it('is deterministic', () => {
    expect(JSON.stringify(newMoments([{ eraSlug: 'the-life-of-a-showgirl', current: [...current].reverse(), baseline }]))).toBe(JSON.stringify(out));
  });
});

// Issue #7233: a manicure, a lip colour or a fan's evidence board is never an event, so being named
// as a subject on Monday is its only route to social - and the sheet dropping it meant Tree's desk
// could not see what it was choosing not to post.
describe('newMoments: media-less fan and fashion rows', () => {
  const current = [
    noMedia('A burgundy manicure', { category: 'fashion', slug: 'burgundy-manicure' }),
    noMedia('A fan evidence board', { category: 'sighting' }),
    noMedia('A quiet business filing', { category: 'business' }),
    noMedia('An untitled release note', { category: 'release' }),
    withMedia('A photographed look', { category: 'fashion' }),
  ];
  const out = newMoments([{ eraSlug: 'the-life-of-a-showgirl', current, baseline: [] }]);

  it('sheets a no-media fashion or sighting moment and still drops every other bare category', () => {
    expect(out.map((m: { title: string }) => m.title).sort()).toEqual([
      'A burgundy manicure',
      'A fan evidence board',
      'A photographed look',
    ]);
  });

  it('marks the bare row media: null so the daily photo pre-compute illustrates the beat', () => {
    expect(out.find((m: { title: string }) => m.title === 'A burgundy manicure')).toMatchObject({
      category: 'fashion',
      media: null,
      mediaKind: null,
      storyLink: 'https://www.longlivets.com/story/burgundy-manicure',
      deepLink: 'https://longlivets.com/?item=burgundy-manicure',
    });
  });

  it('does not re-list a bare row that was already on the site when the window opened', () => {
    const baseline = [noMedia('A burgundy manicure', { category: 'fashion' })];
    const again = newMoments([{ eraSlug: 'the-life-of-a-showgirl', current: [baseline[0]], baseline }]);
    expect(again).toEqual([]);
  });

  it('still lists a bare row that gained media inside the window', () => {
    const gained = newMoments([{
      eraSlug: 'the-life-of-a-showgirl',
      current: [withMedia('A burgundy manicure', { category: 'fashion' })],
      baseline: [noMedia('A burgundy manicure', { category: 'fashion' })],
    }]);
    expect(gained.map((m: { mediaKind: string }) => m.mediaKind)).toEqual(['photo']);
  });
});

describe('ids and media', () => {
  it('picks thumbnail, photo, video, instagram in order and rejects a media-less item', () => {
    expect(primaryMedia(withMedia('a'))?.kind).toBe('photo');
    expect(primaryMedia({ title: 'v', video: { youtubeId: 'abcdefghijk', title: 't' } })?.kind).toBe('video');
    expect(primaryMedia({ title: 'i', socialPost: { platform: 'instagram', shortcode: 'Cabc_1', label: 'l' } })?.ref).toBe('https://www.instagram.com/p/Cabc_1/');
    expect(primaryMedia(noMedia('n'))).toBeNull();
  });
});

describe('feed file housekeeping', () => {
  it('builds a 7-day window and a media list that validate-content accepts', () => {
    const feed = buildFeed('2026-10-15', newMoments([{ eraSlug: 'lover', current: [withMedia('A')], baseline: [] }]));
    expect(feed).toMatchObject({ since: '2026-10-08T00:00:00.000Z', count: 1, media: [photo.url] });
  });
  it('keeps the top-level media list to real refs, so a bare row adds no null to it', () => {
    const current = [withMedia('A'), noMedia('Bare look', { category: 'fashion' })];
    const feed = buildFeed('2026-10-15', newMoments([{ eraSlug: 'lover', current, baseline: [] }]));
    expect(feed).toMatchObject({ count: 2, media: [photo.url] });
  });
  it('finds the latest feed and the stale ones', () => {
    const names = ['.gitkeep', 'merch-x.json', 'new-on-site-2026-09-20.json', 'new-on-site-2026-10-14.json', 'new-on-site-2026-10-01.json'];
    expect(latestFeedFile(names)).toBe('new-on-site-2026-10-14.json');
    expect(staleFeedFiles(names, '2026-10-15')).toEqual(['new-on-site-2026-09-20.json']);
  });
});

describe('summaryLine', () => {
  const result = { count: 2, written: true, file: 'new-on-site-2026-10-15.json', pruned: ['a.json'], dryRun: false };
  it('says wrote / pruned for a real run', () => {
    expect(summaryLine('2026-10-15', result)).toContain('wrote new-on-site-2026-10-15.json; pruned 1');
  });
  it('says would write / would prune for a dry run', () => {
    const line = summaryLine('2026-10-15', { ...result, dryRun: true });
    expect(line).toContain('would write new-on-site-2026-10-15.json; would prune 1');
    expect(line).not.toContain('wrote');
  });
});

describe('isMissingPath', () => {
  it('matches git show errors for an absent path only', () => {
    expect(isMissingPath({ stderr: "fatal: path 'x.mjs' does not exist in 'abc123'" })).toBe(true);
    expect(isMissingPath({ message: "fatal: path 'x.mjs' exists on disk, but not in 'abc123'" })).toBe(true);
    expect(isMissingPath(new Error('fatal: bad object abc123'))).toBe(false);
    expect(isMissingPath(new SyntaxError('Unexpected token'))).toBe(false);
  });
});

describe('run against a real git history', () => {
  const git = (cwd: string, args: string[], date?: string) =>
    execFileSync('git', args, { cwd, env: { ...process.env, ...(date ? { GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date } : {}) }, stdio: 'pipe' });
  const era = (titles: string[]) =>
    `export default { eraSlug: 'lover', items: [${titles.map((t) => `{ year: 2026, month: 10, title: ${JSON.stringify(t)}, thumbnailUrl: ${t.startsWith('Bare') ? 'null' : "'https://img.test/t.jpg'"} }`).join(', ')}] };\n`;

  it('lists only items added after the window opened, writes once, then no-ops', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'nos-'));
    git(root, ['init', '-q']);
    git(root, ['config', 'user.email', 't@example.test']);
    git(root, ['config', 'user.name', 't']);
    mkdirSync(path.join(root, 'supabase/seed/content'), { recursive: true });
    const file = path.join(root, 'supabase/seed/content/lover.mjs');
    writeFileSync(file, era(['Out of window']));
    git(root, ['add', '.']);
    git(root, ['commit', '-q', '-m', 'old'], '2026-09-20T12:00:00Z');
    writeFileSync(file, era(['Out of window', 'In window', 'Bare in window']));
    git(root, ['commit', '-q', '-am', 'new'], '2026-10-12T12:00:00Z');

    const outDir = path.join(root, 'social/inbox');
    const first = await run({ root, date: '2026-10-15', outDir });
    expect(first).toMatchObject({ written: true, count: 1 });
    const feed = JSON.parse(readFileSync(path.join(outDir, 'new-on-site-2026-10-15.json'), 'utf8'));
    expect(feed.moments.map((m: { id: string }) => m.id)).toEqual(['vault-lover-in-window']);

    const second = await run({ root, date: '2026-10-16', outDir });
    expect(second.written).toBe(false);
    expect(readdirSync(outDir)).toEqual(['new-on-site-2026-10-15.json']);

    const empty = await run({ root, date: '2026-10-25', outDir });
    expect(empty).toMatchObject({ written: true, count: 0 });
  });

  const setup = (baselineSource: string) => {
    const root = mkdtempSync(path.join(tmpdir(), 'nos-'));
    git(root, ['init', '-q']);
    git(root, ['config', 'user.email', 't@example.test']);
    git(root, ['config', 'user.name', 't']);
    mkdirSync(path.join(root, 'supabase/seed/content'), { recursive: true });
    writeFileSync(path.join(root, 'supabase/seed/content/lover.mjs'), baselineSource);
    git(root, ['add', '.']);
    git(root, ['commit', '-q', '-m', 'old'], '2026-09-20T12:00:00Z');
    return root;
  };

  it('treats an era file absent at the baseline commit as an empty baseline', async () => {
    const root = setup(era(['Old']));
    writeFileSync(path.join(root, 'supabase/seed/content/reputation.mjs'), era(['Brand new era']).replace('lover', 'reputation'));
    git(root, ['add', '.']);
    git(root, ['commit', '-q', '-m', 'new era'], '2026-10-12T12:00:00Z');
    const result = await run({ root, date: '2026-10-15', outDir: path.join(root, 'social/inbox'), dryRun: true });
    expect(result.count).toBe(1);
  });

  it('sheets a media-less fashion row merged inside the window, end to end', async () => {
    const bare = "export default { eraSlug: 'lover', items: [{ year: 2026, month: 10, title: 'A bare look', category: 'fashion', thumbnailUrl: null }] };\n";
    const root = setup(era(['Old']));
    writeFileSync(path.join(root, 'supabase/seed/content/lover.mjs'), bare);
    git(root, ['commit', '-q', '-am', 'bare fashion moment'], '2026-10-12T12:00:00Z');
    const outDir = path.join(root, 'social/inbox');
    expect(await run({ root, date: '2026-10-15', outDir })).toMatchObject({ written: true, count: 1 });
    const feed = JSON.parse(readFileSync(path.join(outDir, 'new-on-site-2026-10-15.json'), 'utf8'));
    expect(feed.moments).toMatchObject([{ id: 'vault-lover-a-bare-look', category: 'fashion', media: null, mediaKind: null }]);
  });

  it('rethrows any other baseline failure instead of defaulting to empty', async () => {
    const root = setup('export default { this is not valid javascript');
    writeFileSync(path.join(root, 'supabase/seed/content/lover.mjs'), era(['Old']));
    git(root, ['commit', '-q', '-am', 'fix'], '2026-10-12T12:00:00Z');
    await expect(run({ root, date: '2026-10-15', outDir: path.join(root, 'social/inbox'), dryRun: true })).rejects.toThrow();
  });
});
