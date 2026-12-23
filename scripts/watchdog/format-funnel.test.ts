// The lines under each format's funnel (format-funnel.mjs): where its posts went and where its drafts stopped.
// Written against the 14 days to 2026-12-23, counted by hand from 42 draft PRs and 41 posted records.
import { describe, expect, it } from 'vitest';
import { FORMATS } from './check-format-output.mjs';
import { PLATFORMS_OF, funnelDetail } from './format-funnel.mjs';
import { CAROUSEL_TARGETS } from '../social/lib/carousel-item.mjs';
import { REEL_TARGETS } from '../social/lib/reel-item.mjs';
import { STORY_TARGETS } from '../social/lib/story-item.mjs';

const held = (pr: number, ...holds: string[]) => ({ pr, file: `social/queue/p${pr}.json`, ok: false, holds });
const passed = (pr: number) => ({ pr, file: `social/queue/p${pr}.json`, ok: true, holds: [] });
const out = (piece: string, ...platforms: string[]) => platforms.map((platform) => ({ piece, platform }));

describe('funnelDetail', () => {
  // The eleven reel drafts of 2026-12-09..23 with the judge's last word on each, and the two reels that posted.
  const reels = {
    prs: [[7771, 'CLOSED'], [7778, 'CLOSED'], [7780, 'CLOSED'], [7785, 'CLOSED'], [7830, 'CLOSED'], [7853, 'MERGED'], [7916, 'CLOSED'], [7964, 'MERGED'], [7975, 'OPEN'], [8010, 'OPEN'], [8017, 'OPEN']].map(([number, state]) => ({ number, state })),
    verdicts: [
      held(7771, 'onVoice 2', 'specific 3', 'formula 2', 'notEmbarrassed 3'), held(7778, 'formula 2'), passed(7780), held(7785, 'formula 3', 'notEmbarrassed 3'), held(7830, 'peer:facts'), passed(7853),
      held(7916, 'peer:duplicate'), passed(7964), held(7975, 'onVoice 3', 'notEmbarrassed 2', 'peer:engaging'), held(8010, 'peer:engaging', 'peer:facts'), held(8017, 'peer:facts'),
      held(8019, 'formula 3'), // a swipe post: another format's draft is not counted here
    ],
    posted: [...out('clue-1989', 'instagram', 'facebook'), ...out('blank-spaces-rel-gyllenhaal', 'instagram', 'facebook')],
  };

  it('2026-12-23 as it was: no reel on TikTok or YouTube, 8 of 11 held, three of them still open', () => {
    expect(funnelDetail('reel', reels)).toEqual([
      'Pieces published, by platform: Instagram 2, Facebook 2, TikTok 0, YouTube 0.',
      'Judge and peer review: 11 of these drafts judged, 3 passed, 8 held in whole or in part.',
      'Held on (drafts per check): formula 3, notEmbarrassed 3, peer review: facts 3, onVoice 2, and 3 more.',
      "Open with a hold as the judge's last word, so they will not post as they stand: #7975, #8010, #8017.",
    ]);
  });

  it('counts a piece once per platform, and a platform the format does not go to not at all', () => {
    const posted = [...out('a', 'instagram', 'facebook', 'tiktok', 'youtube'), ...out('a', 'tiktok'), ...out('b', 'youtube'), ...out('b', 'x')];
    expect(funnelDetail('reel', { posted })[0]).toBe('Pieces published, by platform: Instagram 1, Facebook 1, TikTok 1, YouTube 2.');
    expect(funnelDetail('story', { posted })[0]).toBe('Pieces published, by platform: Instagram 1.');
  });

  it('a photo pair with one refused half is held in part, and a draft that passed whole names no check', () => {
    const prs = [{ number: 1, state: 'CLOSED' }, { number: 2, state: 'MERGED' }];
    const verdicts = [passed(1), { ...held(1, 'onVoice 3'), file: 'social/queue/p1-x.json' }, passed(2), { ...passed(2), file: 'social/queue/p2-x.json' }];
    expect(funnelDetail('photo', { prs, verdicts, posted: out('p2', 'instagram', 'x') })).toEqual([
      'Pieces published, by platform: Instagram 1, X 1.',
      'Judge and peer review: 2 of these drafts judged, 1 passed, 1 held in whole or in part.',
      'Held on (drafts per check): onVoice 1.',
    ]);
    expect(funnelDetail('photo', { prs, verdicts: [passed(2)] })).toHaveLength(2);
  });

  it('says so when the verdicts could not be read, and says nothing about them when nobody asked', () => {
    expect(funnelDetail('reel', { ...reels, verdicts: null })).toEqual([expect.stringContaining('TikTok 0'), 'What the judge decided could not be read this time.']);
    expect(funnelDetail('reel', { ...reels, verdicts: undefined })).toEqual([expect.stringContaining('TikTok 0')]);
  });

  it('knows every format the outcome alarm knows, and every platform a reel may go to', () => {
    expect(Object.keys(PLATFORMS_OF).sort()).toEqual(Object.keys(FORMATS).sort());
    expect([PLATFORMS_OF.reel, PLATFORMS_OF.carousel, PLATFORMS_OF.story]).toEqual([REEL_TARGETS, CAROUSEL_TARGETS, STORY_TARGETS]);
    for (const format of Object.keys(PLATFORMS_OF)) expect(funnelDetail(format, {})[0], format).not.toMatch(/undefined|: \.$/);
    expect([...PLATFORMS_OF.reel]).toEqual(expect.arrayContaining(['tiktok', 'youtube']));
  });
});

