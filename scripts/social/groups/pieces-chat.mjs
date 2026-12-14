// Pieces without a story behind them: hellos, plain questions, and the one that names the site.
// ./pieces.mjs has the shape and the rules of writing one.
const plainOnes = (type, why) => ([id, ...opens]) => ({ id, type, why, facts: [], wordings: opens.map((open) => ({ open })) });

/** The first post in a group, and only that one. Each is used once. */
const HELLOS = [
  ['hello-never-skip', "new here 👋 what's the one Taylor song you never skip?"],
  ['hello-favorite-era', "hi, new here! what's everyone's favorite era?"],
  ['hello-made-you-a-fan', 'first post here 👋 which song made you a fan?'],
  ['hello-on-repeat', 'hi everyone, new to the group. what Taylor song do you have on repeat right now?'],
  ['hello-album', "new here so an easy one, what's your favorite Taylor album?"],
  ['hello-bridge', 'hey all, first post here. which bridge do you sing the loudest?'],
  ['hello-underrated', 'new to the group 👋 which Taylor song deserves way more love?'],
];

const QUESTIONS = [
  ['vault-tracks', 'which vault track should have been on the album from the start?', "ok what's the best vault track of all of them?"],
  ['surprise-song', 'you get to pick one surprise song. what is she playing?', 'surprise song on guitar or on piano, which would you want?'],
  ['song-that-grew', 'what song did you always skip and now you love it?', 'is there an album that took you a while to get into?'],
  ['car-songs', 'best Taylor album for a long drive?', 'which Taylor song does the whole car have to sing along to?'],
  ['convert-a-friend', 'you get one song to turn a friend into a swiftie. which one is it?', "what do you play for someone who says they don't like Taylor?"],
  ['winter-album', "Folklore or Evermore for winter? I can't pick", 'what do you listen to when it gets cold? for me it has to be Evermore'],
  ['music-videos', 'which Taylor video do you never get tired of?', 'what song never got a video and really should have?'],
  ['opening-lines', 'which Taylor song has the best opening line?', 'which song gets you from the very first second?'],
  ['tour-looks', 'favorite eras tour outfit?', 'which part of the eras tour show was the best one?'],
];

const SITE = [['site-moments', "what's one Taylor moment that has to be on there?", 'what would you want to find on a site like that?']];

export const CHAT_PIECES = [
  ...HELLOS.map(plainOnes('hello', 'Our first post in this group: say hello and ask something easy.')).map((piece) => ({ ...piece, own: { first: 'our first post' } })),
  ...QUESTIONS.map(plainOnes('question', 'Anyone can answer it, and no answer is wrong.')).map((piece) => ({ ...piece, own: { folklore: 'an album title', evermore: 'an album title' } })),
  ...SITE.map(plainOnes('site', 'It says openly that the site is ours, and asks for ideas.')),
];
