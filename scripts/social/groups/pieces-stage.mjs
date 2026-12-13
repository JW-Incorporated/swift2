// Pieces about stages, tours and the things fans remember. ./pieces.mjs has the shape.
export const STAGE_PIECES = [
  {
    id: 'album-announcements', type: 'timeline', dates: 'year', why: 'People remember where they were, so they have something to tell.',
    facts: [
      { story: 'red-announced-google-hangout', quote: "More than 70,000 fans were watching at the stream's peak as she laid out the whole plan: a 16-track album called Red" },
      { story: 'meet-me-at-midnight-a-new-album-announced-mid-acceptance-speech', quote: 'my brand new album comes out October 21. I will tell you more at midnight' },
      { story: 'meet-me-at-midnight-a-new-album-announced-mid-acceptance-speech', quote: 'At midnight the reveal landed on her socials: Midnights' },
      { story: 'speak-now-tv-announced-nashville', quote: 'reveal opened her three-night hometown Nashville stand: entry banners ran purple-hued all day before the announcement landed mid-show' },
      { story: 'speak-now-tv-announced-nashville', quote: 'was widely read as a coded Speak Now tease' },
      { story: 'ttpd-announced-live-at-the-grammys-before-her-record-fourth-aoty-win', quote: 'Accepting Best Pop Vocal Album for Midnights' },
      { story: 'ttpd-announced-live-at-the-grammys-before-her-record-fourth-aoty-win', quote: 'my brand new album comes out April 19th' },
      { story: 'ttpd-announced-live-at-the-grammys-before-her-record-fourth-aoty-win', quote: 'hit Instagram minutes later' },
      { story: 'showgirl-announced-on-new-heights', quote: 'she pulled the blurred mint-green briefcase from behind the desk' },
      { story: 'showgirl-announced-on-new-heights', quote: 'it already named the album, The Life of a Showgirl' },
      { story: 'showgirl-announced-on-new-heights', quote: 'the complete cut lives on the New Heights YouTube channel' },
    ],
    rows: [
      { story: 'red-announced-google-hangout', say: 'Red, on a live stream with more than 70,000 fans watching' },
      { story: 'meet-me-at-midnight-a-new-album-announced-mid-acceptance-speech', say: 'Midnights, the date in a VMAs speech and the title at midnight' },
      { story: 'speak-now-tv-announced-nashville', say: 'Speak Now TV, in the middle of a show in Nashville' },
      { story: 'ttpd-announced-live-at-the-grammys-before-her-record-fourth-aoty-win', say: 'TTPD, the date while accepting a Grammy and the cover on Instagram minutes later' },
      { story: 'showgirl-announced-on-new-heights', say: 'Showgirl, named in a teaser and then pulled out of a mint green briefcase on New Heights' },
    ],
    own: { ttpd: "the fans' short name for The Tortured Poets Department" },
    wordings: [
      { open: 'Some of the ways she has told everyone there is a new album:', close: 'Where were you for your favorite one?' },
      { open: 'Album announcements, from a live stream to a briefcase:', close: 'What comes after a briefcase is anyone\'s guess.' },
    ],
  },
  {
    id: 'she-was-the-opener', type: 'timeline', dates: 'year', why: 'Fans who were there love to tell it, and nobody else can answer for them.',
    facts: [
      { story: 'rascal-flatts-opening-run', quote: 'a week before her self-titled debut album dropped' },
      { story: 'rascal-flatts-opening-run', quote: 'Thanks for playing too long and too loud on the Flatts tour' },
      { story: 'george-strait-tour-opener', quote: 'The run opened Jan. 11, 2007 at the Cajundome in Lafayette, Louisiana and carried through March 3' },
      { story: 'george-strait-tour-opener', quote: 'to be on a tour with George Strait' },
      { story: 'soul2soul-mcgraw-hill-opener', quote: 'written in math class about a McGraw song — now performed for his audiences at the select summer dates she opened' },
    ],
    rows: [
      { story: 'rascal-flatts-opening-run', say: 'Rascal Flatts. The call came a week before her debut album was out' },
      { story: 'george-strait-tour-opener', say: 'George Strait, from January into March' },
      { story: 'soul2soul-mcgraw-hill-opener', say: 'Tim McGraw and Faith Hill, on some of the summer dates. So she sang Tim McGraw to his own crowd' },
    ],
    own: {
      rascal: 'the Flatts of the quote', tim: 'the McGraw of the quote',
      faith: 'the George Strait story has her on the same summer shows', hill: 'the George Strait story has her on the same summer shows',
    },
    wordings: [
      { open: 'Before the stadiums she was the opener.', close: 'Did anyone here see her back then?' },
      { open: 'Somebody bought a ticket for one of these and got Taylor Swift as the opener:', close: 'And somebody probably went to get a drink during her set.' },
    ],
  },
  {
    id: 'sixty-people', type: 'then-now', dates: 'month', why: 'The numbers do the work, and they bring out real concert stories.',
    facts: [
      { story: 'willow-island-madison-2006', quote: "at Willow Island in Madison, Wisconsin, for country station Q106's free birthday party" },
      { story: 'willow-island-madison-2006', quote: 'puts at "60 or so."' },
      { story: 'melbourne-mcg-biggest-shows', quote: 'The Feb. 16–18, 2024 Melbourne stand' },
      { story: 'melbourne-mcg-biggest-shows', quote: 'there are 96,000 people here tonight' },
      { story: 'melbourne-mcg-biggest-shows', quote: 'Sabrina Carpenter opened all three nights' },
    ],
    rows: [
      { story: 'willow-island-madison-2006', say: 'a free radio station party in Madison, Wisconsin. About 60 people' },
      { story: 'melbourne-mcg-biggest-shows', say: 'Melbourne. 96,000 people a night, three nights' },
    ],
    own: { two: 'the two shows listed' },
    wordings: [
      { open: 'Two Taylor shows:', close: 'Those 60 people win every Swiftie argument for life.' },
      { open: 'Somewhere in Wisconsin there are about 60 people who get to say they were there before all of it.', close: 'What was your first Taylor show?' },
    ],
  },
  {
    id: 'cities-went-all-in', type: 'timeline', dates: 'none', why: 'Everyone who went has an answer about their own city.',
    facts: [
      { story: 'glendale-becomes-taylor-city-for-the-weekend', quote: 'announced the two-day renaming at a March 13 press conference where officials handed out pastel "Welcome to Swift City" T-shirts' },
      { story: 'swift-quake-seattle', quote: 'Her read became peer-reviewed science' },
      { story: 'swift-quake-seattle', quote: 'the ground was moved by the crowd, not the sound system' },
      { story: 'gelsenkirchen-swiftkirchen', quote: "The rename was one fan's idea" },
      { story: 'gelsenkirchen-swiftkirchen', quote: 'started a petition behind it' },
      { story: 'gelsenkirchen-swiftkirchen', quote: "a great idea to temporarily rename Gelsenkirchen to 'Swiftkirchen'" },
      { story: 'gelsenkirchen-swiftkirchen', quote: 'around thirty went up at high-traffic spots' },
      { story: 'munich-olympiaberg-hill', quote: 'fans climbed it to watch the full three-hour production for free' },
      { story: 'munich-olympiaberg-hill', quote: 'Munich police put the Saturday gathering near 25,000, while media tallies ran to about 40,000' },
      { story: 'munich-olympiaberg-hill', quote: 'people came for the sound and the atmosphere' },
    ],
    rows: [
      { story: 'glendale-becomes-taylor-city-for-the-weekend', label: 'Glendale', say: 'called itself Swift City for two days' },
      { story: 'swift-quake-seattle', label: 'Seattle', say: 'danced until the ground moved. There is a scientific paper about it' },
      { story: 'gelsenkirchen-swiftkirchen', label: 'Gelsenkirchen', say: 'put up around thirty Swiftkirchen signs because one fan asked' },
      { story: 'munich-olympiaberg-hill', label: 'Munich', say: 'had tens of thousands of people on the hill by the stadium, listening for free' },
    ],
    own: {
      glendale: 'the Gelsenkirchen story names it as the Swift City', seattle: 'the city of the stadium in the story',
      thousands: 'between 25,000 and 40,000 in the quote',
    },
    wordings: [
      { open: 'Cities that were completely normal about the Eras Tour:', close: 'What did yours do?' },
      { open: 'What the Eras Tour did to a few places:', close: 'The Gelsenkirchen one started with a fan and a petition.' },
    ],
  },
  {
    id: 'airport-concert', type: 'question', why: 'A light one. The question is silly on purpose.',
    facts: [
      { story: 'a-surprise-jetblue-concert-for-travelers-at-jfk', quote: "concert series at JFK Airport, the pop-up show happened past security, in the terminal's Marketplace" },
      { story: 'a-surprise-jetblue-concert-for-travelers-at-jfk', quote: 'She played selections from Speak Now, released two days earlier' },
      { story: 'a-surprise-jetblue-concert-for-travelers-at-jfk', quote: "she boarded a chartered JetBlue 'Flight Across America' to Los Angeles and performed again mid-flight" },
    ],
    wordings: [
      { open: 'In 2010 people with a flight to catch at JFK got a pop-up Taylor Swift show in the terminal, past security. Speak Now had been out for two days. Then she got on a plane to Los Angeles and sang again in the air.\n\nWhere else should she just show up? The dentist? The grocery store?' },
      { open: 'Imagine being early for your flight at JFK, and Taylor is in the terminal playing songs from Speak Now. In 2010 that really happened to people.\n\nBe honest, do you miss the flight?' },
    ],
  },
  {
    id: 'four-bugs', type: 'question', why: 'It is funny, and this fandom likes naming things.',
    facts: [
      { story: 'showgirl-swiftiephylus-insect-genus', quote: 'The four species carry Latin forms that nod to the artist and her albums: Swiftiephylus taylorae (for Taylor herself), S. amator ("lover"), S. intrepidus ("fearless"), and S. poetorum (a wink at The Tortured Poets Department)' },
      { story: 'showgirl-swiftiephylus-insect-genus', quote: 'a dozen Australian plant-feeding insect species' },
      { story: 'showgirl-swiftiephylus-insect-genus', quote: 'are harmless to people, animals and the trees' },
      { story: 'showgirl-swiftiephylus-insect-genus', quote: 'The bugs are about the size of a pinhead' },
    ],
    own: {
      ttpd: "the fans' short name for The Tortured Poets Department", three: 'the four without the one for Taylor',
      fifth: 'the one the reader names',
    },
    wordings: [
      { open: 'Four tiny Australian bugs have Taylor names now. One is for her, taylorae. The other three nod to albums: amator for Lover, intrepidus for Fearless and poetorum for TTPD. They are the size of a pinhead and completely harmless.\n\nYou get to name the fifth one. What is it called?' },
      { open: 'Lover, Fearless and TTPD each have an Australian bug now, and so does Taylor herself. Real ones, with Latin names, the size of a pinhead.\n\nWhich album was robbed?' },
    ],
  },
  {
    id: 'hi-im-taylor', type: 'question', why: 'A story longtime fans love and newer fans may not have seen.',
    facts: [
      { story: 'acm-2007-hi-im-taylor', quote: "At 17, in her first awards-show performance, she sang \"Tim McGraw\" at the 42nd ACM Awards with the song's namesake sitting in the front row next to Faith Hill — and they had never met" },
      { story: 'acm-2007-hi-im-taylor', quote: 'she walked up, offered McGraw her hand and said "Hi, I\'m Taylor"; he shook it and hugged her' },
    ],
    own: { acms: 'the ACM Awards' },
    wordings: [
      { open: '2007, the ACMs. She is 17 and sings Tim McGraw with Tim McGraw sitting in the front row. They have never met. Then she walks up to him, holds out her hand and says "Hi, I\'m Taylor."\n\nHe hugged her.' },
      { open: 'Writing a song called Tim McGraw is one thing. Singing it to him at the 2007 ACMs, when they had never met, is another.\n\nWhat is the bravest thing you have seen her do on a stage?' },
    ],
  },
  {
    id: 'knicks-shirts', type: 'question', why: 'Puns. People will post their own.',
    facts: [
      { story: 'stevie-knicks-nba-finals-game-4', quote: "The shirts were Alana Haim's craft project" },
      { story: 'stevie-knicks-nba-finals-game-4', quote: '"Stevie Knicks" for Taylor, "Knickleback" for Alana, "Knickol Kidman" for Este' },
      { story: 'stevie-knicks-nba-finals-game-4', quote: 'Taylor coined "Stevie Knicks" and asked Alana to make it' },
    ],
    own: { fourth: 'the one the reader adds' },
    wordings: [
      { open: 'The Knicks shirts from June 2026, all made by Alana Haim: "Stevie Knicks" for Taylor, "Knickleback" for Alana and "Knickol Kidman" for Este.\n\nWho goes on the fourth shirt?' },
      { open: 'Taylor came up with "Stevie Knicks" and asked Alana Haim to make her the shirt. That is how the world also got "Knickleback" and "Knickol Kidman".' },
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
      { open: "What is your last song of the year going to be?\n\nNew Year's Day is the obvious one. But the Out of the Woods video premiered on New Year's Eve, so that counts too." },
      { open: "New Year's Eve playlist, last song before midnight: New Year's Day, Out of the Woods or something nobody sees coming?" },
    ],
  },
];
