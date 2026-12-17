// What is said on each date, written by hand. A story that is not here gets no piece on its day.
// The form is the one of clues.mjs; the fields are the story's own: 'title', 'lead', 'body'. 'years' is
// the line "N years ago today", counted by the code, so a script serves again in another year.
// `of` picks the photo when a story has more than one; `at` is where to look in it.
// `day` is its month and day, so that due dates can be counted without the archive.
// `told` is the story in the caption, as a fan would say it.
export const DAY_SCRIPTS = {
  'vault-debut-our-song-becomes-her-first-no-1': {
    day: '12-22', seal: '8bdf29b4630e', ask: 'the school song, all grown up',
    told: 'she wrote it for her ninth-grade talent show, and it became her first No. 1.',
    lines: [
      ['she wrote it for *school*', 'body', 'for her ninth-grade talent show', ['close', { at: [0.34, 0.2], from: 2.5, to: 1.7 }]],
      ['years', ['close', { of: 1, at: [0.42, 0.16], from: 1.1, to: 1.4 }]],
      ['it went to *No. 1*', 'title', 'her first No. 1', ['close', { at: [0.45, 0.6], from: 1.5, to: 1.05 }]],
      ['and stayed *six weeks*', 'lead', 'Six weeks atop Hot Country Songs', 'page'],
    ],
  },
  'vault-evermore-evermore-makes-her-the-first-artist-to-top-both-charts-at-on': {
    day: '12-26', seal: '9bba2c64bd2d', ask: 'both charts at the same time',
    told: 'an album and a song, both debuting at No. 1 together, twice. nobody else had done that.',
    lines: [
      ['she did it *twice*', 'lead', 'pull off that double feat twice', ['close', { at: [0.5, 0.6], from: 3.2, to: 1.9 }]],
      ['years', ['close', { at: [0.5, 0.57], from: 1.15, to: 1.02 }]],
      ['an *album* at No. 1', 'lead', 'Her eighth No. 1 album', 'tile'],
      ['a *song* at No. 1', 'lead', 'also debuting at No. 1', 'page'],
      ['*nobody* else had', 'body', 'no other artist had ever pulled off', ['close', { at: [0.5, 0.25], from: 1.3, to: 1.7 }]],
    ],
  },
  'vault-reputation-the-reputation-stadium-tour-film-premieres-on-netflix-new-ye': {
    day: '12-31', seal: '3cfdd1d763d6', ask: 'the countdown ended right here',
    told: 'the reputation show was filmed in secret, announced on her birthday, and on Netflix for New Year’s Eve.',
    lines: [
      ['it was filmed *in secret*', 'lead', 'filmed secretly', ['close', { at: [0.4, 0.12], from: 2.6, to: 1.6 }]],
      ['years', ['close', { at: [0.45, 0.35], from: 1.02, to: 1.2 }]],
      ['the *whole* reputation show', 'body', 'preserves the full six-act show', 'tile'],
      ['then it hit *Netflix*', 'title', 'premieres on Netflix', 'page'],
    ],
  },
  'vault-midnights-a-sparkling-green-gucci-gown-at-the-golden-globes': {
    day: '01-07', seal: '2aecaa249d9a', ask: 'look closely at the rings',
    told: 'green gown, green heels, and snake-like rings. fans read them as a reputation hint, a theory that ran for weeks.',
    lines: [
      ['green, *head to toe*', 'lead', 'paired with green Christian Louboutin pumps', ['close', { at: [0.5, 0.8], from: 2.4, to: 1.5 }]],
      ['years', ['close', { at: [0.5, 0.3], from: 1.1, to: 1.3 }]],
      ['rings *like a snake*', 'lead', 'a snake-like ring stack', 'page'],
      ['*reputation*, fans thought', 'lead', 'fans read as a reputation nod', ['tile', { era: 'reputation' }]],
    ],
  },
  'vault-lover-head-to-toe-plaid-at-the-miss-americana-sundance-premiere': {
    day: '01-23', seal: '3d865f975e39', ask: 'plaid from head to toe',
    told: 'plaid on plaid with shoes to match, for the premiere of her own documentary.',
    lines: [
      ['plaid on *plaid* on plaid', 'body', 'all in matching grey-and-white plaid', ['close', { at: [0.52, 0.7], from: 2.6, to: 1.6 }]],
      ['even the *shoes* match', 'body', 'matching checked shoes', ['close', { at: [0.5, 0.3], from: 1.05, to: 1.25 }]],
      ['for *her own* documentary', 'lead', 'premiere of her documentary', 'page'],
      ['years', ['close', { at: [0.52, 0.2], from: 2.2, to: 1.5 }]],
    ],
  },
  'vault-1989-one-show-in-2017-super-saturday-night-in-houston': {
    day: '02-04', seal: '48c6e1fcf691', ask: 'the night before the big game',
    told: 'the only show on her calendar, the night before the Super Bowl, for about 9,000 fans.',
    lines: [
      ['*one show* on her calendar', 'body', 'the only show she had on the calendar', ['close', { at: [0.5, 0.45], from: 2.3, to: 1.4 }]],
      ['“as far as *I know*”', 'body', 'As far as I know', ['close', { at: [0.5, 0.3], from: 1.02, to: 1.2 }]],
      ['years', 'tile'],
      ['about *9,000* got in', 'lead', 'for about 9,000 fans', 'page'],
    ],
  },
  'vault-midnights-a-midnight-blue-star-scattered-roberto-cavalli-look-at-the-2': {
    day: '02-05', seal: '67ddb8db6bfe', ask: 'the night sky, worn as a gown',
    told: 'she came dressed as the night sky, in the Midnights era. of course she did.',
    lines: [
      ['she wore *the night sky*', 'lead', 'meant to read as a night sky', ['close', { of: 1, at: [0.5, 0.7], from: 2.6, to: 1.6 }]],
      ['years', ['close', { at: [0.53, 0.2], from: 1.02, to: 1.25 }]],
      ['*sequins,* edge to edge', 'lead', 'covered edge to edge in silver and blue sequins', ['close', { of: 1, at: [0.45, 0.25], from: 1.5, to: 1.1 }]],
      ['a nod to *Midnights*', 'lead', 'a direct nod to the Midnights album', 'tile'],
    ],
  },
  'vault-speak-now-the-speak-now-world-tour-opens-in-singapore': {
    day: '02-09', seal: '30ea0d13401d', ask: 'opening night, trapezes and all',
    told: 'the Speak Now tour opened in Singapore, and the show had confetti and trapezes and all.',
    lines: [
      ['*110 shows* started here', 'lead', 'the start of a 110-show tour', ['close', { at: [0.5, 0.2], from: 1.9, to: 1.2 }]],
      ['years', 'tile'],
      ['opening night, *Singapore*', 'body', 'From opening night at the Singapore Indoor Stadium', ['print', { at: [0.5, 0.2] }]],
      ['confetti, trapezes, *everything*', 'body', 'confetti, aerialists on trapezes', 'page'],
    ],
  },
  'vault-red-the-circus-themed-grammy-opener': {
    day: '02-10', seal: '72965eed4a49', ask: 'step right up, the show starts',
    told: 'she opened the Grammys with a circus theme and a ringmaster’s flourish.',
    lines: [
      ['a *ringmaster’s* flourish', 'body', "with a ringmaster's flourish", ['close', { at: [0.48, 0.2], from: 2, to: 1.2 }]],
      ['years', ['close', { of: 1, at: [0.45, 0.28], from: 1.05, to: 1.3 }]],
      ['she opened *the Grammys*', 'body', 'Opening the Grammys', 'tile'],
      ['the theme was *circus*', 'title', 'The circus-themed Grammy opener', 'page'],
    ],
  },
  'vault-speak-now-mean-wins-two-grammys-the-same-night': {
    day: '02-12', seal: '7896dafedbf9', ask: 'the song about someone being mean',
    told: 'she wrote a song about someone being mean to her, and it won two Grammys.',
    lines: [
      ['someone was *mean* to her', 'body', 'someone who hates you and is mean to you', ['close', { at: [0.52, 0.35], from: 2.2, to: 1.5 }]],
      ['so she wrote *Mean*', 'body', 'writing a song about someone who hates you', 'tile'],
      ['it won *two Grammys*', 'title', 'Mean wins two Grammys', ['close', { at: [0.52, 0.4], from: 1.02, to: 1.2 }]],
      ['years', 'page'],
    ],
  },
  'vault-1989-a-red-bandeau-top-and-a-thigh-slit-magenta-maxi-skirt-at-the': {
    day: '02-15', seal: '8f34aa2f7bad', ask: 'the top, the skirt, the trophy',
    told: 'a coral top, a hot pink skirt, and 1989 took Album of the Year that same night.',
    lines: [
      ['coral on *hot pink*', 'body', 'a coral-red bandeau over a floor-length hot-pink silk skirt', ['close', { of: 1, at: [0.45, 0.6], from: 2, to: 1.3 }]],
      ['years', ['close', { at: [0.5, 0.1], from: 1.02, to: 1.2 }]],
      ['the night *1989* won', 'lead', 'worn the same night 1989 won Album of the Year', 'tile'],
      ['about *$900,000* of sapphires', 'body', 'roughly $900,000 of Lorraine Schwartz sapphires', 'page'],
    ],
  },
  'vault-midnights-96-000-a-night-at-the-mcg-the-biggest-shows-of-her-career': {
    day: '02-16', seal: 'b8391c4dcb2a', ask: 'picture that crowd from the stage',
    told: '96,000 people a night in Melbourne, the biggest shows of her career.',
    lines: [
      ['*96,000* people a night', 'title', '96,000 a night at the MCG', ['close', { at: [0.5, 0.35], from: 1.9, to: 1.1 }]],
      ['years', 'tile'],
      ['*three nights* in Melbourne', 'lead', 'Three Melbourne Cricket Ground nights', ['close', { at: [0.8, 0.4], from: 1.05, to: 1.3 }]],
      ['the *biggest* of her career', 'title', 'the biggest shows of her career', 'page'],
    ],
  },
  'vault-red-the-22-video-her-actual-friends-an-actual-party': {
    day: '03-12', seal: '9b2e60903d34', ask: 'her real friends, no actors',
    told: 'the 22 video has her real friends in it, a trampoline and cat ears included.',
    lines: [
      ['those are her *real friends*', 'body', 'It cast her real friends rather than actors', ['close', { at: [0.5, 0.3], from: 2.2, to: 1.5 }]],
      ['years', 'tile'],
      ['a party, *a trampoline*', 'lead', 'at a house party, trampoline', ['print', { at: [0.5, 0.45] }]],
      ['and the *cat ears*', 'lead', 'cat-ear headband included', 'page'],
    ],
  },
  'vault-red-the-red-tour-opens-with-ed-sheeran-in-omaha': {
    day: '03-13', seal: '7756521b04c3', ask: 'opening night had a surprise',
    told: 'opening night in Omaha, with Ed Sheeran and a surprise duet.',
    lines: [
      ['the opener was *Ed Sheeran*', 'lead', 'opening act Ed Sheeran', ['close', { at: [0.47, 0.2], from: 1.9, to: 1.3 }]],
      ['years', 'tile'],
      ['opening night, *Omaha*', 'title', 'opens with Ed Sheeran in Omaha', 'page'],
      ['then a *surprise duet*', 'lead', 'a surprise duet', ['print', { at: [0.47, 0.2] }]],
    ],
  },
  'vault-lover-shake-it-off-becomes-her-first-diamond-certified-single': {
    day: '03-13', seal: '1d6fc7e7d53c', ask: 'the song that went diamond',
    told: 'her first song to go Diamond was Shake It Off.',
    lines: [
      ['guess which song went *Diamond*', 'title', 'becomes her first Diamond-certified single', ['close', { at: [0.45, 0.24], from: 2.2, to: 1.4 }]],
      ['years', ['close', { at: [0.5, 0.5], from: 1.02, to: 1.2 }]],
      ['it was *Shake It Off*', 'title', '"Shake It Off" becomes her first Diamond', 'page'],
      ['over *10 million*', 'body', 'surpassing 10 million combined', ['tile', { era: '1989' }]],
    ],
  },
  'vault-evermore-folklore-makes-her-the-first-woman-to-win-album-of-the-year-': {
    day: '03-14', seal: '212df818245f', ask: 'the album that took the top prize',
    told: 'folklore made her the first woman to win Album of the Year three times.',
    lines: [
      ['*no woman* had done this', 'title', 'the first woman to win Album of the Year three times', ['close', { at: [0.5, 0.3], from: 2.2, to: 1.4 }]],
      ['years', ['close', { of: 1, at: [0.42, 0.35], from: 1.05, to: 1.3 }]],
      ['*folklore* did it', 'title', 'folklore makes her the first woman', ['tile', { era: 'folklore' }]],
      ['Album of the Year, *three times*', 'title', 'win Album of the Year three times', ['close', { at: [0.5, 0.3], from: 1.02, to: 1.5 }]],
    ],
  },
  'vault-midnights-the-eras-tour-kicks-off-in-glendale': {
    day: '03-17', seal: '0a1c7a8e918b', ask: 'opening night of the eras tour',
    told: '44 songs from all 10 studio albums, on the opening night of the Eras Tour.',
    lines: [
      ['44 songs, over *3 hours*', 'lead', '44 songs, 3 hours and 15 minutes', ['close', { of: 1, at: [0.5, 0.3], from: 2.2, to: 1.3 }]],
      ['years', ['close', { at: [0.43, 0.25], from: 1.05, to: 1.35 }]],
      ['*opening night,* Glendale', 'lead', 'opening night moved era by era', 'tile'],
      ['all *10 albums*', 'lead', 'songs from all 10 studio albums', 'page'],
    ],
  },
};
