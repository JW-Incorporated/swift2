// The caption of a carousel: a feeling, what it is about, a question, now and then who we are, the tags.
// Fixed lines only, without a name, number or big claim ("first", "best", "ever"), so nothing here can be untrue.
const FEELINGS = [
  'lost a whole evening in the archive and came back with this 🥹',
  'get comfortable, we are going way back ✨',
  'i made a thing for people who cry at old clips',
  'cozy blanket, warm drink, this',
  'putting this here for the people who read the dates too',
  'my camera roll is just this, over and over 😭',
  'somebody hold my hand while we go back',
  'a little museum tour, no ticket needed 🧡',
  'i keep coming back to these and i regret nothing',
  'for whoever needs a soft place to land today',
  'the rabbit hole had wallpaper so i moved in',
  'tell me your heart did not do a little flip',
];
const ASKS = ['which one takes you right back?', 'which one were you there for?', 'what did i leave out?', 'which slide is yours?', 'which one do you still think about?'];
const SITE = ['the stories, with their sources, are at longlivets.com', null, 'fans built the archive these come from: longlivets.com', null, 'the long versions are at longlivets.com', null];
const TAGS = ['#taylorswift #swifties', '#swiftie #taylorswift', '#taylorswift', '#swifties #taylorswift'];
export const VARIANTS = FEELINGS.length * ASKS.length * SITE.length;

/** Caption number `n` of a theme. Neighbouring numbers differ in every part. */
export const captionOf = ({ line }, n) =>
  [FEELINGS[n % FEELINGS.length], line, ASKS[n % ASKS.length], SITE[(n + Math.floor(n / FEELINGS.length)) % SITE.length], TAGS[n % TAGS.length]].filter(Boolean).join('\n\n');
