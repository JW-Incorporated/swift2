// Pieces without a story behind them: hellos, plain questions, and the one that names the site.
// ./pieces.mjs has the shape and the rules of writing one.
const TITLE = 'a title of hers, and only an opinion about it';
const OWN = { first: 'our first post', folklore: TITLE, evermore: TITLE, reputation: TITLE, 1989: TITLE, cruel: TITLE, enchanted: TITLE, summer: TITLE, nothing: TITLE, blank: TITLE, space: TITLE };
const plainOnes = (type, why) => ([id, ...opens]) => ({ id, type, why, facts: [], own: OWN, wordings: opens.map((open) => ({ open })) });

/** The first post in a group, and only that one. Each is used once. */
const HELLOS = [
  ['hello-never-skip', "new here 👋 what's the one Taylor song you never skip?"],
  ['hello-your-album', "hi, new to the group. I'm team Folklore, which album is yours?"],
  ['hello-hard-one', "first post here so let's start with a hard one. 1989 or Reputation?"],
  ['hello-favorite-era', 'new here. favorite era?'],
  ['hello-best-bridge', "hey everyone, new to this group so here's an easy one to argue about. what's her best bridge? my pick is Cruel Summer"],
  ['hello-made-you-a-fan', 'hi! first post here, which song made you a fan?'],
  ['hello-underrated', 'new to the group and already have a question, which Taylor song deserves way more love?'],
  ['hello-first-album', 'hi, new here. which Taylor album did you start with?'],
  ['hello-live-song', "new to this group 👋 if she could only play one song live, what should it be? I'd pick Enchanted"],
];

const QUESTIONS = [
  ['vault-tracks', 'which vault track should have been on the album from the start?', "best vault track? I'm going with Nothing New"],
  ['surprise-song', 'you get to pick one surprise song. what is she playing?', 'surprise song on guitar or on piano, which would you want?'],
  ['song-that-grew', 'what song did you use to skip and now you love it?', 'is there an album that took you a while to get into?'],
  ['car-songs', "best Taylor album for a long drive? I'd say 1989 but it's close", 'which Taylor song does the whole car have to sing along to?'],
  ['convert-a-friend', 'you get one song to turn a friend into a swiftie. which one is it?', "what do you play for someone who says they don't like Taylor?"],
  ['winter-album', "Folklore or Evermore for winter? I can't pick", "what's the best album for cold weather? for me it has to be Evermore"],
  ['music-videos', 'which Taylor video do you never get tired of? my pick is Blank Space', 'what song never got a video and really should have?'],
  ['opening-lines', 'which Taylor song has the best opening line?', 'which song gets you from the very first second?'],
  ['tour-looks', 'favorite eras tour outfit?', 'which part of the eras tour show was the best one?'],
];

const SITE = [['site-moments', "what's one Taylor moment that has to be on there?", 'what would you want to find on a site like that?']];

export const CHAT_PIECES = [
  ...HELLOS.map(plainOnes('hello', 'Our first post in this group: say hello and ask something easy.')),
  ...QUESTIONS.map(plainOnes('question', 'Anyone can answer it, and no answer is wrong.')),
  ...SITE.map(plainOnes('site', 'It says openly that the site is ours, and asks for ideas.')),
];
