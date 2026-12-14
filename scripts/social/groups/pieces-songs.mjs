// Pieces about songs and albums. ./pieces.mjs has the shape and the rules of writing one.
const THE_SONG = 'the song this story is about; its text says "it"';

export const SONG_PIECES = [
  {
    id: 'cruel-summer-next', type: 'question', why: 'Everyone has an answer, and no answer is wrong.',
    facts: [
      { story: 'cruel-summer-hits-no-1-four-years-after-it-came-out', quote: 'The fifth-longest wait for a No. 1 in Hot 100 history — four years, one month, three weeks after it debuted at No. 29' },
    ],
    own: { cruel: THE_SONG, summer: THE_SONG, 4: 'four in the quote' },
    wordings: [
      { open: "still can't believe Cruel Summer took 4 years to hit #1. what's the next old song that deserves it?" },
      { open: 'if Cruel Summer can hit #1 four years late then anything can. which album track should be next?' },
    ],
  },
  {
    id: 'all-too-well-versions', type: 'question', why: 'Fans argue about the two versions anyway.',
    facts: [
      { story: 'all-too-well-10-minute-version-becomes-the-longest-song-ever-to-hit-no-1', quote: 'the ten-minute cut bowing at No. 1 on the Hot 100' },
      { story: 'all-too-well-10-minute-version-becomes-the-longest-song-ever-to-hit-no-1', quote: "a restored expansion of the 5:29 song from 2012's Red" },
    ],
    own: { 10: 'ten in the quote', all: THE_SONG, too: THE_SONG, well: THE_SONG },
    wordings: [
      { open: 'be honest, do you play the 10 minute All Too Well or the original?' },
      { open: "the 10 minute All Too Well is a whole movie. is there another song you'd want a 10 minute version of?" },
    ],
  },
  {
    id: 'written-so-fast', type: 'question', why: 'Everyone has a favorite bridge.',
    facts: [
      { story: 'the-getaway-car-bridge-written-in-under-30-seconds-on-camera', quote: 'Taylor wrote and produced Getaway Car with Jack Antonoff, and its bridge came together in under 30 seconds during a studio session she happened to be recording on her phone' },
    ],
    wordings: [
      { open: "the Getaway Car bridge is unreal, and it took her under 30 seconds. is there a better one?" },
      { open: "best bridge she's ever written? I'm going with Getaway Car" },
    ],
  },
  {
    id: 'how-old-when-written', type: 'question', why: 'The debut album gets little love, and the people who do love it like to defend it.',
    facts: [
      { story: 'the-outside-written-at-12', quote: 'She wrote it at 12, not long after picking up her first guitar — one of the very first songs she ever finished' },
    ],
    own: { outside: THE_SONG },
    wordings: [
      { open: "debut doesn't get enough love. which song on it do you still play?" },
      { open: "The Outside is so good for something she wrote at 12. what's the most underrated song on debut?" },
    ],
  },
  {
    id: 'christmas-tree-farm', type: 'question', season: ['12-10', '12-25'], why: 'It is the season, and there are only a few to pick from.',
    facts: [
      { story: 'christmas-tree-farm-single', quote: 'written December 1, vocals recorded December 2, a choir session December 3, out December 6' },
    ],
    own: { tree: THE_SONG, farm: THE_SONG },
    wordings: [
      { open: "ok which Taylor Christmas song is the best one? I'm going with Christmas Tree Farm" },
      { open: "what's the Taylor Christmas song you play the most?" },
    ],
  },
  {
    id: 'dorothea', type: 'question', season: ['12-14', '12-30'], why: 'It is the season for this song, and fans like to argue about these two.',
    facts: [
      { story: 'tis-the-damn-season-overnight', quote: 'Its narrator is Dorothea — the same character whose namesake track sits later on the album — home for the holidays' },
      { story: 'dorothea-the-one-who-stayed', quote: 'this song is sung by the one who stayed' },
      { story: 'dorothea-the-one-who-stayed', quote: 'together the two tracks tell one story from both ends' },
    ],
    wordings: [
      { open: "it's 'tis the damn season season again. do Dorothea and the one who stayed end up together or not?" },
      { open: "'tis the damn season or Dorothea, whose side of the story are you on?" },
    ],
  },
];
