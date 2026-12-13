// The names the link engine can join two stories by, each with its type. `[name, options]`:
//   also    other full spellings, as telling as the name itself
//   short   spellings other people and places share ("Abigail", "Wembley"), or true when the
//           name itself is one ("Nelly"). A short spelling counts only when the same story also
//           has a full one, or when its own sentence holds a word of `when`.
//   loose   spellings too vague to join anything, which still block "the first" and "the last"
// Matching is whole-word and case-sensitive (./vocabulary.mjs, which also drops a name that runs
// on into another one: "Wembley Arena", "Abigail Spencer"). A one-word spelling must be short or
// stand in ONE_OF_A_KIND. Songs come from supabase/seed/tracks. A missing name costs a link,
// never a fact. Cities, albums and streaming services are left out: too big to say anything.

/** One word, one meaning. */
export const ONE_OF_A_KIND = [
  'Beyoncé', 'HAIM', 'sombr', 'Sounwave', 'SNL', 'JetBlue', 'Ticketmaster', 'KaufmanFranco',
  'Grammys', 'Emmys', 'Oscars', 'CMAs', 'ACMs', 'VMAs', 'AMAs', 'BBMAs', 'BRITs', 'NSAI',
];

const person = [
  ['Karlie Kloss'], ['Brad Paisley'], ['Tim McGraw', { short: true, when: /Faith Hill|\bduet\b|Soul2Soul|\b(?:singer|superstar|joins?|joined|invites?|invited|alongside)\b/ }],
  ['Faith Hill'], ['George Strait'], ['Rascal Flatts'], ['Ed Sheeran'], ['Selena Gomez'], ['Gigi Hadid'], ['Blake Lively'],
  ['Ryan Reynolds'], ['Emma Stone'], ['Zac Efron'], ['Dianna Agron'], ['Nelly', { short: true, when: /\brapper\b|Hot in Herre|St\. Louis/ }],
  ['Def Leppard'], ['Dave Grohl'], ['Kobe Bryant'], ['Ellen DeGeneres', { loose: ['Ellen'] }], ['Caitlin Clark'], ['Sabrina Carpenter'],
  ['Beyoncé'], ['Ice Spice'], ['Katy Perry'], ['Shawn Mendes'], ['Niall Horan'], ['Robbie Williams'], ['Idris Elba'], ['James Corden'],
  ['Andrew Lloyd Webber'], ['Dolly Parton'], ['Shania Twain'], ['Phil Collins'], ['Randy Newman'], ['Gracie Abrams'], ['Phoebe Bridgers'],
  ['Maren Morris'], ['Greta Lee'], ['Adam Scott', { short: true, when: /\bactor\b|Severance|Parks and Recreation/ }], ['Charles Barkley'],
  ['Tom Cruise'], ['Brad Pitt'], ['Dakota Johnson'], ['Colin Farrell'], ['Bebe Rexha'], ['Maya Hawke'],
  ['Prince William', { short: true, when: /Wembley|\broyals?\b|Prince of Wales|\bselfie\b/ }], ['Emmitt Smith'], ['Richard Marx'],
  ['Colin Jost'], ['Michael Che'], ['Julia Roberts'], ['Greta Gerwig'], ['Mariska Hargitay'], ['Lainey Wilson'], ['Miranda Lambert'],
  ['Keith Urban'], ['Garth Brooks'], ['Kenny Chesney'], ['Willie Nelson'], ['Brooks & Dunn'], ['Vince Gill'], ['Alison Krauss'],
  ['Stevie Nicks'], ['Paul McCartney'], ['Elton John'], ['Paul Simon'], ['Stevie Wonder'], ['Carole King'], ['James Taylor'],
  ['Carly Simon'], ['Barbra Streisand'], ['Cher', { short: true, when: /\bsinger\b|Turn Back Time|Sonny/ }], ['Adam Sandler'],
  ['Bradley Cooper'], ['Hugh Grant'], ['Robert Pattinson'], ['Lena Dunham'], ['Serena Williams'], ['Cara Delevingne'], ['Martha Hunt'],
  ['Kendall Jenner'], ['Hailee Steinfeld'], ['Camila Cabello'], ['Charli XCX'], ['Zoë Kravitz'], ['Lana Del Rey'], ['Lady Gaga'],
  ['Billie Eilish'], ['Olivia Rodrigo'], ['Jason Kelce'], ['Donna Kelce'], ['Kylie Kelce'], ['Patrick Mahomes'], ['Brittany Mahomes'],
  ['Este Haim'], ['Alana Haim'], ['HAIM', { also: ['Haim sisters'], loose: ['Haim'] }],
  ['Abigail Anderson', { short: ['Abigail'], when: /["']Fifteen["']|\bbest friend Abigail\b/ }], ['Tom Odell'], ['Jodie Turner-Smith'], ['Graham Norton'],
  ['Jimmy Fallon'], ['Seth Meyers'], ['Stephen Colbert', { short: ['Colbert'] }], ['Jimmy Kimmel', { short: ['Kimmel'] }], ['Zane Lowe'],
  ['The Beatles', { also: ['the Beatles'] }], ['Rihanna', { short: true, when: /\bsinger\b|Fenty|["']Diamonds["']/ }],
  ['Adele', { short: true, when: /\bsinger\b|["'](?:Hello|Someone Like You|Easy on Me)["']/ }], ['Marilyn Monroe'], ['Cillian Murphy'],
  ['Domhnall Gleeson'], ['Lewis Capaldi'], ['Bonnie Hunt'], ['sombr'], ['Olivia Benson', { short: true, when: /\bcats?\b/ }], ['Joey King'],
  ['Presley Cash'], ["Dylan O'Brien"], ['Sadie Sink'], ['Laura Dern'], ['Colman Domingo'], ['Charlize Theron'], ['Harvey Mason Jr.'],
  ['Emma Watson'], ['Mick Jagger'], ['Steven Tyler'], ['Justin Timberlake'],
];

const collaborator = [
  ['Jack Antonoff'], ['Aaron Dessner'], ['Max Martin'], ['Shellback', { short: true, when: /Max Martin|\bproduc\w+/ }], ['Liz Rose'],
  ['Nathan Chapman'], ['Bon Iver', { also: ['Justin Vernon'] }], ['Post Malone'], ['Florence Welch'], ['Kendrick Lamar'],
  ['St. Vincent', { short: true, when: /Annie Clark|Antonoff|\bguitar\w*/ }], ['Imogen Heap'], ['Ryan Tedder'], ['Joel Little'], ['Marcus Mumford'],
  ['Sounwave'], ['Gary Lightbody'], ['The Civil Wars', { short: true, when: /Safe & Sound|\bduo\b/, loose: ['Civil Wars'] }], ['Colbie Caillat'],
  ['Chris Stapleton'], ['Joseph Kahn'], ['Rodrigo Prieto'], ['Emmanuel Lubezki', { short: ['Lubezki'] }], ['Sam Wrench'],
  ['Mandy Moore', { short: true, when: /\bchoreograph\w+/ }], ['Joseph Cassell Falconer', { also: ['Joseph Cassell'] }], ['Pat McGrath'],
  ['Lorrie Turk'], ['Beth Garrabrant'], ['Mert Alas and Marcus Piggott', { also: ['Mert and Marcus', 'Mert & Marcus'] }],
  ['Sugarland', { short: true, when: /\bduo\b|Jennifer Nettles/ }], ['Trey Fanjoy'],
];

const venue = [
  ['Madison Square Garden', { loose: ['MSG', 'the Garden'] }], ['Arrowhead Stadium', { short: ['Arrowhead'], when: /Chiefs|Kansas City/ }], ['Bridgestone Arena'],
  ['Wembley Stadium', { short: ['Wembley'] }], ['SoFi Stadium', { short: ['SoFi'] }], ['Gillette Stadium'], ['MetLife Stadium'],
  ['Staples Center', { also: ['Crypto.com Arena'] }], ['Tokyo Dome'], ['Hollywood Bowl'], ['Grand Ole Opry', { loose: ['Opry'] }], ['Bluebird Cafe', { loose: ['Bluebird'] }],
  ['Grammy Museum'], ['Academy Museum of Motion Pictures', { also: ['Academy Museum'] }], ['Museum of Fine Arts'],
  ['Electric Lady Studios', { short: ['Electric Lady'] }], ['Long Pond', { short: true, when: /folklore|Dessner|\bstudio\b/ }], ['Times Square'],
  ['Central Park', { short: true, when: /New York|Manhattan/ }], ['Yankee Stadium'], ['Hyde Park', { short: true, when: /London|British Summer Time/ }],
  ['O2 Arena', { loose: ['the O2'] }], ['Superdome', { short: true, when: /New Orleans/ }], ['Oheka Castle', { loose: ['Oheka'] }], ['Beverly Hilton'], ['Radio City Music Hall', { loose: ['Radio City'] }],
  ['Stonewall Inn', { loose: ['Stonewall'] }], ['State Farm Stadium'], ['Preservation Hall'], ['Peacock Theater'], ['Troubadour', { short: true, when: /West Hollywood|Los Angeles/ }],
  ['Largo', { short: true, when: /Los Angeles|Coronet/ }], ['Rock & Roll Hall of Fame', { short: ['Rock Hall'] }], ['Anfield', { short: true, when: /Liverpool/ }],
  ['Murrayfield', { short: true, when: /Edinburgh/ }], ['BC Place'], ['Arthur Ashe Stadium', { loose: ['Arthur Ashe'] }], ['Victoria and Albert Museum', { also: ['Victoria & Albert Museum'], short: ['V&A'] }],
  ['Cornelia Street', { short: true, when: /West Village|\b(?:apartment|townhouse|rented)\b/ }], ['MGM Grand Garden Arena', { loose: ['MGM Grand'] }], ['Dolby Theatre'],
  ['Beacon Theatre'], ['Watch Hill', { short: true, when: /Rhode Island/ }], ['High Line', { short: true, when: /New York|Manhattan/ }], ['Music City Center'],
  ['Sundance Film Festival', { short: ['Sundance'], when: /Park City|\bfestival\b/ }],
];

/** A label's name is also a surname, a first name and a town: it counts beside a word for clothes. */
const WORN = /\b(?:dress(?:es)?|gowns?|wore|wears?|wearing|worn|couture|jackets?|coats?|boots?|heels|sandals|shoes|bags?|suits?|skirts?|shorts|jumpsuit|bodysuit|runway|collection|designers?|custom)\b/;
const label = (name, options = {}) => [name, { short: true, when: WORN, ...options }];

const designer = [
  ['Oscar de la Renta'], ['Christian Dior', { short: ['Dior'], when: WORN }], label('Versace', { also: ['Atelier Versace'] }), label('Valentino', { also: ['Valentino Garavani'] }),
  label('Chanel'), label('Balmain'), ['Roberto Cavalli', { short: ['Cavalli'], when: WORN }], ['Alberta Ferretti', { short: ['Ferretti'], when: WORN }], label('Etro'),
  label('Schiaparelli'), ['Vivienne Westwood'], ['Reem Acra'], ['J. Mendel'], ['Elie Saab'], ['Jenny Packham'], ['Julien Macdonald'], ['Zuhair Murad'],
  ['David Koma'], label('Gucci'), ['Louis Vuitton'], label('Ashish'), label('Jessica Jones'), ['Nicole + Felicia'], label('Zimmermann'),
  ['Christian Louboutin', { short: ['Louboutin'], when: WORN }], ['Jimmy Choo'], ['Lorraine Schwartz'], ['Mary Katrantzou'], label('Erdem'), ['Taller Marmo'], ['Raisa Vanessa'],
  label('Costarellos'), label('Markarian'), ['Stella McCartney'], label('Alaïa'), label('Free People'), ['Ralph Lauren', { also: ['Polo Ralph Lauren'] }], ['Hervé Léger'],
  ['KaufmanFranco'], ['Johanna Ortiz'], ['Elena Velez'], label('Prada'), ['Miu Miu'], ['Tommy Hilfiger'], ['Bob Mackie'],
];

// "Entertainer of the Year" is missing on purpose: the CMA and the ACM each give one.
const award = [
  ['Grammys', { also: ['Grammy Awards'], short: ['Grammy'], when: /\b(?:nominat\w+|won|wins?|awards?)\b/i }], ['CMA Awards', { also: ['CMAs', 'Country Music Association Awards'], short: ['CMA'] }],
  ['ACM Awards', { also: ['ACMs', 'Academy of Country Music Awards'], short: ['ACM'] }], ['VMAs', { also: ['MTV Video Music Awards'], short: ['VMA'], loose: ['Video Music Awards'] }],
  ['American Music Awards', { also: ['AMAs'], short: ['AMA'] }], ['Billboard Music Awards', { also: ['BBMAs'] }], ['Golden Globes', { also: ['Golden Globe'] }], ['BRIT Awards', { also: ['BRITs'], loose: ['Brit Awards', 'Brits'] }],
  ['Emmys', { also: ['Emmy Awards'], short: ['Emmy'], when: /\b(?:nominat\w+|won|wins?|awards?)\b/i }], ['Nashville Songwriters Hall of Fame'], ['Songwriters Hall of Fame'],
  ['iHeartRadio Music Awards', { also: ['iHeartRadio Awards'] }], ['Teen Choice Awards'], ["Kids' Choice Awards"], ['CMT Music Awards', { also: ['CMT Awards'], loose: ['CMT'] }], ['Met Gala'],
  ['Oscars', { also: ['Academy Awards'], loose: ['Oscar'] }], ['Pinnacle Award'], ['Horizon Award'], ['Sherry Lansing Leadership Award'], ['Critics Choice Awards'],
  ['NSAI', { also: ['Nashville Songwriters Association International'] }],
];

// No newspapers, magazines or streaming services: two stories in one outlet share a reporter, not a subject.
const brand = [
  ['Saturday Night Live', { also: ['SNL'] }], ['Law & Order: SVU', { also: ['Law & Order: Special Victims Unit'], loose: ['SVU', 'Law & Order'] }],
  ['CSI', { short: true, when: /\b(?:episode|guest|acting|CBS)\b/ }], ['New Girl', { short: true, when: /\b(?:episode|cameo|sitcom)\b|Zooey/ }], ['The Ellen DeGeneres Show', { loose: ['Ellen'] }],
  ['Good Morning America', { short: ['GMA'] }], ["Victoria's Secret"], ['Big Machine'], ['Ticketmaster'], ['Tight End University'], ['New Heights', { short: true, when: /\bpodcast\b/ }],
  ['Super Bowl'], ['Toy Story 5'], ['JetBlue'], ['Coachella', { short: true, when: /\bfestival\b|\bheadlin\w+/ }], ['Stanley Cup'],
];

/** Places as big as a city. A live item lists them among its names; they join nothing. */
export const TOO_BIG = ['Las Vegas', 'New Orleans', 'Buenos Aires', 'Rhode Island', 'Los Angeles', 'United States', 'Hong Kong', 'Rio de Janeiro', 'Kansas City'];

/** Names that join two stories truthfully and still make a bad post: a past relationship or a feud. */
export const PAST_ROMANCES = [
  'Joe Jonas', 'Taylor Lautner', 'Lautner', 'John Mayer', 'Jake Gyllenhaal', 'Gyllenhaal', 'Conor Kennedy', 'Harry Styles', 'Calvin Harris', 'Tom Hiddleston', 'Hiddleston',
  'Hiddleswift', 'Joe Alwyn', 'Alwyn', 'William Bowery', 'Matty Healy', 'Healy', 'Lucas Till', 'Cory Monteith', 'Haylor',
];
export const FEUDS = ['Kanye', 'Ye', 'Kim Kardashian', 'Kardashian', 'Scooter Braun', 'Scooter', 'Braun', 'Scott Borchetta', 'Borchetta'];
export const NOT_A_LINK = [...PAST_ROMANCES, ...FEUDS, 'Kanye West'];

const typed = (type, rows) =>
  rows.map(([name, { also = [], short = [], when = null, loose = [] } = {}]) => ({
    type, name, when, loose,
    full: short === true ? also : [name, ...also],
    short: short === true ? [name] : short,
  }));

export const ENTITIES = [
  ...typed('collaborator', collaborator),
  ...typed('person', person),
  ...typed('venue', venue),
  ...typed('designer', designer),
  ...typed('award', award),
  ...typed('brand', brand),
];
