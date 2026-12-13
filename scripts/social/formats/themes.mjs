// What a carousel can be about. Each theme is a question to the archive, answered by the stories whose
// headline fits (`title`) in one of its categories. `cover` and `line` (in the caption) may hold no
// name, number or big claim that not every story says: lib/carousel-facts.mjs refuses the piece otherwise.
/** Ten weeks before a theme comes back, also one that was refused. */
export const THEME_REST_DAYS = 70;

export const THEMES = Object.freeze([
  { id: 'opening-nights', categories: ['tour'], title: /\b(?:Tour|leg) (?:opens|kicks off)\b/, cover: 'Opening nights', line: 'the lights go down, the scream goes up, and a new tour begins.' },
  { id: 'closing-nights', categories: ['tour', 'business'], title: /\b(?:final (?:bow|show)|closes|goodbye)\b/i, cover: 'How a tour says goodbye', line: 'nobody is ready for the night the tour packs up.' },
  { id: 'release-days', categories: ['music', 'release', 'business'], title: /\b(?:Showgirl released|sister arrives|pop reinvention|heartbreak in every genre|sleepless nights|secret double album|Fearless arrives)\b/, cover: 'Album release days', line: 'a new album, a whole new world to move into.' },
  { id: 'record-book', categories: ['business', 'music', 'release', 'tour'], title: /\brecord\b(?! of)/i, cover: 'The record book', line: 'somebody keep the record book open, she is not done writing in it.' },
  { id: 'chart-days', categories: ['business'], title: /\bNo\. 1\b|\btop of the (?:chart|Hot 100)|top 1[02]\b/, cover: 'Chart days', line: 'refreshing the charts is a hobby and these are the trophies.' },
  { id: 'trophy-nights', categories: ['business', 'music'], title: /\b(?:wins?|award|Artist of the Decade|Album of the Year|Entertainer of the Year|Woman of the Year)\b/i, not: /nominat|nod\b|zero wins/i, cover: 'Trophy nights', line: 'the envelope, the gasp, the speech we can quote in our sleep.' },
  { id: 'award-night-looks', categories: ['fashion', 'business'], title: /\b(?:gown|look|cape|skirt|pantsuit|bob|corset|Schiaparelli)\b.*\b(?:Grammys|VMAs|AMAs|CMAs|Golden Globes|American Music Awards|Entertainer of the Year)|^2024 VMAs red carpet/, cover: 'Award night looks', line: 'the carpet before the show is a show.' },
  { id: 'eras-tour-outfits', categories: ['fashion'], title: /\b(?:set|for (?:Speak Now|folklore|evermore|Red|Midnights)|reputation catsuit.*)$|reputation catsuit/, cover: 'What she wore on the Eras Tour', line: 'one closet, so many eras, and we know each look by heart.' },
  { id: 'announcements', categories: ['release', 'music'], title: /\bannounce[sd]?\b/, cover: 'The moment we found out', line: 'where you were when she told us is a core memory.' },
  { id: 'music-videos', categories: ['release', 'music', 'fashion'], title: /\bvideo\b|short film/i, cover: 'Press play', line: 'a music video night, with notes.' },
  { id: 'song-stories', categories: ['music'], title: /^(?:no body, no crime|marjorie|willow|tolerate it|'tis the damn season|22|The Man|Long Live|New Romantics|Clean|All Too Well|illicit affairs|Lover), /, cover: 'The story behind the song', line: 'you know the words. here is where they came from.' },
  { id: 'taylors-versions', categories: ['release', 'business', 'music'], title: /\(Taylor's Version\)/, cover: "The Taylor's Version files", line: 'her songs, her way, with a bow.' },
  { id: 'big-stages', categories: ['tour', 'music'], title: /\b(?:Wembley|Hyde Park|Gillette|Madison Square|MCG|Staples Center|Grand Ole Opry|Houston|Shanghai|Toronto)\b/, cover: 'Rooms she filled', line: 'some rooms remember who sang in them.' },
  { id: 'surprises', categories: ['release', 'business', 'music', 'fashion', 'sighting'], title: /\b(?:surprises?|secret)\b/i, cover: 'She loves a surprise', line: 'sleep is a risk when you love someone this sneaky.' },
  { id: 'fan-days', categories: ['tour', 'release', 'sighting'], title: /Taylor City|renames itself|friendship bracelets|Swift Quake|Secret Sessions|meet-and-greet|listening parties/, cover: 'What the fans did', line: 'we are a lot and i would not change a thing.' },
]);
