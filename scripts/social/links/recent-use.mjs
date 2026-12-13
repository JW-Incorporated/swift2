// What we posted lately or are about to, read from the poster's own folders (social/posted and
// social/queue), so a pair never brings back a story people have just seen or will see anyway. A post names its story in a link or a campaign,
// or, when it carries neither, only in its words.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { itemIdFromBody } from '../lib/site-item-reference.mjs';
import { DAY_MS, plain } from './text.mjs';

export const REUSE_DAYS = 60;
/** A caption is about a story when it holds this share of the headline's telling words, and at least this many. */
const SHARE = 0.6;
const MIN_WORDS = 3;

/** Posts of the last 60 days, and every post still waiting: one in the queue has no `postedAt` yet. */
export function readPosts(dirs, now) {
  return [dirs].flat()
    .flatMap((dir) => readdirSync(dir).map((name) => path.join(dir, name)))
    .filter((name) => name.endsWith('.json'))
    .map((file) => JSON.parse(readFileSync(file, 'utf8')))
    .filter(({ postedAt }) => {
      if (!postedAt) return true;
      const age = now.getTime() - Date.parse(postedAt);
      return age >= 0 && age <= REUSE_DAYS * DAY_MS;
    })
    .map(({ body, campaign, postedAt }) => ({ queued: !postedAt, item: itemIdFromBody(body), campaign: String(campaign ?? ''), words: wordsOf(`${body} ${campaign}`) }));
}

const ORDINARY = new Set(['taylor', 'swift', 'their', 'there', 'about', 'after', 'before', 'first', 'years', 'story', 'travis', 'kelce', 'which', 'where', 'https', 'longlivets']);
const wordsOf = (text) => new Set((plain(text).toLowerCase().match(/[\p{L}\p{N}]{5,}/gu) ?? []).filter((word) => !ORDINARY.has(word)));

/** The campaign of a recent post about this story, or null. */
export function recentUse(story, posts) {
  const names = [story.id, story.slug].filter(Boolean);
  const telling = [...wordsOf(story.title)];
  const hit = posts.find(({ item, campaign, words }) => {
    if (names.includes(item) || names.some((name) => campaign.includes(name))) return true;
    const shared = telling.filter((word) => words.has(word)).length;
    return shared >= MIN_WORDS && shared / telling.length >= SHARE;
  });
  return hit ? hit.campaign || hit.item : null;
}
