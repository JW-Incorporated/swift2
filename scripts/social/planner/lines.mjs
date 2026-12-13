// Every word the planner may put on screen that is not a story's own. A line is a frame with slots;
// a slot's value is worked out again from the story by the gate (words-gate.mjs), never taken on trust.
// None of these may hold a fact of its own. Lower case is our voice; a story's words keep their case.
export const LINES = {
  // on this day
  'years-ago': '{years} years ago today',
  // this week
  'this-week': 'this week in Taylor',
  'and-this': 'and this',
  'then-this': 'then this',
  'also-this': 'this too',
  'outlet-says': '{outlet} reports',
  'which-one': 'what made you scream?',
  'biggest': 'what was the biggest?',
  // clue file
  'n-days-later': '{days} days later',
  'one-day-later': 'one day later',
  // site cuts
  'era-world': 'step into {era}',
  'her-era': 'the {era} era',
  'or': '{era} or {other}?',
  'pick-side': 'pick a side',
  'all-changes': 'everything changes',
  'tap-any': 'tap any story',
  'full-story': 'get the full story',
  'step-inside': 'go inside',
  'receipts': 'it has receipts',
  'dates-sources': 'dates, photos, sources',
  'keeps-going': 'and it keeps going',
  'look-up': 'look up “{query}”',
  'your-word': 'what would you search?',
  'you-type': 'what would you type?',
  'try-yours': 'try your own word',
  'era-by-era': '{theme}, era by era',
  'which-wins': 'which era wins?',
  'every-clue': 'trace every clue',
  'she-plants': 'she plants',
  'you-decode': 'you decode',
  'follow-line': 'follow the line',
  'get-lost': 'go get lost',
  'your-favorite': 'what’s your favorite?',
  'your-era': 'is this your era?',
  'miss-most': 'what do you miss most?',
  site: 'longlivets.com',
};

/** What a run through the eras may be about; each is a lens of the site. */
export const THEMES = { 'her looks': 'fashion', 'the re-recordings': 'taylors-version' };

export const fill = (frame, slots = {}) => LINES[frame].replace(/\{(\w+)\}/g, (_all, name) => { if (slots[name] === undefined) throw new Error(`"${frame}" needs ${name}`); return slots[name]; });
/** Arguments for `cut.say`: the finished words and where they come from. */
export const line = (frame, slots = {}) => [fill(frame, slots), { frame, slots }];
