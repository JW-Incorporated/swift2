// Which card comes next. At most one a day, and none when nothing fits: an empty day is fine.
// The choice only ranks what the builder allows; it can loosen nothing.
import { buildPost, isAboutSite, isFirstPost, lastPostDaysAgo, offeredEvent } from './build.mjs';
import { addDays, daysApart, isSaturday } from './days.mjs';
import { usedPosts } from './ledger.mjs';
import { groupReasons, siteReasons, siteRestReasons } from './limits.mjs';
import { inSeason, PIECES, pieceById } from './pieces.mjs';
import { POST_LANGUAGE } from './registry.mjs';

/** A dated piece is worth keeping a group free for, this many days ahead. */
const HOLD_DAYS = 3;

const isDue = (group, day, events, groups) => groupReasons(group, day, events, groups).length === 0 && group.aiText === 'no-rule-found' && group.language === POST_LANGUAGE;
const sameDayNext = (on, day) => {
  const thisYear = `${day.slice(0, 4)}-${on}`;
  return thisYear >= day ? thisYear : `${Number(day.slice(0, 4)) + 1}-${on}`;
};

/** A dated piece comes up in a few days and this is the only group that could take it: wait. */
function keepFree(group, day, { events, groups, pieces }) {
  const used = new Set(usedPosts(events).map(({ pieceId }) => pieceId));
  return pieces.some(({ id, on }) => {
    if (!on || used.has(id)) return false;
    const date = sameDayNext(on, day);
    const ahead = daysApart(day, date);
    const takers = groups.filter((other) => isDue(other, date, events, groups) && !isFirstPost(other, events) && !waitsForSaturday(other, date, events));
    return ahead > 0 && ahead <= HOLD_DAYS && takers.length === 1 && takers[0].id === group.id;
  });
}

/** Promotion is welcome there on Saturdays, so when it is time to name the site again, the next post waits for one. */
const waitsForSaturday = (group, day, events) =>
  group.site === 'saturdays' && !isSaturday(day) && siteRestReasons(group, day, events).length === 0;

/** A dated piece first, then the site when it may be named, then a season. After a post with a fact comes a plain question. */
const rank = (piece, last) => (piece.on ? 100 : 0) + (isAboutSite(piece) ? 60 : 0) + (piece.season ? 20 : 0) - (piece.facts.length && last?.facts.length ? 30 : 0);

/** `{ post, refused, due }` for one day: the best post any group may have, or null, the reasons, and the groups that could have had one. */
export function pickCard({ day, now, events, stories, groups, pieces = PIECES }) {
  const refused = [];
  const due = [];
  const world = { events, groups, pieces };
  const order = [...groups].sort((a, b) => lastPostDaysAgo(b, day, events) - lastPostDaysAgo(a, day, events) || 0);
  for (const group of order) {
    const against = groupReasons(group, day, events, groups);
    if (against.length) { refused.push({ group: group.id, reasons: against }); continue; }
    if (waitsForSaturday(group, day, events)) { refused.push({ group: group.id, reasons: ['waits for Saturday'] }); continue; }
    if (keepFree(group, day, world)) { refused.push({ group: group.id, reasons: ['kept free for a dated piece'] }); continue; }
    if (isDue(group, day, events, groups)) due.push(group.id);
    const site = siteReasons(group, day, events, now).length === 0;
    const last = pieceById(usedPosts(events).at(-1)?.pieceId, pieces);
    const ranked = pieces
      .filter((piece) => inSeason(piece, day))
      .map((piece) => ({ piece, score: rank(piece, last) }))
      .sort((a, b) => b.score - a.score);
    for (const { piece } of ranked) {
      for (const wording of piece.wordings.keys()) {
        const { post, reasons } = buildPost({ group, groups, piece, wording, day, now, events, stories, site: site && isAboutSite(piece) });
        if (post) return { post, refused, due };
        refused.push({ group: group.id, piece: piece.id, reasons });
      }
    }
  }
  return { post: null, refused, due };
}

/** A plan for `days` days that assumes every card is posted. It writes nothing and offers nothing. */
export function planDays({ from, days, events = [], ...rest }) {
  const past = [...events];
  return Array.from({ length: days }, (_, index) => {
    const day = addDays(from, index);
    const now = Date.parse(`${day}T17:00:00Z`);
    const { post, refused } = pickCard({ day, now, events: past, ...rest });
    if (post) past.push(offeredEvent(post, new Date(now).toISOString()));
    return { day, post, refused };
  });
}
