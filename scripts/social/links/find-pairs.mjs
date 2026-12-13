#!/usr/bin/env node
// Finds Then / Now pairs: today's stories joined to older ones by a fact.
// Read-only: it reads the seed, the post ledger and the site's public live feed, and prints JSON.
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
import { readPosts } from './recent-use.mjs';
import { liveStory, loadArchive } from './stories.mjs';
import { daysBetween } from './text.mjs';
import { buildVocabulary, loadSongs } from './vocabulary.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

async function liveItems({ file, skip, now }) {
  if (skip) return [];
  const { items } = file ? JSON.parse(readFileSync(file, 'utf8')) : await fetchPublicLivePayload();
  return visibleLiveItems(items, now.getTime());
}

export async function loadEngine({ liveFile, noLive = false, now = new Date() } = {}) {
  const [archive, songs, items] = await Promise.all([loadArchive(SEED_ROOT), loadSongs(), liveItems({ file: liveFile, skip: noLive, now })]);
  const live = items.map(liveStory);
  const posts = readPosts(path.join(ROOT, 'social', 'posted'), now);
  const engine = createEngine({ archive, live, vocabulary: buildVocabulary(songs), clues: CLUE_PAIRS, threads: THREADS, posts });
  return { engine, archive, live };
}

/** The `count` vault stories with the latest dates, newest first. */
export const newestStories = (archive, count) =>
  archive.filter(({ date }) => date).sort((a, b) => daysBetween(a.date, b.date)).slice(0, count);

const side = (story, evidence) => ({ id: story.id, slug: story.slug, kind: story.kind, title: story.title, date: story.date, photo: story.photo, evidence });

/** A pair as data: both ids, the link, the exact fields and text on both sides, and the sentence. */
export const toRecord = ({ older, newer, link, others, score, sentence }) => ({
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
  const json = JSON.stringify({ storiesRead: stories.length, pairs: pairs.map(toRecord) }, null, 2);
  if (value('--out')) writeFileSync(value('--out'), `${json}\n`);
  else console.log(json);
}

if (isMain(import.meta.url, process.argv[1])) runMain(main, { name: 'find-pairs' });
