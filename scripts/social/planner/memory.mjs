// What the plan remembers of earlier reels. There is no list of our own: an entry is read back from the reel's
// queue item, in social/{queue,posted,failed} or in its draft PR (lib/piece-memory.mjs), and, when only the name
// is left, from the name. What a name cannot say (mood, tune, order, wording) stands in the item, under `madeWith`.
// Node's own modules only: due.mjs asks this before anything is installed.
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { seriesTrack } from '../lib/blank-spaces-series.mjs';
import { DRAFT_PREFIX, draftBranches, draftItem, madeByRuns, readItems, readScheduledItems, runGh } from '../lib/piece-memory.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const DAY_MS = 86_400_000;
const MAX_ID = 80;
export const WORKFLOW = 'social-reel-planner.yml';
/** The artifact of a finished piece is named after it. A rehearsal's has another name and is not remembered. */
export const ARTIFACT = 'reel-made-';
const BRANCH = `${DRAFT_PREFIX}reel-`;
const TAIL = /-\d{4}(?:-\d\d-\d\d)?$/;

/**
 * A piece's name in the form the posting side takes: lower-case words joined by single hyphens, 80 at most. A long
 * one loses words in the middle and never its year, or next year's piece would carry the same name.
 */
export function reelIdOf(id) {
  const whole = id.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (whole.length <= MAX_ID) return whole;
  const tail = TAIL.exec(whole)?.[0] ?? '';
  const head = whole.slice(0, whole.length - tail.length).slice(0, MAX_ID - tail.length + 1);
  return head.slice(0, head.lastIndexOf('-')) + tail;
}
/** The name without its date: what stays the same when a subject comes back. */
export const familyOf = (reelId) => (/^week-/.test(reelId) ? 'week' : reelId.replace(TAIL, ''));
const familyFor = ({ key, date }) => familyOf(reelIdOf(`${key}-${date.slice(0, 4)}`));

/**
 * Days before something may come back. `story` is for a story as one card of many in a site cut; `clueStory` for the
 * picture a clue is told over, `anniversary` for a story that gets a whole piece on its own date. `era` is for the
 * eras a site cut is about, `clueEra` for the era a clue leads to. `week` only keeps one round-up from coming twice.
 */
export const REST_DAYS = Object.freeze({ story: 45, clueStory: 27, anniversary: 14, subject: 56, era: 9, clueEra: 13, week: 5, 'on-this-day': 300, clue: 300, tune: 42, words: 60, sign: 10 });
/** Pieces before something may come back, counted from the newest. */
export const REST_PIECES = Object.freeze({ opening: 2, mood: 2, structure: 1 });

const hashOf = (body) => createHash('sha256').update(body.replace(/\s+/g, ' ').trim()).digest('hex').slice(0, 16);
/** A clue or a dot of the Clue Web among a piece's sources (lib/clue-source.mjs): on screen, and no story of the vault. */
const isWebId = (id) => /^(?:clue|egg)-/.test(id);
const kindOf = (id) => (/^(week|clue|on-this-day)-/.exec(id)?.[1] ?? (/^site-/.test(id) ? 'site-cut' : 'other'));

/** What a queue item carries for the memory, next to what it says anyway. */
export const madeWith = ({ candidate, choice, reel, opening }) => ({
  structure: choice.structure, order: choice.order, opening, mood: choice.mood, track: reel.track,
  feeling: choice.feeling, ask: choice.ask, sign: choice.sign, question: choice.question,
  eras: candidate.clue ? [candidate.clue.payoff.eraId] : (candidate.eras ?? []),
});

/** The entry of a piece that was just planned. */
export const entryOf = ({ candidate, choice, reel, facts, opening, caption }) => ({
  id: reelIdOf(reel.id), date: candidate.date, kind: candidate.kind, counts: true,
  ...madeWith({ candidate, choice, reel, opening }),
  stories: facts.stories.map(({ id }) => id),
  photos: [...new Set(facts.stories.flatMap(({ photos }) => photos.slice(0, 1).map(({ url }) => url)))],
  caption: hashOf(caption.body),
});

/** The entry of a piece from its name alone. A name with a whole day in it gives the day; for the others `date` does. */
export const entryFromId = (id, date, counts = true) => ({ id, date: /\d{4}-\d\d-\d\d$/.exec(id)?.[0] ?? date, kind: kindOf(id), counts, stories: [] });

/** The entry of a queue item or a record of one. */
export const entryFromItem = (item, counts = true) => ({
  ...(seriesTrack(item.reelId) && { track: seriesTrack(item.reelId) }), ...item.madeWith, id: item.reelId, date: item.scheduledAt.slice(0, 10), kind: kindOf(item.reelId), counts,
  stories: (item.sources ?? []).filter((id) => !isWebId(id)), caption: hashOf(item.body ?? ''),
});

