// What is said in each clue file, written by hand: a hook, the story, the payoff. A clue that is not
// here is not made. `[words, field, quote, view]`: the quote is the run of the clue's own text that the
// words stand on (written.mjs checks it), the view is what is seen (views.mjs). 'gap' is the line
// "N days later", counted by the code. `seal` is the hash of what was read when this was written;
// when the source changes, the script is out of use until someone reads it again.
// `told` is the story in the caption, as a fan would say it.
const ME = 'vault-reputation-seven-pastel-outfit-changes-in-the-me-video';
const SHOWGIRL = 'vault-tloas-the-showgirl-portraits-mert-and-marcus-rhinestones-and-an-op';
/** In the ME! picture: her, then the dress and the whole scene. */
const HER = { at: [0.56, 0.2], from: 2.3, to: 1.6 };
const DRESS = { at: [0.5, 0.75], from: 1.5, to: 1.05 };
/** In the first Showgirl portrait: her among the feathers, then all of it. */
const STAR = { at: [0.42, 0.38], from: 2.8, to: 1.7 };
const STAGE = { at: [0.42, 0.38], from: 1.5, to: 1.02 };
const ORANGE = 'vault-tloas-all-12-tracks-debut-as-the-hot-100s-entire-top-12';

export const CLUE_SCRIPTS = {
  'clue-seven-palm-trees': {
    seal: '679c98e30e9c', stories: [ME], thing: { kind: 'palms', count: 7 }, ask: 'count the trees again',
    told: 'seven palm trees, fans said album number seven, and she confirmed the clue later.',
    lines: [
      ['count the *palm trees*', 'plant', 'seven palm trees', 'thing'],
      ['she posted *seven*', 'plant', 'posted an Instagram photo of seven palm trees', 'near'],
      ['her next album: *number seven*', 'plant', 'her upcoming seventh studio album', 'tile'],
      ['then came *ME!*', 'payoff', 'The Lover rollout began with “ME!,”', ['close', HER]],
      ['she *confirmed* it later', 'payoff', 'Taylor later confirmed the palm-tree post', 'payoff'],
    ],
  },
  'clue-lover-neon-sign': {
    seal: 'e0a2ddcae7a7', stories: [ME], thing: { kind: 'neon', label: 'Lover' }, ask: 'look at the sign behind her',
    told: 'the album title was glowing on a sign in the ME! video, and she told us it was hidden in there.',
    lines: [
      ['the title was *right there*', 'plant', 'the word “Lover” glowing in neon', 'thing'],
      ['in the *ME!* video', 'plant', 'The “ME!” video featured the word “Lover”', ['close', HER]],
      ['she *said* it was hidden', 'plant', 'Taylor said the album title was hidden somewhere in the video', ['close', DRESS]],
      ['gap', 'tile'],
      ['the album: *Lover*', 'payoff', 'her seventh album would be titled Lover', 'payoff'],
    ],
  },
  'clue-orange-door-showgirl': {
    seal: '1cbef8e7f75b', stories: [ORANGE], thing: { kind: 'door' }, ask: 'watch which door she takes',
    told: 'she left the last show through an orange door, and the next era came in orange.',
    lines: [
      ['she left through *a door*', 'plant', 'Taylor exited through an orange door', 'thing'],
      ['not the *usual* lift', 'plant', 'instead of the usual lift', 'near'],
      ['fans saw it *immediately*', 'plant', 'a change fans flagged immediately', 'plant'],
      ['gap', ['close', { from: 2.4, to: 1.5 }]],
      ['the new era was *orange*', 'payoff', 'a strongly orange visual identity', ['close', { from: 1.3, to: 1.02 }]],
    ],
  },
  'clue-1989-elevator-eighteen': {
    seal: '0da983b1ee71', stories: [], thing: { kind: 'button', label: '18' }, ask: 'watch the button she keeps pressing',
    told: 'a button marked 18, pressed over and over. on August 18 she announced 1989.',
    lines: [
      ['the button says *18*', 'plant', 'an elevator button marked 18', 'thing'],
      ['pressed *again* and again', 'plant', 'being pressed repeatedly', 'near'],
      ['her *first clue*', 'plant', 'what she called her “first clue”', 'plant'],
      ['then came *August 18*', 'payoff', 'On August 18', 'gap'],
      ['she announced *1989*', 'payoff', 'she announced 1989', 'tile'],
    ],
  },
  'clue-iheartradio-butterfly-stilettos': {
    seal: 'df3575f3f9a3', stories: [ME], thing: { kind: 'butterflies' }, ask: 'look down at her shoes',
    told: 'she wore butterflies on her shoes, and the ME! video opened with a snake bursting into more of them.',
    lines: [
      ['after all those *snakes*', 'plant', 'the snake-heavy reputation palette', ['tile', { era: 'reputation', from: 2 }]],
      ['look at her *shoes*', 'plant', 'wearing butterfly-accented shoes', ['thing', { start: 0.7 }]],
      ['gap', ['close', HER]],
      ['the snake became *butterflies*', 'payoff', 'a snake bursting into butterflies', ['close', { ...DRESS, burst: true }]],
    ],
  },
  'clue-lover-426-countdown': {
    seal: 'e54a86eb4505', stories: [ME], thing: { kind: 'countdown', label: '4.26' }, ask: 'the countdown never said what for',
    told: 'a countdown to 4.26, and not yet a word about why. the answer was ME!',
    lines: [
      ['*4.26* and no reason', 'plant', 'pointing to 4.26, without initially saying what would happen', 'thing'],
      ['just a *countdown*', 'plant', 'Taylor launched a countdown on her site and social channels', 'plant'],
      ['gap', 'tile'],
      ['the answer was *ME!*', 'payoff', 'She released “ME!”', ['close', HER]],
      ['pastel and *butterflies*', 'payoff', 'its pastel, butterfly-filled music video', ['close', { ...DRESS, burst: true }]],
    ],
  },
  'clue-lover-nashville-butterfly-mural': {
    seal: '70837d1a926c', stories: [ME], thing: { kind: 'butterflies', shade: 0.15 }, ask: 'a wall in town, and then her',
    told: 'a butterfly mural in Nashville, then she showed up there with fans, and the next day we had ME!',
    lines: [
      ['a *mural* showed up', 'plant', 'A butterfly mural appeared in Nashville', ['thing', { start: 0.7 }]],
      ['*butterflies,* in Nashville', 'plant', 'A butterfly mural appeared in Nashville', 'plant'],
      ['then *she* showed up', 'plant', 'Taylor showed up there with fans', 'near'],
      ['and the *next day*', 'payoff', 'The next day', 'tile'],
      ['she released *ME!*', 'payoff', 'she released “ME!,”', ['close', { ...HER, burst: true }]],
    ],
  },
  'clue-fearless-april-ninth': {
    seal: 'e162df36606e', stories: [], thing: { kind: 'letters', label: 'APRIL\nNINTH' }, ask: 'read only the capital letters',
    told: 'the random capitals in her letter spelled APRIL NINTH, and Fearless (Taylor’s Version) came out on April 9.',
    lines: [
      ['read the *capital letters*', 'plant', 'random capital letters', 'thing'],
      ['they were in *her letter*', 'plant', 'a letter whose random capital letters', 'plant'],
      ['they spell *APRIL NINTH*', 'plant', 'spelled “APRIL NINTH.”', 'near'],
      ['gap', 'gap'],
      ['Fearless, *Taylor’s Version*', 'payoff', 'Fearless (Taylor’s Version) was released on April 9', 'tile'],
    ],
  },
  'clue-fearless-vault-scramble': {
    seal: '3d44602bf954', stories: [], thing: { kind: 'letters', label: 'VAULT\nTRACKS' }, ask: 'unscramble it before the end',
    told: 'she posted scrambled letters for fans to decode, and then she revealed the full tracklist.',
    lines: [
      ['she *scrambled* the letters', 'plant', 'a vault video with scrambled letters', 'thing'],
      ['fans had to *decode* it', 'plant', 'for fans to decode', 'near'],
      ['the *unreleased* tracks', 'plant', 'the unreleased Fearless (Taylor’s Version) tracks', 'plant'],
      ['gap', 'tile'],
      ['she showed the *full list*', 'payoff', 'She revealed the full Fearless (Taylor’s Version) tracklist', 'payoff'],
    ],
  },
  'clue-showgirl-1212-countdown': {
    seal: '572c16184b1a', stories: [SHOWGIRL], thing: { kind: 'countdown', label: '12:12' }, ask: 'watch the clock on her site',
    told: 'the countdown on her website was set to run out at 12:12, and behind it was album number 12.',
    lines: [
      ['it runs out at *12:12*', 'plant', 'set to expire at 12:12 a.m. ET', 'thing'],
      ['on *her own* website', 'plant', 'Taylor’s website displayed', 'plant'],
      ['glittering and *orange*', 'plant', 'a glittering orange countdown', 'near'],
      ['then it *ran out*', 'payoff', 'At the end of the countdown', ['close', STAR]],
      ['album *number 12*', 'payoff', 'Taylor’s 12th studio album', ['close', STAGE]],
    ],
  },
  'clue-showgirl-briefcase-colors': {
    seal: '2774a56b472e', stories: [SHOWGIRL], thing: { kind: 'briefcase', label: 'T.S.' }, ask: 'keep your eyes on the briefcase',
    told: 'a mint green briefcase, orange initials, a blurred album, and then The Life of a Showgirl.',
    lines: [
      ['something in the *briefcase*', 'plant', 'a mint-green briefcase', 'thing'],
      ['mint green, *orange* initials', 'plant', 'a mint-green briefcase marked with orange “T.S.” initials', 'plant'],
      ['the album was *blurred*', 'plant', 'pulling a blurred album', 'near'],
      ['gap', ['close', STAR]],
      ['The Life of a *Showgirl*', 'payoff', 'The Life of a Showgirl cover', ['close', STAGE]],
    ],
  },
};
