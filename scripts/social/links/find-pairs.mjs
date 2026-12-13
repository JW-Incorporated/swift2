#!/usr/bin/env node
// Finds Then / Now pairs: today's stories joined to older ones by a fact.
// Read-only: it reads the seed, the poster's folders and the site's public live feed, and prints JSON.
// `pairs` holds only pairs whose two photos a person has looked at and approved (./photos.mjs);
// the rest are in `waitingForAPhotoLook`, without a photo to post.
//
// `--recent` is how many of the newest vault stories to read beside the live feed, `--days` keeps
// only stories that young.
//
//   node scripts/social/links/find-pairs.mjs [--recent 60] [--days 7] [--limit 25] [--live-file feed.json | --no-live] [--out pairs.json]
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLUE_PAIRS } from '../../../supabase/seed/lenses/clue-pairs.mjs';
import { THREADS } from '../../../supabase/seed/lenses/threads.mjs';
import { runMain } from '../../lib/cli.mjs';
import { isMain } from '../../lib/is-main.mjs';
import { SEED_ROOT } from '../../lib/seed-moments.mjs';
import { fetchPublicLivePayload, visibleLiveItems } from '../lib/live-news-public.mjs';
import { createEngine, pickSet } from './engine.mjs';
import { PHOTO_LOOKS } from './photos.mjs';
import { readPosts } from './recent-use.mjs';
import { liveStory, loadArchive } from './stories.mjs';
import { daysBetween } from './text.mjs';
import { buildVocabulary, loadSongs } from './vocabulary.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const POST_DIRS = [path.join(ROOT, 'social', 'posted'), path.join(ROOT, 'social', 'queue')];

async function liveItems({ file, skip, now }) {
  if (skip) return [];
  const { items } = file ? JSON.parse(readFileSync(file, 'utf8')) : await fetchPublicLivePayload();
  return visibleLiveItems(items, now.getTime());
}

export async function loadEngine({ liveFile, noLive = false, now = new Date(), seedRoot = SEED_ROOT, postDirs = POST_DIRS, looks = PHOTO_LOOKS, clues = CLUE_PAIRS, threads = THREADS } = {}) {
  const [archive, songs, items] = await Promise.all([loadArchive(seedRoot, looks), loadSongs(seedRoot), liveItems({ file: liveFile, skip: noLive, now })]);
  const live = items.map((item) => liveStory(item, looks));
  const posts = readPosts(postDirs, now);
  const engine = createEngine({ archive, live, vocabulary: buildVocabulary(songs), clues, threads, posts });
  return { engine, archive, live };
}

/** The `count` vault stories with the latest dates, newest first. */
export const newestStories = (archive, count) =>
  archive.filter(({ date }) => date).sort((a, b) => daysBetween(a.date, b.date)).slice(0, count);

const isApproved = ({ photo, photoCheck }) => photo !== null && photoCheck.state === 'approved';
const side = (story, evidence) => ({
  id: story.id, slug: story.slug, kind: story.kind, title: story.title, date: story.date, outlet: story.outlet, evidence,
  photo: isApproved(story) ? story.photo : null, photoCheck: story.photoCheck,
});

/** A pair as data: both ids, the link, the exact fields and text on both sides, and the sentence. Only a `ready` one may be posted. */
export const toRecord = ({ older, newer, link, others, score, sentence }) => ({
  ready: isApproved(older) && isApproved(newer),
  score,
  linkType: link.type,
  linkName: link.name ?? null,
  sentence,
  then: side(older, link.evidence.old ?? null),
  now: side(newer, link.evidence.new ?? null),
  alsoLinkedBy: others.map(({ type, name }) => (name ? `${type}: ${name}` : type)),
});

async function main() {
  const args = process.argv.slice(2);
  const value = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
  const { engine, archive, live } = await loadEngine({ liveFile: value('--live-file'), noLive: args.includes('--no-live') });
  const now = new Date();
  const today = { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1, day: now.getUTCDate() };
  const maxAge = Number(value('--days') ?? Infinity);
  const stories = [...live, ...newestStories(archive, Number(value('--recent') ?? 60))].filter(({ date }) => date && daysBetween(date, today) <= maxAge);
  const pairs = pickSet(stories.flatMap((story) => engine.pairsFor(story).pairs), Number(value('--limit') ?? 25));
  const records = pairs.map(toRecord);
  const json = JSON.stringify({ storiesRead: stories.length, pairs: records.filter(({ ready }) => ready), waitingForAPhotoLook: records.filter(({ ready }) => !ready) }, null, 2);
  if (value('--out')) writeFileSync(value('--out'), `${json}\n`);
  else console.log(json);
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'find-pairs' });
