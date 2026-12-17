// What a reel may be made from: the vault, the live feed and the clue pairs, each with its reason
// for staying out. The rules on topics and doubt are the link engine's (links/stories.mjs); this
// adds what a video needs on top: words that fit, pictures of the moment itself, and interest.
import { CLUSTER_MIN_SIZE } from '../../../packages/experience/src/era-feed-clusters.ts';
import { ERAS } from '../../../packages/experience/src/eras.ts';
import { CLUE_PAIRS } from '../../../supabase/seed/lenses/clue-pairs.mjs';
import { SEED_ROOT, loadTree } from '../../lib/seed-moments.mjs';
import { choosePhoto } from '../links/photos.mjs';
import { liveStory, vaultStory } from '../links/stories.mjs';
import { blockedTopic } from '../links/topics.mjs';
import { loadSongs } from '../links/vocabulary.mjs';
import { mainClause } from './headline.mjs';
import { erasOfSongsIn, loadSongEras } from './song-eras.mjs';
import { clean, loud, phrases, setType, shown } from './words.mjs';

const SITE = 'https://www.longlivets.com';
export const LOOKS = Object.fromEntries(
  ERAS.map(({ id, shortName, theme, image, yearLabel }) => [id, { id, name: shortName, bg: theme.bg, accent: id === 'reputation' || id === 'ttpd' ? '#e6e2d8' : theme.accent, art: SITE + image, yearLabel }]),
);
export const ERA_IDS = ERAS.map(({ id }) => id);
export const lookOf = (eraId) => LOOKS[eraId] ?? LOOKS.tloas;

