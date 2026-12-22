// YouTube's start by switch: YOUTUBE_ENABLED, read when a piece is planned, never later. The exception is a Blank Spaces
// series reel, staged weeks ahead: it gains youtube when its draft opens (series-drafts.mjs openedItem), while the switch is on.
import { afterEach, describe, expect, it } from 'vitest';
import { withYouTube, youtubeEnabled } from './youtube-rollout.mjs';
import { validateReelItem } from './reel-item.mjs';
import { reelItem } from './reel-test-item.ts';
import { openedItem } from '../series-drafts.mjs';
import { validate } from '../../ops/set-switch.mjs';
import { adapters, outlet, queue, run, sentTo, useLane } from './reel-lane-harness.ts';

describe('the switch', () => {
  afterEach(() => {
    delete process.env.YOUTUBE_ENABLED;
  });

  it('is off unless it is exactly "true"', () => {
    for (const value of [undefined, '', 'false', 'TRUE', '1']) expect(youtubeEnabled({ YOUTUBE_ENABLED: value })).toBe(false);
    expect(youtubeEnabled({ YOUTUBE_ENABLED: 'true' })).toBe(true);
  });

  it('adds YouTube last, once, only while it is on', () => {
    expect(withYouTube(['instagram', 'facebook'], {})).toEqual(['instagram', 'facebook']);
    expect(withYouTube(['instagram', 'facebook'], { YOUTUBE_ENABLED: 'true' })).toEqual(['instagram', 'facebook', 'youtube']);
    expect(withYouTube(['instagram', 'youtube'], { YOUTUBE_ENABLED: 'true' })).toEqual(['instagram', 'youtube']);
  });

  it('a planner piece planned before never gains it; a staged series reel gains it when its draft opens, only while the switch is on', () => {
    // The planner path (planner/record.mjs) reads the switch once, at planning; nothing later adds YouTube to its item.
    const staged = { targets: ['instagram', 'facebook'], scheduledAt: '2026-12-30T17:00:00Z' };
    expect(openedItem(staged, { YOUTUBE_ENABLED: 'true' }).targets).toEqual(['instagram', 'facebook', 'youtube', 'tiktok']);
    expect(openedItem(staged, { YOUTUBE_ENABLED: 'false' }).targets).toEqual(['instagram', 'facebook', 'tiktok']);
    expect(openedItem(staged, {}).targets).toEqual(['instagram', 'facebook', 'tiktok']);
    expect(openedItem({ ...staged, targets: ['instagram', 'facebook', 'youtube', 'tiktok'] }, { YOUTUBE_ENABLED: 'true' }).targets).toEqual(['instagram', 'facebook', 'youtube', 'tiktok']);
  });

  it('a reel may name YouTube, and an agent may set the switch both ways', () => {
    expect(validateReelItem(reelItem({ targets: ['instagram', 'facebook', 'youtube', 'tiktok'] }), { file: 'twelve-worlds.json' })).toEqual([]);
    expect(validate('YOUTUBE_ENABLED', 'true', 'the owner connected the channel')).toBeNull();
    expect(validate('YOUTUBE_ENABLED', 'false', 'paused')).toBeNull();
  });
});

describe('the reel lane with YouTube', () => {
  useLane();

  it('sends YouTube in a run of its own after the others, like TikTok', async () => {
    adapters.youtube = outlet('youtube');
    await queue(reelItem({ targets: ['instagram', 'facebook', 'youtube'] }));
    await run();
    expect(sentTo).toEqual(['instagram', 'facebook']);
    await run();
    expect(sentTo).toEqual(['instagram', 'facebook', 'youtube']);
  });

  it('a piece without YouTube never reaches it', async () => {
    adapters.youtube = outlet('youtube');
    await queue(reelItem({ targets: ['instagram'] }));
    await run();
    await run();
    expect(adapters.youtube.publish).not.toHaveBeenCalled();
  });
});
