// The caption of a carousel: a feeling, what it is about, one story of it by name, a question, now and then who we
// are, the tags. Only a headline copied from one of its own stories says a fact; the fixed lines hold no name,
// number or big claim ("first", "best", "ever"), so nothing here can be untrue.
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
  'i was going to bed. then i opened the archive.',
  'making this instead of answering my emails',
  'swipe slowly, i worked hard on the order',
  'send this to the friend who knows all the dates',
  'not me getting emotional over a timeline again',
  'some people collect stamps, we do this 💌',
  'brought snacks and a slideshow',
  'a bedtime story, but for us',
  'the kind of homework i would do for free',
  'found my old notes app and it was all this',
  'class is in session and it is this again 📎',
  'it is giving scrapbook and i am not sorry',
];
/** `{t}` is the headline of one of the stories. */
const NAMED = [
  '“{t}” and i am on the floor again',
  'stay for “{t}”, i will wait here',
  '“{t}” is my slide, hands off',
  'i still think about “{t}” more than is normal',
  'if you swipe to just one, make it “{t}”',
  'we do not talk enough about “{t}”',
  'my comfort slide: “{t}”',
  '“{t}” lives in my head and pays no rent',
  'yes, “{t}” is in here, i would not do that to you',
  'came for the pictures, stayed for “{t}”',
];
const ASKS = [
  'which one takes you right back?', 'which one were you there for?', 'what did i leave out?', 'which slide is yours?', 'which one do you still think about?',
  'who were you when this happened?', 'which one would you go back to for a day?', 'which one did you find out about just now?', 'who are you sending this to?', 'which one still makes you scream?',
];
const SITE = ['the stories, with their sources, are at longlivets.com', null, 'fans built the archive these come from: longlivets.com', null, 'the long versions are at longlivets.com', null];
const TAGS = ['#taylorswift #swifties', '#swiftie #taylorswift', '#taylorswift', '#swifties #taylorswift'];
export const VARIANTS = FEELINGS.length * ASKS.length * NAMED.length;

/** A headline that reads well inside a sentence: short, no dash, its own quotes made single. No possessive: the fact gate takes "YouTube's" for another name than "YouTube". */
const named = (stories) => {
  const short = stories.map((s) => s.title).filter((t) => t.length <= 75 && !/[—–]|['’]s?(?=\s|$)/.test(t));
  return (short.length ? short : stories.map((s) => s.title)).map((t) => t.replace(/["“”]([^"“”]+)["“”]/g, '‘$1’'));
};

/** Caption number `n` for a theme with these stories. Neighbouring numbers differ in every part. */
export function captionOf({ lines }, stories, n) {
  const turn = Math.floor(n / FEELINGS.length);
  const titles = named(stories);
  return [
    FEELINGS[n % FEELINGS.length], lines[(n + turn) % lines.length], NAMED[(n + turn) % NAMED.length].replace('{t}', () => titles[(n + turn) % titles.length]),
    ASKS[(n + 3 * turn) % ASKS.length], SITE[(n + turn) % SITE.length], TAGS[n % TAGS.length],
  ].filter(Boolean).join('\n\n');
}

/** `count` captions from number `n` on that repeat no feeling and no line of the `earlier` ones; the tags and who we are may return. */
export function freshCaptions(theme, stories, n, count, earlier = []) {
  const used = new Set(earlier.flatMap((body) => body.split('\n\n')).filter((line) => FEELINGS.includes(line) || theme.lines.includes(line) || line.includes('“')));
  const all = Array.from({ length: VARIANTS }, (_, i) => captionOf(theme, stories, (n + i) % VARIANTS));
  const fresh = all.filter((body) => !body.split('\n\n').some((line) => used.has(line)));
  return (fresh.length >= count ? fresh : all).slice(0, count);
}
