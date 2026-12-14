// Invented groups, people and posts. Nothing here was ever on Facebook.
import { mkdirSync, mkdtempSync, readdirSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { startLedger } from '../ledger.mjs';
import { exampleList, type Loose } from '../fixtures.test-helper';
import { commentsDir, noteExport, savePosts } from './store.mjs';

export const NOW = new Date(2026, 11, 16, 7, 0).getTime();
export const hoursAgo = (hours: number) => new Date(NOW - hours * 3_600_000).toISOString();
export const post = (n: number, extra: object = {}): Loose => ({
  url: `https://www.facebook.com/groups/example-open-porch/posts/${1_000_000 + n}/`, text: `Which Taylor bridge would you sing in an elevator, number ${n}?`, shared: '', picture: '', reactions: 200 - n, comments: 40, postedAt: hoursAgo(6), ...extra,
});

/** The tests live in December 2026, whatever day it is: their files must not look old or new. */
export function datePosts(dir: string, at: number) {
  for (const name of readdirSync(path.join(dir, 'posts'))) utimesSync(path.join(dir, 'posts', name), new Date(at), new Date(at));
}

/** A folder like ~/.longlive/groups with the invented list, whose open groups got today's posts. */
export function home(postsOf: (groupId: string) => Loose[] = () => [post(1), post(2), post(3), post(4)]) {
  const root = mkdtempSync(path.join(tmpdir(), 'group-comments-'));
  const groupsDir = path.join(root, 'groups');
  mkdirSync(groupsDir);
  const { groups } = exampleList();
  writeFileSync(path.join(groupsDir, 'groups.json'), JSON.stringify({ groups }));
  startLedger(groupsDir, hoursAgo(100));
  const dir = commentsDir(groupsDir);
  for (const { id } of groups) savePosts(dir, id, { collectedAt: hoursAgo(1), posts: postsOf(id) });
  noteExport(dir, { at: hoursAgo(1), stopped: null, results: [] });
  datePosts(dir, NOW);
  return { root, groupsDir, dir, groups, page: path.join(root, 'page.html') };
}

const WORDS = ['the elevator question is a trap', 'stairs for everyone then', 'whoever is in there with you has opinions', 'somebody press the emergency button', 'you need at least nine floors for that', 'honestly the lobby deserves a chorus too', 'depends who is holding the door', 'this is how elevators get famous', 'going down singing is the only answer', 'mirrors make it a full production', 'top floor gets the key change', 'no music in there ever again'];
const pairOf = (text: string) => { const n = 2 * Number(/number (\d+)/.exec(text)?.[1] ?? 0); return [0, 1].map((more) => WORDS[(n + more) % WORDS.length]); };
/** Claude, as far as the tests know it: two kinds of comment for every post. */
export function writer(change: object = {}) {
  const asked: Loose[] = [];
  const claude = async (question: Loose): Promise<Loose> => {
    asked.push(question);
    return { posts: question.data.posts.map(({ n, text }: Loose) => ({ n, skip: false, why: '', grade: 8, comments: pairOf(text).map((line, index) => ({ kind: ['side', 'tease'][index], text: line })), ...change })) };
  };
  return { claude, asked };
}
/** A model that keeps every post and writes its own pair of comments for each. */
export function model(change: object = {}) {
  const asked: Loose[] = [];
  const ask = async (question: Loose): Promise<Loose> => {
    asked.push(question);
    const fields = Object.keys(question.schema.properties);
    if (fields.includes('posts')) return { posts: question.data.posts.map(({ n }: Loose) => ({ n, about: 'Asks for a bridge to sing in an elevator', skip: false, why: '', talk: 8, people: [], ...change })) };
    if (fields.includes('best')) return { best: [0, 1] };
    return { comments: pairOf(question.data.post.text) };
  };
  return { ask, asked };
}
