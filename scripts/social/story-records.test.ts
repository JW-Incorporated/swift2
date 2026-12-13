// A daily story leaves a record in social/posted, and is gone after a day. Every reader that
// counts posts, reads their numbers or looks for gaps must give the same answer with and without it.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { checkCampaignPairs } from '../content-engine/checkers/social-post-missing.mjs';
import { timeSensitiveCoverage } from '../marjorie/lib/growth-coverage.mjs';
import { readPosted } from '../marjorie/lib/status-data.mjs';
import { unionSocial } from '../ops/pipeline-health/collect.mjs';
import { loadShipped } from '../voice/weekly-sample.mjs';
import { readPostedTimestamps } from '../watchdog/check-posting-gap.mjs';
import { uncoveredEvents } from './lib/draft-inputs.mjs';
import { coveredBy } from './lib/event-dispatch.mjs';
import { countPostsByPlatformSince, countPostsOn } from './lib/growth.mjs';
import { selectInstagramPostsForMetrics } from './lib/post-metrics.mjs';
import { fetchPosted } from './weekly-scorecard.mjs';

const NOW = Date.parse('2027-03-13T18:00:00Z');
const TITLE = 'Intake: Eras Tour documentary premiere announced';
const record = (mediaKind: string) => ({ mediaKind, platform: 'instagram', platformPostId: 'm1', campaign: 'x', body: 'Eras Tour documentary premiere announced', scheduledAt: '2027-03-13T09:00:00Z', postedAt: '2027-03-13T09:30:00Z', url: 'u' });
const issue = { number: 5, title: TITLE, createdAt: '2027-03-13T08:00:00Z', state: 'OPEN' };

/** How many posts each reader sees in one record. */
const READERS: Record<string, (item: ReturnType<typeof record>, root: string) => number> = {
  'posts today': (item) => countPostsOn([item], '2027-03-13'),
  'posts in 24 hours': (item) => countPostsByPlatformSince([item], NOW).total,
  'numbers per post': (item) => selectInstagramPostsForMetrics([item], { now: NOW }).length,
  'the weekly scorecard': (_i, root) => fetchPosted(path.join(root, 'social/posted')).length,
  'the posting-gap alarm': (_i, root) => readPostedTimestamps(path.join(root, 'social/posted')).entries.length,
  'pipeline health': (item) => unionSocial([], [{ file: 'social/posted/a.json', json: item }] as never).posted.length,
  'the status page': (_i, root) => readPosted(root, NOW).length,
  'the voice sample': (_i, root) => loadShipped(`${root}/social/posted/`).length,
  'the missing-sibling check': (item) => checkCampaignPairs([{ file: 'a.json', item }]).length,
  'event coverage, Marjorie': (item) => (JSON.stringify(timeSensitiveCoverage([issue], [item], { startMs: NOW - 86_400_000, endMs: NOW })).includes('"hoursAfter"') ? 1 : 0),
  'event coverage, drafts': (item) => 1 - uncoveredEvents([issue], [{ ref: 'a', data: item }], NOW).uncovered.length,
  'event coverage, dispatch': (item) => (coveredBy(issue, [{ ref: 'a', data: item }], { nowMs: NOW }) ? 1 : 0),
};

describe('the readers of social/posted', () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'story-records-'));
    await mkdir(path.join(root, 'social/posted'), { recursive: true });
  });
  afterEach(() => rm(root, { recursive: true, force: true }));

  it.each(Object.keys(READERS))('%s: sees a photo post, and no daily story', async (name) => {
    const seen = async (kind: string) => {
      await writeFile(path.join(root, 'social/posted/a.json'), JSON.stringify(record(kind)));
      return READERS[name](record(kind), root);
    };
    expect([await seen('photo'), await seen('story')]).toEqual([1, 0]);
  });
});
