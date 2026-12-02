// The Discord approval brief for a video draft (issue #7318, spec rule 6):
// the poster still is the embedded picture, with a "VIDEO, N s" line that
// links the .mp4. Pure builders only — nothing is sent anywhere.
import { describe, expect, it } from 'vitest';
// @ts-expect-error — implementation is plain .mjs
import { buildApprovalPrompt, DISCORD_MESSAGE_HARD_CAP } from './approval-prompt.mjs';
import { PHOTO_MEDIA_BASE_URL } from './lib/queue.mjs';

const SHA = 'c'.repeat(40);
const PR = { number: 7400, url: 'https://github.com/JW-Incorporated/swift2/pull/7400' };
const VIDEO = '/social/library/video/red-card.mp4';
const VIDEO_URL = `${PHOTO_MEDIA_BASE_URL}${VIDEO}`;
const POSTER_URL = `${PHOTO_MEDIA_BASE_URL}/social/library/video/red-card.jpg`;
const videos = [{ id: 'red-card', path: VIDEO, posterPath: '/social/library/video/red-card.jpg', durationSec: 9.5 }];

// The manifest social-approval-notify.yml builds carries `media` and
// `mediaKind`, not `videoId` or `posterImage` — the brief works from `media`.
function draft(overrides: Record<string, unknown> = {}) {
  return {
    file: 'social/queue/2026-12-05-red-card-x.json',
    platform: 'x',
    body: 'the red card, opening.',
    scheduledAt: '2026-12-05T23:00:00Z',
    campaign: 'video:red-card:2026-12',
    media: [VIDEO],
    mediaKind: 'video',
    altText: ['The Red era card opening.'],
    why: 'first video',
    lane: 'calendar',
    ...overrides,
  };
}
const build = (drafts: unknown[], options: Record<string, unknown> = {}) =>
  buildApprovalPrompt(PR, drafts, { headSha: SHA, repo: 'JW-Incorporated/swift2', videos, ...options }) as Array<{ content: string; embeds: Array<{ url: string; image?: { url: string } }> }>;

describe('approval brief for a video draft', () => {
  it('embeds the poster still, never the .mp4, and says VIDEO with the length and a link', () => {
    const [message] = build([draft()]);
    expect(message.embeds.map((e) => e.image?.url)).toEqual([POSTER_URL]);
    expect(message.content.split('\n')[0]).toBe(`VIDEO, 9.5 s: ${VIDEO_URL}`);
    expect(message.content).toContain('the red card, opening.');
  });

  it('an IG+X pair sharing the video gets one poster embed and one VIDEO line', () => {
    const ig = draft({ file: 'social/queue/2026-12-05-red-card-ig.json', platform: 'instagram', body: 'ig caption' });
    const messages = build([draft(), ig]);
    expect(messages).toHaveLength(1);
    expect(messages[0].embeds.map((e) => e.image?.url)).toEqual([POSTER_URL]);
    expect(messages[0].content.match(/^VIDEO/gm)).toHaveLength(1);
    expect(messages[0].content).toMatch(/\nX\n```/);
  });

  it('still says VIDEO when the library has no entry for it (no length to show)', () => {
    for (const options of [{ videos: [] }, { videos: undefined }, { videos: null }]) {
      const [message] = build([draft()], options);
      expect(message.content.split('\n')[0]).toBe(`VIDEO: ${VIDEO_URL}`);
      expect(message.embeds.map((e) => e.image?.url)).toEqual([POSTER_URL]);
    }
  });

  it('keeps the whole message under Discord\'s cap by cutting the caption, not the VIDEO line', () => {
    const [message] = build([draft({ body: 'long caption. '.repeat(400) })]);
    expect(message.content.length).toBeLessThanOrEqual(DISCORD_MESSAGE_HARD_CAP);
    expect(message.content.startsWith(`VIDEO, 9.5 s: ${VIDEO_URL}\n`)).toBe(true);
  });

  it('an image draft is unchanged: its own picture, no VIDEO line', () => {
    const [message] = build([draft({ media: ['/social/library/photos/example.jpg'], mediaKind: 'photo' })]);
    expect(message.embeds.map((e) => e.image?.url)).toEqual([`${PHOTO_MEDIA_BASE_URL}/social/library/photos/example.jpg`]);
    expect(message.content).not.toContain('VIDEO');
    expect(message.content.startsWith('```')).toBe(true);
  });
});
