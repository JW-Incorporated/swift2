// One shape for the two kinds of story the link engine reads, live items and vault stories, and
// the reasons a story may not be used. A held story still counts when the engine says "the
// first one in our archive": a reader can see it on the site.
import { isRefusedCreditLine, isRefusedImageUrl, isRefusedSource } from '../../../packages/shared/src/refused-outlets.ts';
import { loadTree } from '../../lib/seed-moments.mjs';
import { blockedTopic } from './topics.mjs';
import { plain } from './text.mjs';

const UNCONFIRMED = new Set(['plausible', 'speculative', 'unconfirmed', 'rumor', 'debunked', 'disputed', 'fan_theory']);
const isHttps = (url) => typeof url === 'string' && url.startsWith('https://');

/** Our own credits say when a picture is of another night: "archival, era context; not the Paisley tour". */
const STAND_IN = /\b(?:era context|archival|file photo|representative|stand-?in|not (?:the|from|at)\b)/i;

/** The first photo a post could use: ours to show, not supplied by or credited to a refused outlet. */
function usablePhoto(candidates) {
  const photo = candidates.find(({ url, credit }) => isHttps(url) && !isRefusedImageUrl(url) && !isRefusedCreditLine(credit));
  if (!photo) return null;
  const { url, credit = null, caption = null } = photo;
  return { url, credit, caption, standIn: STAND_IN.test(`${credit} ${caption}`) };
}

function holdReason(story, { confidence, sources, coveredBy }) {
  if (!story.date) return 'no usable date';
  if (coveredBy) return `told by another story (${coveredBy})`;
  if (UNCONFIRMED.has(confidence)) return `unconfirmed (${confidence})`;
  if (sources.length === 0) return 'no source';
  if (sources.every((source) => isRefusedSource(source))) return 'only refused outlets as sources';
  return blockedTopic(story);
}

export function vaultStory({ id, slug, eraId, item }) {
  const { moment = {} } = item;
  const story = {
    kind: 'vault',
    id,
    slug,
    eraId,
    title: plain(item.title),
    lead: plain(item.snippet),
    body: plain(moment.context),
    category: item.category ?? null,
    significance: item.significance ?? 'routine',
    milestone: Boolean(item.milestone),
    date: item.year && item.month ? { year: item.year, month: item.month, day: item.day ?? null } : null,
    names: [],
    relatedIds: (item.relatedIds ?? []).map((name) => String(name).replace(/^moment:/, '')),
    threadIds: item.threadIds ?? [],
    photo: usablePhoto([...(moment.photos ?? []), { url: item.thumbnailUrl }]),
  };
  const sources = (moment.sources ?? []).map(({ outlet, url }) => ({ name: outlet, url }));
  return { ...story, hold: holdReason(story, { confidence: item.confidence, sources, coveredBy: item.coveredBy }) };
}

export function liveStory(item) {
  const [year, month, day] = String(item.observedOn ?? '').split('-').map(Number);
  const story = {
    kind: 'live',
    id: item.id,
    slug: null,
    eraId: item.eraId ?? null,
    title: plain(item.headline),
    lead: plain(item.summary),
    body: plain(item.detail),
    category: item.category ?? null,
    significance: 'routine',
    milestone: false,
    date: year && month && day ? { year, month, day } : null,
    names: item.entities ?? [],
    relatedIds: [],
    threadIds: [],
    photo: usablePhoto(item.mediaKind === 'image' ? [{ url: item.imageUrl }] : []),
  };
  const hold = item.redlineOk === true && !item.retractedAt && !item.mergedInto ? null : 'withdrawn or not cleared';
  const confidence = item.status === 'rumor' || item.status === 'debunked' ? item.status : item.confidence;
  return { ...story, hold: hold ?? holdReason(story, { confidence, sources: item.sources ?? [] }) };
}

/** Every vault story that is still on the site, with the names it goes by. Withdrawn ones have left the seed; the ledger check covers a row that came back by mistake. */
export async function loadArchive(seedRoot) {
  const { moments, ledger } = await loadTree(seedRoot);
  return moments.filter(({ id, slug }) => !ledger.gone[slug] && !ledger.gone[id]).map(vaultStory);
}
