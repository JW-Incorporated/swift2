import type { SourceTier } from '@swift2/shared';
import { hostOf } from './worth-gate';

const HEADLINE_MAX = 140;
const TIER_ORDER: readonly SourceTier[] = ['official', 'established', 'fan', 'unverified'];

/** One greppable line per hold, LLM skip, discard or attach-to-video. Public news text only: headline, hosts, tier, story id. */
export function logExtractOutcome(
  kind: 'held' | 'skipped' | 'discarded' | 'attached_to_video',
  reason: string,
  storyId: string,
  headline: string,
  sources: readonly { url: string; tier: SourceTier }[],
): void {
  const clean = headline.replace(/\s+/g, ' ').trim();
  const shown = clean.length > HEADLINE_MAX ? `${clean.slice(0, HEADLINE_MAX - 1)}…` : clean;
  const hosts = [...new Set(sources.map((source) => hostOf(source.url)).filter((host): host is string => host !== null))];
  const tiers = TIER_ORDER.filter((tier) => sources.some((source) => source.tier === tier));
  console.log(
    `news-worker: ${kind} reason=${reason} story=${storyId} tier=${tiers.join('+') || 'none'} hosts=${hosts.join(',') || 'none'} headline=${JSON.stringify(shown)}`,
  );
}
