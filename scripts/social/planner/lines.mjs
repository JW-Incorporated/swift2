// Every word the planner may put on screen that is not a story's own. A line is a frame with slots;
// a slot's value is worked out again from the story by the gate (words-gate.mjs), never taken on trust.
// None of these may hold a fact of its own. Lower case is our voice; a story's words keep their case.
export const LINES = {
  // on this day
  'years-ago': '{years} years ago today',
  // this week. The house title of every round-up, word for word as the owner gave it (2026-12-14)
  'week-title': 'Taylor Weekly News Roundup',
  'week-date': 'the week to {until}',
  'outlet-says': '{outlet} reports',
  // clue file
  'n-days-later': '{days} days later',
  'one-day-later': 'one day later',
  // the end of every piece: where we are, and that fans made this (docs/social/guardrails.md)
  site: 'longlivets.com',
  'fan-made': 'made by fans',
};

/** The same thing said in different ways, so two pieces in a row do not share their words. Each is a frame of its own, `<pool>-<n>`. */
const WAYS = {
  // No longer said: a round-up has its title. Kept, because `sameWays` counts the pools, and without it every other piece would be worded anew.
  week: ['this week in Taylor', 'your week in Taylor', 'a week of Taylor'],
  inside: ['the whole story is here', 'there is more inside', 'with dates and sources', 'go read the rest', 'all of it is in here'],
  enter: ['step into {era}', 'take me back to {era}', 'come with me to {era}', 'open up {era}', 'straight into {era}'],
  hero: ['the {era} era', 'all of {era}', 'welcome to {era}', 'back in {era}', '{era}, the whole page'],
  name: ['step into {era}', 'team {era}', 'this is {era}', 'here is {era}'],
  proof: ['it has receipts', 'dates, photos, sources', 'and it keeps going', 'all with sources', 'look at all this', 'bring a blanket'],
  open: ['tap any story', 'get the full story', 'go inside', 'read the whole thing', 'start anywhere', 'pick a story and go'],
  word: ['what would you search?', 'what would you type?', 'try your own word', 'your turn to type', 'which word is yours?'],
  era: ['what’s your favorite?', 'is this your era?', 'what do you miss most?', 'would you go back?', 'where do you start?', 'who is still here?'],
  or: ['{era} or {other}?', 'you have to pick: {era} or {other}?', '{era} against {other}', 'choose: {era} or {other}'],
  change: ['everything changes', 'watch this', 'new colors', 'all of it'],
  side: ['pick a side', 'so, which is it?', 'choose carefully', 'where do you stand?', 'defend your pick'],
  look: ['look up “{query}”', 'type “{query}”', 'search for “{query}”', 'try “{query}”'],
  guess: ['guess the word', 'what do these share?', 'what is the word?'],
  theme: ['{theme}, era by era', '{theme} through the eras', '{theme}, all the way'],
  wins: ['which era wins?', 'where would you stop?', 'which era is yours?', 'whose closet is best?'],
  dots: ['trace every clue', 'every dot is a clue', 'this is the clue map', 'here are the clues'],
  follow: ['follow the line', 'see where it goes', 'from clue to clue', 'now follow a line'],
  plants: ['she plants', 'spot the clue', 'it starts small', 'look closely'],
  decode: ['you decode', 'and there it is', 'and here too', 'now look here'],
  lost: ['go get lost', 'where would you start?', 'bring snacks', 'which clue got you?'],
};
for (const [pool, ways] of Object.entries(WAYS)) ways.forEach((words, i) => { LINES[`${pool}-${i}`] = words; });

const spin = (...parts) => [...parts.join('|')].reduce((sum, c) => Math.imul(sum ^ c.codePointAt(0), 16777619) >>> 0, 2166136261);
/** One of `count`, fixed by the piece's `question` number and what it is for. */
export const turnOf = (what, question, count) => (spin(question, what) >>> 8) % count;
/** The frame a piece with this `question` number takes from a pool. The number says it all, so the words of an earlier piece can be worked out again. */
export const wayOf = (pool, question = 0) => `${pool}-${turnOf(pool, question, WAYS[pool].length)}`;
/** How many pools two pieces would say in the same words. */
export const sameWays = (a, b) => Object.keys(WAYS).filter((pool) => wayOf(pool, a) === wayOf(pool, b)).length;

/** What a run through the eras may be about; each is a lens of the site. */
export const THEMES = { 'her looks': 'fashion', 'the re-recordings': 'taylors-version' };

export const fill = (frame, slots = {}) => LINES[frame].replace(/\{(\w+)\}/g, (_all, name) => { if (slots[name] === undefined) throw new Error(`"${frame}" needs ${name}`); return slots[name]; });
/** Arguments for `cut.say`: the finished words and where they come from. */
export const line = (frame, slots = {}) => [fill(frame, slots), { frame, slots }];
