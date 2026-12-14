// Invented posts in the shape that the extension and the receiver make.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { exampleList } from '../social/groups/fixtures.test-helper';
import { commentsDir, lastExport, loadMarks, loadPosts } from '../social/groups/comments/store.mjs';
import { buildHarvestedHtml } from './fb-export-harvest.mjs';
import { ageFrom, keepLivelyPosts, livelyPosts, noteForPage, olderMarks } from './fb-lively-posts.mjs';

const AT = new Date('2026-12-16T13:00:00Z');
const url = (id: number, group = 'example-open-porch') => `https://www.facebook.com/groups/${group}/posts/${id}/`;
const unit = (id: number, message: string, extra: object = {}) => ({
  position: id % 1000, permalink: url(id), reactionCount: 1234, commentCount: 56, ownTimestamp: null as string | null,
  html: `<div data-llfb-post=""><div data-llfb-part="author"><a aria-label="Ann Example" href="/groups/1/user/2/">Ann Example</a></div><div data-llfb-part="time"></div><div data-llfb-part="message"><div>${message}</div></div><div data-llfb-part="attachment"></div><div data-llfb-part="media"><img src="x" alt="May be an image of cake"></div><div data-llfb-part="engagement"><span>1234 reactions</span></div></div>`, ...extra,
});
const html = (...units: object[]) => buildHarvestedHtml('Invented export', units);
const marks = [{ at: '2026-12-15T13:00:00Z', id: '1000000' }, { at: AT.toISOString(), id: '1000240' }];

describe('the posts for the comments page', () => {
  it('takes the message alone, without the name of the poster, with size, picture and time', () => {
    const [post, ...rest] = livelyPosts(html(unit(1000100, 'Ann Example asks: which bridge &amp; why?', { ownTimestamp: '5h' })), AT);
    expect(rest).toEqual([]);
    expect(post).toEqual({ url: url(1000100), text: 'asks: which bridge & why?', shared: '', picture: 'May be an image of cake', reactions: 1234, comments: 56, postedAt: '2026-12-16T08:00:00.000Z' });
  });
  it('works out the age from the numbers, and drops a post that is older than the marks', () => {
    expect(ageFrom(url(1000120), marks, AT)).toBe(12 * 3_600_000);
    expect(ageFrom(url(1000000), marks, AT)).toBeNull();
    expect(livelyPosts(html(unit(1000120, 'In between'), unit(999999, 'Too old')), AT, marks).map(({ text }: { text: string }) => text)).toEqual(['In between']);
  });
  it('finds the first marks in the comment files of the collector, for the right group only', () => {
    const dir = mkdtempSync(join(tmpdir(), 'marks-'));
    mkdirSync(join(dir, '2026-12-06'));
    const posts = [url(5), url(9), url(99, 'lake')].map((postUrl) => ({ postUrl }));
    writeFileSync(join(dir, '2026-12-06', 'porch.json'), JSON.stringify({ storedAt: '2026-12-12T06:00:00.000Z', posts }));
    expect(olderMarks({ slug: 'porch', groupId: 'example-open-porch' }, dir)).toEqual([{ at: '2026-12-12T06:00:00.000Z', id: '9' }]);
    expect(olderMarks({ slug: 'lake', groupId: 'lake' }, dir)).toEqual([]);
  });
  it('drops a post without an address or words, an old one, and one that belongs to another group', () => {
    const units = [unit(1000101, 'One'), unit(1000102, 'Two'), unit(1000103, 'Three'), unit(1000104, 'No address', { permalink: null }), unit(1000105, ''), unit(999990, 'Old'), unit(5000000, 'Shared from elsewhere')];
    expect(livelyPosts(html(...units), AT, marks).map(({ text }: { text: string }) => text)).toEqual(['One', 'Two', 'Three']);
  });

  const folder = () => {
    const dir = mkdtempSync(join(tmpdir(), 'lively-'));
    writeFileSync(join(dir, 'groups.json'), JSON.stringify({ groups: exampleList().groups }));
    const filePath = join(dir, 'export.html');
    writeFileSync(filePath, html(unit(1000100, 'A question', { ownTimestamp: '5h' })));
    return { dir, filePath };
  };
  const last = (one: { url: string }) => one.url.split('/').at(-1);
  it('keeps them for a group on the local list, and nothing for one that bans AI text or is not on it', async () => {
    const { dir, filePath } = folder();
    expect(await keepLivelyPosts({ group: { groupId: 'example-open-porch' }, filePath, collectedAt: AT }, { dir, older: () => [] })).toBe(1);
    expect(loadPosts(commentsDir(dir), 'open-porch').posts).toHaveLength(1);
    expect(loadMarks(commentsDir(dir), 'open-porch')).toEqual([{ at: AT.toISOString(), id: '1000100' }]);
    const banned = exampleList().groups.find(({ aiText }: { aiText: string }) => aiText === 'banned');
    for (const groupId of [last(banned), 'nobody-knows-it']) expect(await keepLivelyPosts({ group: { groupId }, filePath, collectedAt: AT }, { dir, older: () => [] })).toBeNull();
    expect(loadPosts(commentsDir(dir), banned.id)).toBeNull();
    expect(await keepLivelyPosts({ group: { groupId: 'example-open-porch' }, filePath, collectedAt: AT }, { dir: join(dir, 'nothing-here') })).toBeNull();
  });
  it('notes how the export went without names or addresses', () => {
    const { dir } = folder();
    noteForPage({ checklist: [{ slug: 'porch', groupId: 'example-open-porch' }], results: [{ slug: 'porch', status: 'failed', reason: 'tab-hidden' }, { slug: 'other', status: 'uploaded' }], at: AT }, { dir });
    expect(lastExport(commentsDir(dir))).toEqual({ at: AT.toISOString(), stopped: null, results: [{ groupId: 'open-porch', status: 'failed', reason: 'tab-hidden' }] });
    expect(readFileSync(join(commentsDir(dir), 'export.json'), 'utf8')).not.toContain('facebook');
  });
});
