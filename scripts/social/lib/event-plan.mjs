// Big dated events planned in advance (docs/decisions.md 2026-12-18, docs/social/reel-planner.md
// "Event weeks"). Each one does two things, both on mechanisms that already exist:
//
// - **The news slot.** It is handed to Tree as a scheduled event (`uncoveredEvents` in
//   draft-inputs.mjs, the same path as a `SCHEDULED EVENT` line in social/calendar.md, #7012)
//   on the day results exist, so that day's news extra goes to it first.
// - **The round-up.** The planner makes that week's round-up on `roundUpOn`, the day after the
//   ceremony, instead of its Sunday, and opens it on the event's own stories (`eventStory`).
//
// Nothing here is a fact about the outcome. The ceremony's date and the nominations come from a
// stored, cited vault story (`source`); results enter only as stories the vault or the live feed
// store after the ceremony, printed as their headlines are (week.mjs). Before then the event
// adds nothing: no prediction, no "nominated for" claim beyond the stored story.
const at = ({ year, month, day }) => Date.UTC(year, month - 1, day);

export const EVENT_PLAN = [
  {
    id: 'grammys-2027',
    name: '69th Grammy Awards',
    /** The ceremony, Sunday, Los Angeles: the vault story below says "The 69th Grammy Awards air Feb. 7, 2027." */
    on: '2027-02-07',
    /** The UTC day results exist (the show ends after midnight UTC), and the round-up's day. */
    roundUpOn: '2027-02-08',
    /** Where the date and the nominations are stored, with their sources (grammy.com among them). */
    source: { file: 'supabase/seed/content/the-life-of-a-showgirl.mjs', slug: 'showgirl-2027-grammy-nominations' },
    /** The intake issue that sourced the nominations and the date (the SCHEDULED EVENT format needs one). */
    intake: 6921,
    /** A story is the event's when its headline names it. */
    match: /\bGrammys?\b/i,
  },
];

/** Words of an outcome. On the ceremony's own day a story counts only with one of them, so a preview ("how to watch") never opens the round-up. */
const RESULT = /\b(?:wins?|won|winners?|takes? home|awarded|loses|lost|performs?|performed|takes? the stage)\b/i;

/** The event whose round-up is made on `date`, or null. */
export const roundUpEvent = (date) => EVENT_PLAN.find((e) => e.roundUpOn === date) ?? null;

/** True for a stored story of `event` dated from `roundUpOn` up to `date`, or from the ceremony's day with words of an outcome: results, never the nominations, a forecast or a preview. */
export function eventStory(event, story, date) {
  if (!event || !story?.date?.day || typeof story.title !== 'string') return false;
  const when = at(story.date);
  if (!event.match.test(story.title) || when > Date.parse(date)) return false;
  return when >= Date.parse(event.roundUpOn) || (when >= Date.parse(event.on) && RESULT.test(story.title));
}

/** The events as `uncoveredEvents` takes scheduled ones, dated on the day results exist. One the calendar already lists (same intake) is left to the calendar. `planned` marks them for the coverage rule in uncoveredEvents. */
export function scheduledFromPlan(besides = [], plan = EVENT_PLAN) {
  return plan.filter((e) => !besides.some((b) => b.intake === e.intake)).map((e) => ({
    date: e.roundUpOn,
    intake: e.intake,
    headline: `${e.name} ${e.on}: use only vault story ${e.source.slug} (not intake #${e.intake}'s title); results only once stored`.slice(0, 140),
    planned: true,
  }));
}
