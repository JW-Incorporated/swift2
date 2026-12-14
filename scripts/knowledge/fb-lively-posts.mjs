// What the daily comments page needs from an export, kept on this PC before the upload deletes the
// local file: address, size, time and text of the posts of the last four days. Only for groups on
// the local list where our comments may go (../social/groups/comments/pick.mjs). Names are taken
// out by the same parser as everywhere. Without the local list this does nothing.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { extractPostsFromHtml } from '../../apps/worker/src/sources/facebook-groups-parser.ts';
import { addMark, commentsDir, forgetOldPosts, loadMarks, noteExport, POST_URL, savePosts } from '../social/groups/comments/store.mjs';
import { closedReason, LIVELY_SIZE, MAX_AGE_MS, sizeOf } from '../social/groups/comments/pick.mjs';
import { dataDir } from '../social/groups/ledger.mjs';
import { groupsPath, loadGroups } from '../social/groups/registry.mjs';
import { relativeAgeMs } from './fb-export-helpers.mjs';

const ARTICLE = /<div role="article"[^>]*>/g;
const PART = /<div data-llfb-part="(\w+)">/g;

/** The parts that ../knowledge/fb-extension/harvest-core.js names: author, time, message, attachment, media, engagement. */
function partsOf(block) {
  const marks = [...block.matchAll(PART)];
  return Object.fromEntries(marks.map((mark, index) => [mark[1], block.slice(mark.index, marks[index + 1]?.index ?? block.length)]));
}

/** Only these parts, read by the normal parser, so the poster's name is known and goes out of the text. */
const textOf = (author, html) => extractPostsFromHtml(`<div role="article">${author ?? ''}${html}</div>`)[0]?.text ?? '';
const altsOf = (media = '') => [...media.matchAll(/\balt="([^"]+)"/g)].map(([, alt]) => `<p>${alt}</p>`).join('');

const numberOf = (url) => { const id = POST_URL.exec(url ?? '')?.[2]; return /^\d+$/.test(id ?? '') ? BigInt(id) : null; };
/**
 * Is this post of this group? One that shares a post of another group comes with the number of that
 * one, and its address would lead nowhere. The numbers of one group lie close together.
 */
export function ownPosts(urls) {
  const ids = urls.map(numberOf).filter((id) => id !== null).sort((a, b) => (a < b ? -1 : 1));
  const middle = ids[Math.floor(ids.length / 2)];
  return (url) => { const id = numberOf(url); return id !== null && (id > middle ? id - middle : middle - id) * 50n < middle; };
}
/** The newest post of an export: every post with a higher number came later. */
export function newestMark(urls, collectedAt) {
  const ids = urls.map(numberOf).filter((id) => id !== null);
  return ids.length ? { at: collectedAt.toISOString(), id: String(ids.reduce((a, b) => (a > b ? a : b))) } : null;
}
/**
 * Facebook hides the time of most posts, but numbers the posts of a group in order. So the marks of
 * earlier exports tell between which two a post was made; in between the age is a straight line.
 * Null when the post is older than the oldest mark.
 */
export function ageFrom(url, marks, collectedAt) {
  const id = numberOf(url);
  if (id === null) return null;
  const line = marks.map(({ at, id: mark }) => ({ at: Date.parse(at), id: BigInt(mark) })).sort((a, b) => a.at - b.at);
  const upper = line.findIndex((mark) => mark.id >= id);
  if (upper <= 0) return null;
  const [from, to] = [line[upper - 1], line[upper]];
  const share = Number(id - from.id) / Number(to.id - from.id);
  return collectedAt.getTime() - (from.at + share * (to.at - from.at));
}

/**
 * Marks for a group that has none yet, from the comments that the collector stores per week
 * (./fb-comments.mjs): the highest post number in a file existed when the file was written.
 */
