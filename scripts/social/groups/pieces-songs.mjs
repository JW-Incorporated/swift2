// Pieces about songs and albums. ./pieces.mjs has the shape and the rules of writing one.
const THE_SONG = 'the song this story is about; its text says "it"';

export const SONG_PIECES = [
  {
    id: 'cruel-summer-next', type: 'question', why: 'Everyone has an answer, and no answer is wrong.',
    facts: [
      { story: 'cruel-summer-hits-no-1-four-years-after-it-came-out', quote: 'The fifth-longest wait for a No. 1 in Hot 100 history — four years, one month, three weeks after it debuted at No. 29' },
      { story: 'cruel-summer-hits-no-1-four-years-after-it-came-out', quote: 'with a song her label never promoted as a proper single in 2019' },
    ],
    own: { cruel: THE_SONG, summer: THE_SONG },
    wordings: [
      { open: "Cruel Summer had to wait four years for its No. 1. In 2019 it wasn't even a proper single.\n\nWhich album track deserves that next?" },
      { open: 'Cruel Summer got to No. 1 four years late, without being pushed as a single in 2019.\n\nThere is hope for every deep cut.' },
    ],
  },
  {
    id: 'all-too-well-versions', type: 'timeline', dates: 'year', why: 'Fans argue about the two versions anyway.',
    facts: [
      { story: 'red-all-too-well-grammys-2014', quote: 'Choosing a five-and-a-half-minute album track over any of Red\'s hit singles for her Grammy slot' },
      { story: 'red-all-too-well-grammys-2014', quote: 'she hit the first note on a black grand piano the moment the lights came up' },
      { story: 'all-too-well-10-minute-version-becomes-the-longest-song-ever-to-hit-no-1', quote: 'At 10:13 it dethroned Don McLean\'s 8:37 "American Pie," which had held the mark since January 1972' },
      { story: 'all-too-well-10-minute-version-becomes-the-longest-song-ever-to-hit-no-1', quote: 'The two versions of "All Too Well" combined for 54.4 million U.S. Spotify streams' },
      { story: 'all-too-well-10-minute-version-becomes-the-longest-song-ever-to-hit-no-1', quote: 'The record it broke had stood since January 1972' },
      { story: 'all-too-well-10-minute-version-becomes-the-longest-song-ever-to-hit-no-1', quote: 'the ten-minute cut bowing at No. 1 on the Hot 100' },
      { story: 'all-too-well-10-minute-version-becomes-the-longest-song-ever-to-hit-no-1', quote: "a restored expansion of the 5:29 song from 2012's Red" },
      { story: 'all-too-well-10-minute-version-becomes-the-longest-song-ever-to-hit-no-1', quote: 'she performed the full ten minutes on Saturday Night Live' },
      { story: 'all-too-well-grammy-best-music-video', quote: 'Grammy voters had never before handed Best Music Video to an artist with a sole directing credit on their own video' },
    ],
    rows: [
      { story: 'red-all-too-well-grammys-2014', say: 'she plays it at the Grammys, at a black grand piano' },
      { story: 'all-too-well-10-minute-version-becomes-the-longest-song-ever-to-hit-no-1', say: 'the 10:13 version beats "American Pie" as the longest No. 1' },
      { story: 'all-too-well-grammy-best-music-video', say: 'the short film wins the Grammy for Best Music Video' },
    ],
    own: { longest: 'the record is about length: the story gives 10:13 against 8:37' },
    wordings: [
      { open: 'In 2012 All Too Well was an album track on Red. Then this happened:', close: 'So which one do you play, the 2012 one or the ten minute one?' },
      { open: 'The life of All Too Well so far:', close: 'Not bad for an album track.' },
    ],
  },
  {
    id: 'our-song-birthday', type: 'question', on: '12-22', why: 'It is the anniversary of the chart to the day, and the CMA performance is fresh.',
    facts: [
      { story: 'debut-our-song', quote: 'A song she originally wrote for a high-school talent show became a record-setting number one' },
      { story: 'our-song-talent-show', quote: 'a talent-show number she wrote alone as a ninth-grader' },
      { story: 'our-song-talent-show', quote: 'it jumped from No. 6 to No. 1 on Hot Country Songs' },
      { story: 'our-song-talent-show', quote: 'stayed there six weeks' },
      { story: 'showgirl-cma-awards-2026-night', quote: '"Our Song," the track she wrote in high school and last sang at the CMAs in 2007' },
    ],
    wordings: [
      { open: 'The country chart dated December 22, 2007 had Our Song at No. 1. That was {years:debut-our-song} years ago today, and it stayed there for six weeks.\n\nShe wrote it alone in ninth grade, for a talent show. And in November 2026 she was back at the CMAs with it, where she last sang it in 2007.' },
      { open: 'A ninth grade talent show song was No. 1 on the country chart dated December 22, 2007, {years:debut-our-song} years ago today.\n\nWhere does Our Song sit in your debut ranking?' },
    ],
  },
  {
    id: 'written-so-fast', type: 'timeline', dates: 'none', why: 'Short, surprising, and people get to pick a favorite.',
    facts: [
      { story: 'the-math-class-idea-behind-tim-mcgraw', quote: 'She started singing "When you think Tim McGraw" to herself in freshman-year math class' },
      { story: 'the-math-class-idea-behind-tim-mcgraw', quote: 'She finished it with co-writer Liz Rose at a piano after school in about fifteen minutes' },
      { story: 'shouldve-said-no-written-in-20-minutes', quote: 'It literally took me just 20 minutes to write' },
      { story: 'the-getaway-car-bridge-written-in-under-30-seconds-on-camera', quote: 'Taylor wrote and produced Getaway Car with Jack Antonoff, and its bridge came together in under 30 seconds during a studio session she happened to be recording on her phone' },
    ],
    rows: [
      { story: 'the-math-class-idea-behind-tim-mcgraw', label: 'Tim McGraw', say: 'started in math class, then finished at a piano in about fifteen minutes' },
      { story: 'shouldve-said-no-written-in-20-minutes', label: "Should've Said No", say: '20 minutes' },
      { story: 'the-getaway-car-bridge-written-in-under-30-seconds-on-camera', label: 'The Getaway Car bridge', say: 'under 30 seconds, and her phone was recording' },
    ],
    own: { "should've": THE_SONG, said: THE_SONG },
    wordings: [
      { open: 'Some people need an hour to answer a text. Meanwhile, at Taylor\'s:', close: 'Which one holds up best?' },
      { open: 'For anyone who has been rewriting the same email all morning, this is how long these took her:' },
    ],
  },
  {
    id: 'how-old-when-written', type: 'timeline', dates: 'none', why: 'The debut album gets little love, and the people who do love it like to defend it.',
    facts: [
      { story: 'the-outside-written-at-12', quote: 'She wrote it at 12, not long after picking up her first guitar — one of the very first songs she ever finished' },
      { story: 'a-place-in-this-world-written-at-13', quote: 'She wrote it at 13 while still living in Pennsylvania' },
      { story: 'our-song-talent-show', quote: 'a talent-show number she wrote alone as a ninth-grader' },
      { story: 'the-math-class-idea-behind-tim-mcgraw', quote: 'She started singing "When you think Tim McGraw" to herself in freshman-year math class' },
    ],
    rows: [
      { story: 'the-outside-written-at-12', label: 'The Outside', say: '12' },
      { story: 'a-place-in-this-world-written-at-13', label: 'A Place in This World', say: '13' },
      { story: 'our-song-talent-show', label: 'Our Song', say: 'ninth grade, for a talent show' },
      { story: 'the-math-class-idea-behind-tim-mcgraw', label: 'Tim McGraw', say: 'freshman year, and it started in math class' },
    ],
    own: { outside: THE_SONG, place: THE_SONG, this: THE_SONG, world: THE_SONG, our: THE_SONG, song: THE_SONG },
    wordings: [
      { open: 'How old Taylor was when she wrote these:', close: 'Which debut song do you never skip?' },
      { open: 'The debut album came out in 2006, but some of it is older than that:', close: 'The Outside is one of the first songs she ever finished.' },
    ],
  },
  {
    id: 'christmas-tree-farm', type: 'question', season: ['12-10', '12-25'], why: 'These two songs are on everywhere this week.',
    facts: [
      { story: 'christmas-tree-farm-single', quote: 'written December 1, vocals recorded December 2, a choir session December 3, out December 6' },
      { story: 'christmas-tree-farm-single', quote: 'cut entirely from real Taylor-family home movies' },
      { story: 'christmas-tree-farm-single', quote: 'a young Taylor unwrapping her first guitar on Christmas morning' },
      { story: 'holiday-collection-ep', quote: '"Christmases When You Were Mine" (co-written with Liz Rose and Chapman)' },
    ],
    own: { tree: THE_SONG, farm: THE_SONG, eve: 'the night before Christmas, no claim about her' },
    wordings: [
      { open: 'She wrote Christmas Tree Farm on December 1, 2019, and it was out on December 6. The video is real family home movies, with little Taylor unwrapping her first guitar on Christmas morning.\n\nIs that the one on repeat at your house, or is it "Christmases When You Were Mine"?' },
      { open: 'Christmas Tree Farm, start to finish: written December 1, vocals December 2, choir December 3, out December 6.\n\nMeanwhile some people start wrapping presents on Christmas Eve.' },
    ],
  },
  {
    id: 'the-best-day', type: 'question', season: ['12-14', '12-26'], why: 'A true Christmas story, and it needs no question to be worth reading.',
    facts: [
      { story: 'the-best-day-a-secret-christmas-gift-for-her-mom', quote: "without her mother knowing, then unveiled it on Christmas Eve alongside a home video she'd edited herself from family footage" },
      { story: 'the-best-day-a-secret-christmas-gift-for-her-mom', quote: 'the song had to come out of the Fearless Tour setlist because, as Andrea put it, "I kept breaking down" backstage' },
    ],
    own: { day: THE_SONG },
    wordings: [
      { open: 'The Best Day was a Christmas present. She recorded it without her mom knowing, then showed it to her on Christmas Eve with a home video she had edited herself.\n\nLater it had to come off the Fearless Tour setlist, because Andrea kept breaking down backstage.' },
      { open: 'Hard to beat The Best Day as a present: recorded in secret, given to her mom on Christmas Eve, home video included.\n\nIf your mom had a Taylor song, which one would it be?' },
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
      { open: "'tis the damn season and dorothea are one story from both ends: Dorothea home for the holidays, and the one who stayed.\n\nSo do those two end up together or not?" },
      { open: "Good week to play these back to back. 'tis the damn season is Dorothea, home for the holidays. dorothea is sung by the one who stayed. One story, both ends." },
    ],
  },
];
