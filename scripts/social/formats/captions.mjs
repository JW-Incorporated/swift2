// The caption of a carousel: a feeling, what it is about, one story of it by name, a question, now and then who we
// are, the tags. Only a short headline, or a thing, copied from one of its own stories says a fact; the fixed lines hold no name,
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
  'it is giving scrapbook and i am not sorry',
];
/** `{t}` is the short headline of one of the stories, in quotes, or a thing from a long one. */
const NAMED = [
  '{t} and i am on the floor again', 'stay for {t}, i will wait here', 'my slide is {t}, hands off', 'i still think about {t} more than is normal', 'if you swipe to just one, make it {t}',
  'we do not talk enough about {t}', 'my comfort slide: {t}', 'still in my head: {t}', 'please do not rush past {t}', 'came for the pictures, stayed for {t}',
];
/** A headline longer than this is a newspaper in the middle of a sentence. */
export const QUOTE_MAX = 45;
/** What to call a story with a longer one: the words as they stand in its headline. */
const THINGS = [
  'Super Saturday Night', 'Gillette Stadium', 'Madison Square Garden', 'Times Square', 'Sabrina Carpenter',
  ...['nights in Tokyo', 'European leg', 'Rolling Stones record', 'single-day record', 'surprise debut', 'entire holiday season', 'top of the Hot 100', 'Horizon Award', 'Global Icon award', 'dove-grey J. Mendel gown', 'crop-top pantsuit', 'magenta maxi skirt',
    'blunt bob', 'shimmering green Julien Macdonald gown', 'sparkling green Gucci gown', 'star-scattered Roberto Cavalli look', 'gold buttons', 'Heidi braid', 'lace gown', 'side ponytail', 'tartan Dior corset', 'pink-toned Versace bodysuit', 'gold fringe', 'reputation catsuit',
    'princess gown', 'purple Alberta Ferretti dress', 'magenta Jessica Jones gown', 'Look What You Made Me Do video', 'Style video', 'Out of the Woods video', '22 video', 'End Game video', 'squad runway', 'Grand Ole Opry House', 'countdown gala', 'Wembley nights', 'nights at Wembley',
    'O2 Arena show', 'college football broadcast', 'Google+ Hangout', 'victory lap', 'million-copy opening week', 'half-million album weeks', 'rest of the chart', 'million copies', 'vinyl LPs', 'prosthetic transformation', 'costumes for the Red Tour', 'snake bodysuit', 'showgirl portraits',
    'crystal bodysuit', 'burlesque scene', 'Apple Music exclusive', 'Stadium Tour film', 'Official Release Party', 'Vancouver closer', 'Eras Tour film'].map((thing) => `the ${thing}`),
];
const ASKS = [
  'which one takes you right back?', 'which one were you there for?', 'what did i leave out?', 'which slide is yours?', 'which one do you still think about?',
  'who were you when this happened?', 'which one would you go back to for a day?', 'which one did you find out about just now?', 'who are you sending this to?', 'which one still makes you scream?',
];
const SITE = ['the stories, with their sources, are at longlivets.com', null, 'fans built the archive these come from: longlivets.com', null, 'the long versions are at longlivets.com', null];
const TAGS = ['#taylorswift #swifties', '#swiftie #taylorswift', '#taylorswift', '#swifties #taylorswift'];
export const VARIANTS = FEELINGS.length * ASKS.length * NAMED.length;

/**
 * What a caption can call these stories. A headline is quoted when it is short and has no dash, its own quotes made
 * single. And no possessive: the fact gate takes "YouTube's" for another name than "YouTube".
 */
export const namesOf = (stories) => stories.flatMap(({ title }) => {
  if (title.length <= QUOTE_MAX && !/[—–]|['’]s?(?=\s|$)/.test(title)) return [`“${title.replace(/["“”]([^"“”]+)["“”]/g, '‘$1’')}”`];
  return THINGS.filter((thing) => title.includes(thing.replace(/^the /, ''))).slice(0, 1);
});

/** Caption number `n` for a theme with these stories. Neighbouring numbers differ in every part. */
export function captionOf({ lines }, stories, n, names = namesOf(stories)) {
  const turn = Math.floor(n / FEELINGS.length);
  return [
    FEELINGS[n % FEELINGS.length], lines[(n + turn) % lines.length], NAMED[(n + turn) % NAMED.length].replace('{t}', () => names[(n + turn) % names.length]),
    ASKS[(n + 3 * turn) % ASKS.length], SITE[(n + turn) % SITE.length], TAGS[n % TAGS.length],
  ].filter(Boolean).join('\n\n');
}

/** `count` captions from number `n` on that repeat no feeling and no line of the `earlier` ones; the tags and who we are may return. */
export function freshCaptions(theme, stories, n, count, earlier = []) {
  const used = new Set(earlier.flatMap((body) => body.split('\n\n')).filter((line) => ![...ASKS, ...SITE, ...TAGS].includes(line)));
  const names = namesOf(stories);
  const all = Array.from({ length: VARIANTS }, (_, i) => captionOf(theme, stories, (n + i) % VARIANTS, names));
  const fresh = all.filter((body) => !body.split('\n\n').some((line) => used.has(line)));
  return (fresh.length >= count ? fresh : all).slice(0, count);
}
