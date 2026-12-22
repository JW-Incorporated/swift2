// YouTube's start by switch: YOUTUBE_ENABLED, read when a piece is planned, never later.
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

  it('a piece planned before never gains it when its draft is opened, and keeps it when it has it', () => {
    process.env.YOUTUBE_ENABLED = 'true';
    expect(openedItem({ targets: ['instagram', 'facebook'], scheduledAt: '2026-12-30T17:00:00Z' }).targets).toEqual(['instagram', 'facebook', 'tiktok']);
    expect(openedItem({ targets: ['instagram', 'facebook', 'youtube', 'tiktok'], scheduledAt: '2026-12-30T17:00:00Z' }).targets).toEqual(['instagram', 'facebook', 'youtube', 'tiktok']);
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
