import { afterEach, describe, expect, it, vi } from 'vitest';
import { logExtractOutcome } from './hold-log';

afterEach(() => vi.restoreAllMocks());

describe('logExtractOutcome', () => {
  it('writes one compact greppable line with reason, story, tier, hosts and headline', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    logExtractOutcome('held', 'below_tier_floor', 'story-1', 'Taylor  announces\nnew thing', [
      { url: 'https://www.gossip.example/a', tier: 'unverified' },
      { url: 'https://gossip.example/b', tier: 'unverified' },
      { url: 'https://other.example/c', tier: 'fan' },
    ]);
    expect(log).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledWith(
      'news-worker: held reason=below_tier_floor story=story-1 tier=fan+unverified hosts=gossip.example,other.example headline="Taylor announces new thing"',
    );
  });

  it('truncates long headlines to 140 characters and marks LLM skips', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    logExtractOutcome('skipped', 'not_taylor', 'story-2', 'x'.repeat(500), []);
    const line = String(log.mock.calls[0]?.[0]);
    expect(line).toContain('skipped reason=not_taylor story=story-2 tier=none hosts=none');
    expect(line.match(/headline="(.*)"$/)?.[1]).toHaveLength(140);
  });
});