export function olderMarks({ slug, groupId }, dir = process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'longlive-fb', 'comments')) {
  if (!dir || !slug || !existsSync(dir)) return [];
  return readdirSync(dir).sort().slice(-6).flatMap((week) => {
    const file = join(dir, week, `${slug}.json`);
    if (!existsSync(file)) return [];
    const { storedAt, posts = [] } = JSON.parse(readFileSync(file, 'utf8'));
    const mark = newestMark(posts.map(({ postUrl }) => postUrl).filter((url) => POST_URL.exec(url ?? '')?.[1] === groupId), new Date(storedAt));
    return mark ? [mark] : [];
  });
}

/** Posts with an address, a time and words, not older than the page may use when they were collected. */
export function livelyPosts(html, collectedAt, marks = []) {
  const starts = [...html.matchAll(ARTICLE)];
  const isOwn = ownPosts(extractPostsFromHtml(html).map(({ permalink }) => permalink));
  return starts.flatMap((mark, index) => {
    const block = html.slice(mark.index, starts[index + 1]?.index ?? html.length);
    const [post] = extractPostsFromHtml(block);
    const { author, message = '', attachment = '', media } = partsOf(block);
    const posted = /\bdata-llfb-posted="([^"]*)"/.exec(mark[0])?.[1];
    // The time that can be read often is the one of the last comment, so the number goes first.
    const age = marks.length > 1 && numberOf(post?.permalink) !== null ? ageFrom(post.permalink, marks, collectedAt) : relativeAgeMs(posted, collectedAt);
    const text = textOf(author, message);
    if (!post?.permalink || !isOwn(post.permalink) || !text || age === null || age > MAX_AGE_MS) return [];
    return [{
      url: post.permalink, text, shared: textOf(author, attachment), picture: textOf(author, altsOf(media)),
      reactions: post.reactionCount, comments: post.commentCount, postedAt: new Date(collectedAt.getTime() - age).toISOString(),
    }];
  });
}

const groupOf = (groups, { groupId }) => groups.find(({ url }) => url.split('/').at(-1) === groupId);

/** Keeps the posts of one exported group. Returns how many, or null when the page may not use the group. */
export async function keepLivelyPosts({ group, filePath, collectedAt }, { dir = dataDir(), read = readFile, older = olderMarks } = {}) {
  if (!existsSync(groupsPath(dir))) return null;
  const own = groupOf(loadGroups(dir), group);
  if (!own || closedReason(own, collectedAt)) return null;
  const html = await read(filePath, 'utf8');
  const all = extractPostsFromHtml(html);
  const urls = all.map(({ permalink }) => permalink);
  const mark = newestMark(urls.filter(ownPosts(urls)), collectedAt);
  const known = loadMarks(commentsDir(dir), own.id);
  const posts = livelyPosts(html, collectedAt, [...(known.length ? known : older(group)), ...(mark ? [mark] : [])]);
  if (mark) addMark(commentsDir(dir), own.id, mark);
  savePosts(commentsDir(dir), own.id, {
    collectedAt: collectedAt.toISOString(), posts,
    // How lively the group is, also counts the posts whose address is missing.
    big: all.filter((post) => sizeOf({ reactions: post.reactionCount, comments: post.commentCount }) >= LIVELY_SIZE).length,
  });
  return posts.length;
}

/** How the export went, for the page: it says why there is nothing. Also the moment to delete old text. */
export function noteForPage({ checklist, results = [], stopped = null, at = new Date() }, { dir = dataDir() } = {}) {
  if (!existsSync(groupsPath(dir))) return;
  const groups = loadGroups(dir);
  const rows = results.flatMap(({ slug, status, reason }) => {
    const own = groupOf(groups, checklist.find((group) => group.slug === slug) ?? {});
    return own ? [{ groupId: own.id, status, reason: String(reason ?? '').slice(0, 80) }] : [];
  });
  noteExport(commentsDir(dir), { at: at.toISOString(), stopped, results: rows });
  forgetOldPosts(commentsDir(dir), at.getTime());
}