/** Every reel there was, oldest first. A refused draft is kept with `counts: false`: it never returns, and takes no place in its week. */
export function recall({ items, branches, made, readDraft, today, scheduled = [] }) {
  const entries = new Map();
  for (const { data } of [...items.queue, ...items.posted, ...items.failed]) if (data.mediaKind === 'reel') entries.set(data.reelId, entryFromItem(data));
  const drafts = branches.filter(({ ref }) => ref.startsWith(BRANCH)).sort((a, b) => (a.state === 'CLOSED') - (b.state === 'CLOSED'));
  for (const { number, ref, state, date } of drafts) {
    // The branch of a second try (formats/history.mjs RETRY_SUFFIX) is the same piece.
    const id = ref.slice(BRANCH.length).replace(/-retry$/, '');
    if (entries.has(id)) continue;
    // Past the longest rest that needs more than the name, the name is enough.
    const item = Date.parse(today) - Date.parse(date) <= 2 * REST_DAYS.words * DAY_MS ? readDraft({ number, id }) : null;
    entries.set(id, item ? entryFromItem(item, state !== 'CLOSED') : entryFromId(id, date, state !== 'CLOSED'));
  }
  for (const { name, date } of made) {
    const id = name.slice(ARTIFACT.length);
    if (!entries.has(id)) entries.set(id, entryFromId(id, date));
  }
  // Last, so that a draft of it, open or closed, speaks for it: a series reel that waits for its draft holds its day.
  for (const { file, data } of scheduled) {
    if (entries.has(data.reelId)) continue;
    // One bad waiting file must never stop the planner; series-drafts.yml is red for it.
    try {
      entries.set(data.reelId, entryFromItem(data));
    } catch (err) {
      console.warn(`::warning::reel planner: ${file ?? data.reelId} in social/scheduled/ cannot be read, left out (${err.message})`);
    }
  }
  const all = [...entries.values()];
  const bad = all.find(({ id, date, stories }) => !id || Number.isNaN(Date.parse(date)) || !Array.isArray(stories));
  if (bad) throw new Error(`an earlier reel cannot be read: ${JSON.stringify(bad).slice(0, 200)}`);
  return all.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** `{ entries, madeToday }`, from the repo and GitHub. Throws when any of it cannot be read. */
export function readMemory({ root = ROOT, today, repo = process.env.GITHUB_REPOSITORY, gh = runGh } = {}) {
  const name = repo || JSON.parse(gh(['repo', 'view', '--json', 'nameWithOwner'])).nameWithOwner;
  const made = madeByRuns({ workflow: WORKFLOW, prefix: ARTIFACT, repo: name, gh });
  const entries = recall({ items: readItems(path.resolve(root)), scheduled: readScheduledItems(path.resolve(root)), branches: draftBranches(gh), made, today, readDraft: (draft) => draftItem({ ...draft, repo: name, gh }) });
  return { entries, madeToday: made.filter(({ date }) => date === today).map(({ name: artifact }) => artifact.slice(ARTIFACT.length)) };
}

/** Questions about the past of a list of entries, seen from `date`. Entries are compared by day, either way round. */
export function memory(entries, date) {
  const near = (days) => entries.filter((e) => Math.abs(Date.parse(e.date) - Date.parse(date)) < days * DAY_MS);
  const recent = [...entries].sort((a, b) => Date.parse(a.date) - Date.parse(b.date)).filter((e) => Date.parse(e.date) <= Date.parse(date));
  const later = [...entries].filter((e) => Date.parse(e.date) > Date.parse(date)).sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  // Days are not filled in order, so a piece is also kept apart from the ones already planned after it.
  const around = (n, of = () => true) => [...recent.filter(of).slice(-n), ...later.filter(of).slice(0, n)];
  const shares = (e, eras) => (e.eras ?? []).some((era) => eras.includes(era));
  return {
    around,
    storyRested: ({ id, photos = [] }, days = REST_DAYS.story) => !near(days).some((e) => e.stories.includes(id) || (photos.length > 0 && e.photos?.includes(photos[0].url))),
    keyRested: (candidate) => !near(REST_DAYS[candidate.kind] ?? REST_DAYS.subject).some((e) => familyOf(e.id) === familyFor(candidate)),
    clueRested: (era) => !near(REST_DAYS.clueEra).some((e) => e.kind === 'clue' && shares(e, [era])),
    erasRested: (eras) => !near(REST_DAYS.era).some((e) => e.kind === 'site-cut' && shares(e, eras)),
    openingRested: (opening) => !around(REST_PIECES.opening).some((e) => e.opening === opening),
    moodRested: (mood) => !around(REST_PIECES.mood).some((e) => e.mood === mood),
    structureRested: (kind, structure) => !around(REST_PIECES.structure, (e) => e.kind === kind).some((e) => e.structure === structure),
    tuneRested: (mood, key, loop) => !near(REST_DAYS.tune).some((e) => e.track?.startsWith(`${mood}.${key}.${loop}.`)),
    wordsRested: (kind, part, index) => !near(REST_DAYS.words).some((e) => e.kind === kind && e[part] === index),
    /** How a caption signs off, whatever the kind. */
    signRested: (sign) => !near(REST_DAYS.sign).some((e) => e.sign === sign),
    /** Pieces between this one and the nearest that plays `mood`, before or after it. 1 is the next one; never used is Infinity. */
    moodGap: (mood) => {
      const plays = (e) => e.mood === mood || Boolean(e.track?.startsWith(`${mood}.`));
      const [before, after] = [[...recent].reverse().findIndex(plays), later.findIndex(plays)];
      return Math.min(before < 0 ? Infinity : before + 1, after < 0 ? Infinity : after + 1);
    },
    /** How long ago, in pieces, something was last used; never used sorts first. */
    lastUse: (test) => recent.findLastIndex(test),
  };
}