/** A quoted run this long that is no song title may be a lyric, and nothing here can tell (guardrail 2). */
const LONG_QUOTE = 4;
/** Titles the archive itself keeps in quotes: a name in three stories is a name, not a line from a song. */
const QUOTED = /["“]([^"”]+)["”]/g;
export function namedInQuotes(stories) {
  const seen = new Map();
  for (const { title, lead } of stories) for (const name of new Set([...`${title} ${lead}`.matchAll(QUOTED)].map(([, name]) => plainName(name)))) seen.set(name, (seen.get(name) ?? 0) + 1);
  return [...seen].filter(([, count]) => count >= 3).map(([name]) => name);
}
const plainName = (name) => clean(name).toLowerCase().replace(/[’‘]/g, "'").replace(/[.,!?]+$/, '');

export function maybeLyric(text, songs) {
  const quotes = [...clean(text).matchAll(/["“]([^"”]+)["”]|(?<![\p{L}])['‘]([^'’]{12,})['’](?!\p{L})/gu)].map(([, a, b]) => plainName(a ?? b));
  return quotes.some((quote) => quote.split(/\s+/).length >= LONG_QUOTE && !songs.has(quote));
}

/** A headline as the pieces a viewer reads, or null when one does not fit a phone. */
export function piecesOf(text) {
  try {
    const pieces = phrases(text).map(shown);
    for (const piece of pieces) setType(loud(piece));
    return pieces;
  } catch {
    return null;
  }
}

/** The lead, when it is short enough to be read whole. Never a part of it: half a sentence can say something else. */
function leadPieces({ lead }, songs) {
  const words = lead.split(' ').length;
  if (!lead || words > 19 || words < 4 || /[.!?] \p{Lu}/u.test(lead) || maybeLyric(lead, songs)) return null;
  const pieces = piecesOf(lead);
  return pieces && pieces.length <= 4 ? pieces : null;
}

const WORTH = { release: 20, music: 16, tour: 18, business: 14, video: 16, fashion: 4, sighting: -16, relationship: -30 };
/** Words that mark a story a stranger would care about, and ones that mark an errand. */
const BIG = /\b(?:first|only|record|no\. ?1|number one|history|youngest|surprise|grammys?|tops?|breaks|wins?|nominat\w+|nominees?|nods?|awards?|opens|premieres?|debuts?|announce[sd]?)\b/i;
/** The few names that make anyone look up. */
const HUGE = /\b(?:grammys?|golden globes?|oscars?|no\. ?1|record)\b/i;
const SMALL = /\b(?:shopping|spotted|street style|dinner|steps? out|arriv(?:es|ing) (?:at|with)|stroll|coat|boots|cardigan sells|merch)\b/i;

/** How much a stranger would care, as a number the plan can sort on. */
export function interest(story) {
  let sum = WORTH[story.category] ?? 0;
  sum += { defining: 40, notable: 22 }[story.significance] ?? 0;
  if (story.milestone) sum += 26;
  if (BIG.test(story.title)) sum += 16;
  if (HUGE.test(story.title)) sum += 12;
  if (SMALL.test(story.title)) sum -= 18;
  sum += story.photos.length ? Math.min(3, story.photos.length) * 4 : -10;
  sum -= Math.max(0, story.title.split(' ').length - 11) * 3;
  return sum + (story.leadPieces ? 8 : 0);
}

function forVideo(story, photos, songs) {
  const pieces = story.title ? piecesOf(story.title) : null;
  let hold = story.hold;
  if (!hold && maybeLyric(story.title, songs)) hold = 'the headline quotes a line that may be a lyric';
  if (!hold && !pieces) hold = 'the headline does not fit a phone screen';
  if (!hold && pieces.length > 4) hold = 'the headline is too long to read in a video';
  const full = { ...story, hold, photos, pieces, leadPieces: story.lead ? leadPieces(story, songs) : null };
  return { ...full, interest: interest(full) };
}

/** A logo, a sleeve or a page of text: fine in a card, nothing to see when it fills the screen. */
const FLAT = /(?<!\p{L})(?:logos?|branding|wordmark|posters?|cover art|artwork|graphic|screenshot|infographic|title card|chart|key art|vinyl)(?!\p{L})/iu;

/** Every usable picture of a story, the link engine's choice first; pictures that only stand in are left out. */
function picturesOf(candidates, name) {
  const seen = new Set();
  return candidates
    .map((candidate) => choosePhoto([candidate], name))
    .filter(({ photo, photoCheck }) => photo && !photo.standIn && photoCheck.state !== 'rejected' && !seen.has(photo.url) && seen.add(photo.url))
    .sort((a, b) => (a.photoCheck.state === 'approved' ? 0 : 1) - (b.photoCheck.state === 'approved' ? 0 : 1))
    // The caption says what the picture shows, for the words written under the film (captions/brief.mjs).
    .map(({ photo }) => ({ url: photo.url, credit: creditLine(photo.credit), flat: FLAT.test(`${decodeURIComponent(new URL(photo.url).pathname)} ${photo.caption ?? ''}`), ...(clean(photo.caption) ? { caption: clean(photo.caption) } : {}) }));
}

/** The credit as it is printed under a picture: who took it, without our own notes. */
export const creditLine = (credit) => clean(credit).replace(/\s*\((?:official|via|promotional|theatrical|single)[^)]*\)\s*$/i, '').slice(0, 64) || null;

/** Marks the stories of a day so full that the site folds it into one card: they have no card of their own to film. */
export function markFolded(vault) {
  const dayOf = ({ eraId, date }) => `${eraId} ${date?.year}-${date?.month}-${date?.day}`;
  const days = new Map();
  for (const story of vault) days.set(dayOf(story), (days.get(dayOf(story)) ?? 0) + 1);
  return vault.map((story) => ({ ...story, folded: days.get(dayOf(story)) >= CLUSTER_MIN_SIZE }));
}

const bareTitle = (name) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const ALBUMS = ERAS.flatMap(({ name, shortName }) => [name, shortName]);
/** Whether the title in quotes that a headline begins with is one of her songs (the archive's track lists) or albums, and not somebody else's. */
export function opensOnHers(title, songs) {
  const [, a, b] = /^(?:“([^”]+)”|‘(.+?)’(?!\p{L}))/u.exec(mainClause(title)) ?? [];
  return Boolean(a ?? b) && [...songs, ...ALBUMS].some((name) => bareTitle(name) === bareTitle(a ?? b));
}

export async function loadMaterial({ seedRoot = SEED_ROOT, live = [] } = {}) {
  const [{ moments, ledger }, songs, songEras] = await Promise.all([loadTree(seedRoot), loadSongs(seedRoot), loadSongEras(seedRoot)]);
  const standing = moments.filter(({ id, slug }) => !ledger.gone[slug] && !ledger.gone[id]).map((moment) => ({ moment, story: vaultStory(moment) }));
  const titles = new Set([...songs.map(plainName), ...namedInQuotes(standing.map(({ story }) => story))]);
  const vault = standing
    .map(({ moment, story }) => {
      const row = moment.item.moment ?? {};
      const pictures = [...(row.photos ?? []), { url: moment.item.thumbnailUrl }];
      return {
        ...forVideo(story, picturesOf(pictures, moment.slug), titles),
        opensOnHers: opensOnHers(story.title, songs),
        // Its page shows a picture that only stands in, or one we refuse.
        standIn: pictures.some((picture) => picture.url && picturesOf([picture], moment.slug).length === 0),
        songEras: erasOfSongsIn(story.title, songEras),
      };
    });
  const feed = live.map((item) => forVideo(liveStory(item), picturesOf(item.mediaKind === 'image' ? [{ url: item.imageUrl }] : [], item.id), titles))
    .map((story) => ({ ...story, opensOnHers: opensOnHers(story.title, songs) }));
  const clues = CLUE_PAIRS.map((clue) => ({ ...clue, hold: clueHold(clue) }));
  return { vault: markFolded(vault), live: feed, clues, songs: titles };
}

function clueHold(clue) {
  if (clue.confirmed !== true) return 'a fan theory, not a confirmed clue';
  const topic = blockedTopic({ title: clue.title, lead: `${clue.plant.what} ${clue.payoff.what}`, category: null });
  // The word list calls "appears in the video" a doubt. These pairs are marked confirmed by hand.
  return topic === 'unconfirmed' ? null : topic;
}

/** Stories told twice in the archive (same day, a name in common) count as one: the first by interest stays. */
export function oncePerEvent(stories) {
  const kept = [];
  const names = (s) => new Set(clean(s.title).match(/\p{Lu}[\p{L}’']{2,}/gu) ?? []);
  for (const story of [...stories].sort((a, b) => b.interest - a.interest || (a.id < b.id ? -1 : 1))) {
    const mine = names(story);
    const twin = kept.some((other) => Math.abs(Date.UTC(other.date.year, other.date.month - 1, other.date.day ?? 1) - Date.UTC(story.date.year, story.date.month - 1, story.date.day ?? 1)) <= 2 * 86_400_000 && [...names(other)].some((n) => n !== 'Taylor' && n !== 'Swift' && mine.has(n)));
    if (!twin) kept.push(story);
  }
  return kept;
}
