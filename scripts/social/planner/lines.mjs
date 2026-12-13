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
  'outlet-says': '{outlet} reports',
  'which-one': 'what made you scream?',
  'biggest': 'what was the biggest?',
  // clue file
  'this-was': 'the {thing} was a clue',
  'these-were': 'the {thing} were a clue',
  'she-did': 'then she {thing}',
  'planted': 'planted {plantLabel}',
  'n-days-later': '{days} days later',
  'one-day-later': 'one day later',
  'did-you-catch': 'did you catch it?',
  'would-you': 'would you have caught it?',
  'what-next': 'what else did she plant?',
  'clue-solved': 'clue solved',
  // site cuts
  'era-world': 'step into {era}',
  'her-era': 'the {era} era',
  'or': '{era} or {other}?',
  'pick-side': 'pick a side',
  'all-changes': 'everything changes',
  'scroll-era': 'scroll the whole era',
  'tap-any': 'tap any story',
  'receipts': 'it has receipts',
  'look-up': 'look up “{query}”',
  'your-word': 'what would you search?',
  'era-by-era': '{theme}, era by era',
  'which-wins': 'which era wins?',
  'every-clue': 'trace every clue',
  'follow-line': 'follow the line',
  'how-far': 'how far back does it go?',
  'get-lost': 'go get lost',
  'your-favorite': 'what’s your favorite?',
  site: 'longlivets.com',
};

/** What a run through the eras may be about; each is a lens of the site. */
export const THEMES = { 'her looks': 'fashion', 'the re-recordings': 'taylors-version', 'the Easter eggs': 'easter-eggs' };

export const fill = (frame, slots = {}) => LINES[frame].replace(/\{(\w+)\}/g, (_all, name) => { if (slots[name] === undefined) throw new Error(`"${frame}" needs ${name}`); return slots[name]; });
/** Arguments for `cut.say`: the finished words and where they come from. */
export const line = (frame, slots = {}) => [fill(frame, slots), { frame, slots }];
