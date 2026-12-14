// Pieces about stages, tours and the things fans remember. ./pieces.mjs has the shape.
export const STAGE_PIECES = [
  {
    id: 'album-announcements', type: 'question', why: 'Everyone remembers a different one.',
    facts: [
      { story: 'showgirl-announced-on-new-heights', quote: 'she pulled the blurred mint-green briefcase from behind the desk' },
      { story: 'showgirl-announced-on-new-heights', quote: 'it already named the album, The Life of a Showgirl' },
    ],
    wordings: [
      { open: "best album announcement she's ever done? I'm going with the mint green briefcase" },
      { open: 'nothing beats pulling Showgirl out of a briefcase. how do you think she announces the next one?' },
    ],
  },
  {
    id: 'she-was-the-opener', type: 'question', why: 'Fans who were there love to tell it, and nobody else can answer for them.',
    facts: [
      { story: 'george-strait-tour-opener', quote: 'The run opened Jan. 11, 2007 at the Cajundome in Lafayette, Louisiana and carried through March 3' },
      { story: 'george-strait-tour-opener', quote: 'to be on a tour with George Strait' },
    ],
    own: { swift: 'her name' },
    wordings: [
      { open: 'imagine buying a ticket for George Strait in 2007 and the opener is Taylor Swift. did anyone here get to see her back then?' },
      { open: 'did anyone here catch Taylor when she was opening for George Strait?' },
    ],
  },
  {
    id: 'sixty-people', type: 'question', why: 'An easy pick, and both really happened.',
    facts: [
      { story: 'willow-island-madison-2006', quote: 'puts at "60 or so."' },
      { story: 'melbourne-mcg-biggest-shows', quote: 'there are 96,000 people here tonight' },
    ],
    wordings: [
      { open: 'would you rather see her in a stadium with 96,000 people or a tiny room with 60?' },
      { open: 'stadium show or a tiny acoustic one, which are you picking?' },
    ],
  },
  {
    id: 'cities-went-all-in', type: 'question', why: 'Everyone who went has an answer about their own city.',
    facts: [
      { story: 'gelsenkirchen-swiftkirchen', quote: "The rename was one fan's idea" },
      { story: 'gelsenkirchen-swiftkirchen', quote: "a great idea to temporarily rename Gelsenkirchen to 'Swiftkirchen'" },
    ],
    wordings: [
      { open: 'Gelsenkirchen really became Swiftkirchen for the eras tour because one fan asked 😂 what did your city do?' },
      { open: 'Swiftkirchen is still the best eras tour city name. what would yours be?' },
    ],
  },
  {
    id: 'airport-concert', type: 'question', why: 'A light one. The question is silly on purpose.',
    facts: [
      { story: 'a-surprise-jetblue-concert-for-travelers-at-jfk', quote: "concert series at JFK Airport, the pop-up show happened past security, in the terminal's Marketplace" },
    ],
    wordings: [
      { open: 'she once did a pop up show at JFK for people waiting on their flights. would you have missed yours?' },
      { open: "imagine you're waiting at JFK and Taylor just starts playing. are you getting on that plane?" },
    ],
  },
  {
    id: 'four-bugs', type: 'question', why: 'It is funny, and this fandom likes naming things.',
    facts: [
      { story: 'showgirl-swiftiephylus-insect-genus', quote: 'The four species carry Latin forms that nod to the artist and her albums: Swiftiephylus taylorae (for Taylor herself), S. amator ("lover"), S. intrepidus ("fearless"), and S. poetorum (a wink at The Tortured Poets Department)' },
    ],
    own: { ttpd: "the fans' short name for The Tortured Poets Department" },
    wordings: [
      { open: 'there are actual bugs named after Lover, Fearless and TTPD now. which album got robbed?' },
      { open: "there's a real bug named after Taylor now 😂 which song should get the next one?" },
    ],
  },
  {
    id: 'hi-im-taylor', type: 'question', why: 'A story longtime fans love and newer fans may not have seen.',
    facts: [
      { story: 'acm-2007-hi-im-taylor', quote: "At 17, in her first awards-show performance, she sang \"Tim McGraw\" at the 42nd ACM Awards with the song's namesake sitting in the front row next to Faith Hill — and they had never met" },
      { story: 'acm-2007-hi-im-taylor', quote: 'she walked up, offered McGraw her hand and said "Hi, I\'m Taylor"; he shook it and hugged her' },
    ],
    wordings: [
      { open: "she sang Tim McGraw right in front of Tim McGraw before they'd even met. what's the bravest thing she's done on stage?" },
      { open: '17 years old, singing Tim McGraw with Tim McGraw in the front row. could you have done it?' },
    ],
  },
  {
    id: 'knicks-shirts', type: 'question', why: 'Puns. People will post their own.',
    facts: [
      { story: 'stevie-knicks-nba-finals-game-4', quote: '"Stevie Knicks" for Taylor, "Knickleback" for Alana, "Knickol Kidman" for Este' },
      { story: 'stevie-knicks-nba-finals-game-4', quote: 'Taylor coined "Stevie Knicks" and asked Alana to make it' },
    ],
    wordings: [
      { open: 'the Stevie Knicks shirt is still so funny. what would yours have said?' },
      { open: 'Stevie Knicks, Knickleback or Knickol Kidman, which shirt are you wearing?' },
    ],
  },
  {
    id: 'last-song-of-the-year', type: 'question', season: ['12-27', '12-31'], why: "Everyone is making a New Year's playlist this week.",
    facts: [
      { story: '1989-out-of-the-woods-video-nye', quote: "slotted the debut into Dick Clark's New Year's Rockin' Eve" },
      { story: 'new-years-day-closes-reputation-on-a-quiet-acoustic-note', quote: "who's gonna deal with you on New Year's Day" },
    ],
    own: { out: 'the song this video is for', woods: 'the song this video is for' },
    wordings: [
      { open: "what's your last Taylor song of the year gonna be? I'm torn between New Year's Day and Out of the Woods" },
      { open: "New Year's Day at midnight, or is that too obvious?" },
    ],
  },
];
