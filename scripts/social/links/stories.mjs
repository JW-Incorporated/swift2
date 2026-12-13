// One shape for the two kinds of story the link engine reads, live items and vault stories, and
// the reasons a story may not be used. A held story still counts when the engine says "the
// first one in our archive": a reader can see it on the site.
import { creditsRefusedOutlet, isRefusedSource, withoutRefusedFacts } from '../../../packages/shared/src/refused-outlets.ts';
import { loadTree } from '../../lib/seed-moments.mjs';
import { choosePhoto } from './photos.mjs';
import { blockedTopic, looksAhead } from './topics.mjs';
import { plain } from './text.mjs';

/**
 * What may be told as fact. A vault row leaves `confidence` out when the story is a confirmed fact
 * (scripts/sync-longlive-content.mjs `confidenceFrom`); any other word there must be on this list.
 */
const VAULT_CONFIRMED = new Set(['official', 'confirmed_interview']);
const LIVE_CLASSES = { confirmed: new Set(['official', 'confirmed_interview', 'reputable_reporting']), reported: new Set(['reputable_reporting']) };

const vaultDoubt = (confidence) => (confidence == null || VAULT_CONFIRMED.has(confidence) ? null : `unconfirmed (${confidence})`);

function liveDoubt({ status, confidence, headline }, outlet) {
  if (plain(headline).endsWith('?')) return 'unconfirmed (the headline is a question)';
  if (!Object.hasOwn(LIVE_CLASSES, status ?? '')) return `unconfirmed (status ${status ?? 'missing'})`;
  if (!LIVE_CLASSES[status].has(confidence)) return `unconfirmed (confidence ${confidence ?? 'missing'})`;
  return status === 'reported' && !outlet ? 'reported by no established outlet we can name' : null;
}

function holdReason(story, { doubt, sources, coveredBy, photoText }) {
  if (!story.title) return 'no headline';
  if (!story.date) return 'no usable date';
  if (coveredBy) return `told by another story (${coveredBy})`;
  if (doubt) return doubt;
  if (sources.length === 0) return 'no source';
  if (sources.every((source) => isRefusedSource(source))) return 'only refused outlets as sources';
  if (creditsRefusedOutlet(story.title) || creditsRefusedOutlet(story.lead)) return 'rests on a refused outlet';
  if (looksAhead(story.title, story.date)) return 'the headline looks ahead, so it may be out of date';
  return blockedTopic({ ...story, photoText });
}

export function vaultStory({ id, slug, eraId, item }, looks) {
  const { moment = {} } = item;
  const photos = moment.photos ?? [];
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
    outlet: null,
    ...choosePhoto([...photos, { url: item.thumbnailUrl }], slug, looks),
  };
  const sources = (moment.sources ?? []).map(({ outlet, url }) => ({ name: outlet, url }));
  const photoText = [story.photo?.credit, story.photo?.caption].filter(Boolean).join(' ');
  return { ...story, hold: holdReason(story, { doubt: vaultDoubt(item.confidence ?? moment.confidence), sources, coveredBy: item.coveredBy, photoText }) };
}

const nameKey = (name) => plain(name).toLowerCase().replace(/^the /, '');
const words = (text) => new Set(plain(text).toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []);

/** The outlet to name for a reported headline: an established source, the one whose fact says most of what the headline says. */
function outletFor({ headline, sources = [], facts = [] }) {
  const established = sources.filter((source) => source.tier === 'established' && source.name && !isRefusedSource(source));
  const said = words(headline);
  const shared = ({ claim }) => [...words(claim)].filter((word) => said.has(word)).length;
  const byFact = withoutRefusedFacts(facts)
    .sort((a, b) => shared(b) - shared(a))
    .map(({ attribution }) => established.find(({ name }) => nameKey(name) === nameKey(attribution)))
    .find(Boolean);
  return (byFact ?? established[0])?.name ?? null;
}

export function liveStory(item, looks) {
  const [year, month, day] = String(item.observedOn ?? '').split('-').map(Number);
  const outlet = outletFor(item);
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
    outlet: item.status === 'reported' ? outlet : null,
    ...choosePhoto(item.mediaKind === 'image' ? [{ url: item.imageUrl }] : [], item.id, looks),
  };
  const withdrawn = item.redlineOk === true && !item.retractedAt && !item.mergedInto ? null : 'withdrawn or not cleared';
  const doubt = liveDoubt(item, outlet) ?? (creditsRefusedOutlet(item.detail) ? 'rests on a refused outlet' : null);
  return { ...story, hold: withdrawn ?? holdReason(story, { doubt, sources: item.sources ?? [] }) };
}

/** Every vault story that is still on the site, with the names it goes by. Withdrawn ones have left the seed; the ledger check covers a row that came back by mistake. */
export async function loadArchive(seedRoot, looks, read) {
  const { moments, ledger } = await loadTree(seedRoot, read);
  return moments.filter(({ id, slug }) => !ledger.gone[slug] && !ledger.gone[id]).map((moment) => vaultStory(moment, looks));
}
