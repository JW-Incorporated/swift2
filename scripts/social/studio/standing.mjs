// Whether the archive's record of a story lets a reel show it as fact.
import {
  isEstablishedDomain,
  isEstablishedName,
  isOfficialDomain,
} from '../../lib/reputable-sources.mjs';

const CONFIRMED = new Set(['official', 'confirmed_interview']);
const OPEN_RUMOR = new Set(['unconfirmed', 'partially_confirmed']);

const trusted = ({ url, name }) =>
  isOfficialDomain(url) || isEstablishedDomain(url) || isEstablishedName(name);

/**
 * Why a story may not be shown as fact, or null. A stated confidence decides. Most of the archive
 * states none; there only an official or established source on the repo's own list counts as settled.
 */
export function unsettled(story, { wholePage = false } = {}) {
  if (!story) return 'is not in the archive';
  if (story.confidence !== undefined && !CONFIRMED.has(story.confidence))
    return `is marked ${JSON.stringify(story.confidence)}, not confirmed`;
  if (story.confidence === undefined && !(story.sources ?? []).some(trusted))
    return 'has no stated status and no official or established source';
  if (wholePage && (story.rumors ?? []).some(({ status }) => OPEN_RUMOR.has(status)))
    return 'has an open rumor on its page';
  return null;
}
