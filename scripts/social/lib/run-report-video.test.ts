// How the run report describes a video item that went out as its poster
// still (issue #7318): posted, never a failure, and never silent.
import { describe, expect, it } from 'vitest';
import { OUTCOME, formatAnnotations, formatPostedNotification, formatReportMarkdown, groupOutcomes, hasBlockingFailure } from './run-report.mjs';

const postedIg = { kind: OUTCOME.POSTED, file: 'c-ig.json', platform: 'instagram', url: 'https://instagram.com/p/1' };
const fellBack = { kind: OUTCOME.POSTED, file: 'v-ig.json', platform: 'instagram', url: 'https://instagram.com/p/2', fallback: 'poster', fallbackReason: 'Instagram Reels container failed: unsupported format' };
const switchedOff = { ...fellBack, file: 'w-x.json', platform: 'x', url: 'https://x.com/longlivetscom/status/3', fallbackReason: 'video-disabled' };

describe('a video that went out as its poster still', () => {
  it('is still a posted, non-blocking outcome', () => {
    expect(hasBlockingFailure([fellBack, switchedOff])).toBe(false);
    expect(groupOutcomes([fellBack, switchedOff]).posted).toHaveLength(2);
  });

  it('the report and the posted notice say the poster went out, and why', () => {
    const md = formatReportMarkdown([fellBack, switchedOff]);
    expect(md).toContain('`v-ig.json` (instagram) — https://instagram.com/p/2 — ⚠️ the VIDEO could not be published, so its poster still was posted instead: Instagram Reels container failed: unsupported format');
    expect(md).toContain('`w-x.json` (x) — https://x.com/longlivetscom/status/3 — posted as its poster still (video is switched off: SOCIAL_VIDEO_ENABLED)');
    expect(formatPostedNotification([fellBack])!.body).toContain('the VIDEO could not be published');
  });

  it('a real fallback is a warning annotation; the switch being off is not', () => {
    expect(formatAnnotations([fellBack, switchedOff])).toEqual([
      '::warning title=social-poster: video fell back to its poster::v-ig.json posted to instagram as a photo because the video could not be published — Instagram Reels container failed: unsupported format',
    ]);
  });

  it('an ordinary posted item says nothing about video', () => {
    expect(formatReportMarkdown([postedIg])).not.toMatch(/poster still|VIDEO/);
    expect(formatAnnotations([postedIg])).toEqual([]);
  });
});
