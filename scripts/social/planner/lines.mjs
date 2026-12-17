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
  // The words over the first picture of a site cut. `thing` is what that picture shows, in the words of its headline.
  thing: ['justice for {thing}', 'bring back {thing}', 'look closer at {thing}', 'i would steal {thing}', 'defend {thing} with me'],
  enter: ['{era} people, explain yourselves', 'say something bad about {era}', 'your {era} song, go', 'nobody skips {era} here', '{era} is underrated'],
  hero: ['{era} slander ends here', 'still defending {era}', 'the case for {era}', '{era} did not miss', 'we take {era} seriously'],
  name: ['team {era}', 'the case for {era}', '{era} would like a word', 'in this corner: {era}'],
  proof: ['i would steal from these', 'somebody rank these', 'keep just the best', 'you forgot about this', 'zoom in on the details', 'now pick a favorite'],
  open: ['the good part is inside', 'there is a story to this', 'now read the small print', 'it gets better inside', 'the details, though', 'this is why we read'],
  word: ['a harder word next time', 'give me a harder word', 'your word, go', 'every word finds something', 'no word breaks it'],
  era: ['and that is only the start', 'all of it, a whole era', 'now tell me i am wrong', 'the whole era, in order', 'there is more on the page'],
  or: ['{era} against {other}', 'you have to pick: {era} or {other}', 'you can only keep {era} or {other}', 'keep {era} or keep {other}'],
  change: ['now the other side', 'changing sides', 'wait, hear them out', 'the other side speaks'],
  side: ['pick a side', 'this is closer than it looks', 'choose carefully', 'i know where i stand', 'defend your pick'],
  look: ['do not search “{query}”', 'never type “{query}” at night', 'i only typed “{query}”', 'go on, type “{query}”'],
  // Pays off at once: the next picture types the word.
  guess: ['guess what i typed', 'guess the word i typed', 'a word did all of this'],
  theme: ['rank {theme}, i dare you', 'we need to rank {theme}', '{theme}: pick a winner'],
  wins: ['the winner is in here', 'the winner is obvious', 'i would defend them all', 'and there are more'],
  dots: ['somebody mapped her clues', 'every dot is a clue', 'the red string, but tidy', 'this is what clowning built'],
  // The dot tapped here is one that came true (site-cut.mjs `WEBS`).
  follow: ['this dot came true', 'follow the line', 'see where it goes', 'now tap this dot'],
  // Both clues shown here are confirmed ones.
  plants: ['you scrolled past this', 'she hid it right here', 'it was here all along', 'spot it before i do'],
  decode: ['and it came true', 'so it was a clue', 'and this is what it meant', 'told you'],
  lost: ['some of you called it', 'this clue fooled me', 'the next clue is out there', 'i did not see it coming'],
};
for (const [pool, ways] of Object.entries(WAYS)) ways.forEach((words, i) => { LINES[`${pool}-${i}`] = words; });

const spin = (...parts) => [...parts.join('|')].reduce((sum, c) => Math.imul(sum ^ c.codePointAt(0), 16777619) >>> 0, 2166136261);
/** One of `count`, fixed by the piece's `question` number and what it is for. */
export const turnOf = (what, question, count) => (spin(question, what) >>> 8) % count;
/** The frame a piece with this `question` number takes from a pool. The number says it all, so the words of an earlier piece can be worked out again. */
export const wayOf = (pool, question = 0) => `${pool}-${turnOf(pool, question, WAYS[pool].length)}`;
/** How many pools two pieces would say in the same words. */
export const sameWays = (a, b) => Object.keys(WAYS).filter((pool) => wayOf(pool, a) === wayOf(pool, b)).length;

/** A piece of clothing or a look, as a headline names it: "a custom Etro gown". */
const THING = /^(?:(?:a|an|the|her) )?((?:(?!(?:and|for|at|on|in|with|to|from|of|as|that|by|is|are|becomes?|leads?|wears?)\b)[^\s,:;—–“”"]+ ){1,4}?(?:gowns?|dress|corset|suit|bodysuit|jumpsuit|pantsuit|catsuit|minidress|cape|skirt|shorts|boots|bob|braid|ponytail|cardigan|leotard|romper|blazer|jacket))(?![\p{L}-])/iu;
/** The thing a story is about, from the very start of its headline, or null. No figure and nobody's possessive: those would need a record of their own. */
export function thingOf(title) {
  const said = THING.exec(title)?.[1];
  if (!said || /\d|[’']/.test(said) || said.split(' ').length > 4 || said.length > 30) return null;
  // Without an article the capital may be a name's or only the sentence's: "High-waisted shorts" yes, "Jessica Jones shorts" no.
  if (/^(?:an?|the|her) /i.test(title)) return `the ${said}`;
  return /\p{Lu}/u.test(said.slice(1)) ? null : `the ${said[0].toLowerCase()}${said.slice(1)}`;
}

/** What a run through the eras may be about; each is a lens of the site. */
export const THEMES = { 'her looks': 'fashion', 'the re-recordings': 'taylors-version' };

export const fill = (frame, slots = {}) => LINES[frame].replace(/\{(\w+)\}/g, (_all, name) => { if (slots[name] === undefined) throw new Error(`"${frame}" needs ${name}`); return slots[name]; });
/** Arguments for `cut.say`: the finished words and where they come from. */
export const line = (frame, slots = {}) => [fill(frame, slots), { frame, slots }];
