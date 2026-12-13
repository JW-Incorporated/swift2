// Every word the planner may put on screen that is not a story's own. A line is a frame with slots;
// a slot's value is worked out again from the story by the gate (words-gate.mjs), never taken on trust.
// None of these may hold a fact of its own. Lower case is our voice; a story's words keep their case.
export const LINES = {
  // on this day
  'years-ago': '{years} years ago today',
  'on-this-day': 'on this day in {year}',
  'back-to': 'back to {year}',
  'the-date': '{day}, {year}',
  'were-you-there': 'were you there?',
  'who-remembers': 'who remembers this?',
  'how-old': 'how old were you?',
  'first-listen': 'remember where you were?',
  'feels-like': 'feels like yesterday?',
  // this week
  'this-week': 'this week in Taylor',
  'her-week': 'Taylor’s week, fast',
  'you-missed': 'what did you miss?',
  'n-things': '{count} Taylor stories this week',
  'outlet-says': '{outlet} reports',
  'which-one': 'which one got you?',
  'biggest': 'what was the biggest?',
  // clue file
  'this-was': 'this {thing} was a clue',
  'these-were': 'these {thing} were a clue',
  'she-did': 'then she {thing}',
  'planted': 'planted {plantLabel}',
  'n-days-later': '{days} days later',
  'one-day-later': 'one day later',
  'did-you-catch': 'did you catch it?',
  'would-you': 'would you have caught it?',
  'what-next': 'what else did she plant?',
  'clue-solved': 'clue solved',
  // site cuts
  'era-in': '{era} in {count} stories',
  'era-world': 'step into {era}',
  'your-favorite': 'what’s your favorite?',
  'or': '{era} or {other}?',
  'pick-one': 'you can only keep one',
  'say-it': 'say it in the comments',
  'look-up': 'look up “{query}”',
  'it-remembers': 'the archive remembers',
  'your-word': 'what would you search?',
  'every-year': '{theme}, year by year',
  'which-year': 'which year wins?',
  'one-swipe': 'one swipe',
  'every-look': 'a whole closet',
  'get-lost': 'go get lost',
  'follow-line': 'follow the line',
  'trail-of': '{trail}',
  'how-far': 'how far back does it go?',
  site: 'longlivets.com',
};

export const fill = (frame, slots = {}) => LINES[frame].replace(/\{(\w+)\}/g, (_all, name) => { if (slots[name] === undefined) throw new Error(`"${frame}" needs ${name}`); return slots[name]; });
/** Arguments for `cut.say`: the finished words and where they come from. */
export const line = (frame, slots = {}) => [fill(frame, slots), { frame, slots }];
