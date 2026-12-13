// The names the link engine can join two stories by, each with its type. `[name]` or
// `[name, ...other spellings]`; matching is whole-word and case-sensitive, so a spelling is
// listed only when it cannot mean something else. Songs and albums are not here: they come
// from supabase/seed/tracks (./vocabulary.mjs). Add a name when a story brings in someone new;
// a live item's own `entities` are used as well, so a missing name costs a link, never a fact.

const person = [
  ['Karlie Kloss'], ['Brad Paisley'], ['Tim McGraw'], ['Faith Hill'], ['George Strait'], ['Rascal Flatts'],
  ['Ed Sheeran'], ['Selena Gomez'], ['Gigi Hadid'], ['Blake Lively'], ['Ryan Reynolds'], ['Emma Stone'],
  ['Zac Efron'], ['Dianna Agron'], ['Nelly'], ['Def Leppard'], ['Dave Grohl'], ['Kobe Bryant'], ['Ellen DeGeneres'],
  ['Caitlin Clark'], ['Sabrina Carpenter'], ['Beyoncé'], ['Ice Spice'], ['Katy Perry'], ['Shawn Mendes'],
  ['Niall Horan'], ['Robbie Williams'], ['Idris Elba'], ['James Corden'], ['Andrew Lloyd Webber'], ['Dolly Parton'],
  ['Shania Twain'], ['Phil Collins'], ['Randy Newman'], ['Gracie Abrams'], ['Phoebe Bridgers'], ['Maren Morris'],
  ['Greta Lee'], ['Adam Scott'], ['Charles Barkley'], ['Tom Cruise'], ['Brad Pitt'], ['Dakota Johnson'],
  ['Colin Farrell'], ['Bebe Rexha'], ['Maya Hawke'], ['Prince William'], ['Emmitt Smith'], ['Richard Marx'],
  ['Colin Jost'], ['Michael Che'], ['Julia Roberts'], ['Greta Gerwig'], ['Mariska Hargitay'], ['Lainey Wilson'],
  ['Miranda Lambert'], ['Keith Urban'], ['Garth Brooks'], ['Kenny Chesney'], ['Willie Nelson'], ['Brooks & Dunn'],
  ['Vince Gill'], ['Alison Krauss'], ['Stevie Nicks'], ['Paul McCartney'], ['Elton John'], ['Paul Simon'],
  ['Stevie Wonder'], ['Carole King'], ['James Taylor'], ['Carly Simon'], ['Barbra Streisand'], ['Cher'],
  ['Adam Sandler'], ['Bradley Cooper'], ['Hugh Grant'], ['Robert Pattinson'], ['Lena Dunham'], ['Serena Williams'],
  ['Cara Delevingne'], ['Martha Hunt'], ['Kendall Jenner'], ['Hailee Steinfeld'], ['Camila Cabello'], ['Charli XCX'],
  ['Zoë Kravitz'], ['Lana Del Rey'], ['Lady Gaga'], ['Billie Eilish'], ['Olivia Rodrigo'], ['Jason Kelce'],
  ['Donna Kelce'], ['Kylie Kelce'], ['Patrick Mahomes'], ['Brittany Mahomes'], ['Este Haim'], ['Alana Haim'],
  ['HAIM', 'Haim sisters'], ['Abigail Anderson', 'Abigail'], ['Tom Odell'], ['Jodie Turner-Smith'], ['Graham Norton'],
  ['Jimmy Fallon'], ['Seth Meyers'], ['Stephen Colbert', 'Colbert'], ['Jimmy Kimmel', 'Kimmel'], ['Zane Lowe'],
  ['The Beatles', 'the Beatles'], ['Rihanna'], ['Adele'], ['Marilyn Monroe'],
  ['Cillian Murphy'], ['Domhnall Gleeson'], ['Lewis Capaldi'], ['Bonnie Hunt'], ['sombr'], ['Olivia Benson'],
  ['Lucas Till'], ['Joey King'], ['Presley Cash'], ['Dylan O’Brien'], ['Sadie Sink'], ['Laura Dern'], ['Colman Domingo'],
  ['Charlize Theron'], ['Harvey Mason Jr.'], ['Emma Watson'], ['Mick Jagger'], ['Steven Tyler'], ['Justin Timberlake'],
];

const collaborator = [
  ['Jack Antonoff'], ['Aaron Dessner'], ['Max Martin'], ['Shellback'], ['Liz Rose'], ['Nathan Chapman'],
  ['Bon Iver', 'Justin Vernon'], ['Post Malone'], ['Florence Welch'], ['Kendrick Lamar'], ['St. Vincent'],
  ['Imogen Heap'], ['Ryan Tedder'], ['Joel Little'], ['Marcus Mumford'], ['Phoebe Bridgers'], ['Sounwave'],
  ['Gary Lightbody'], ['The Civil Wars', 'Civil Wars'], ['Colbie Caillat'], ['Maren Morris'], ['Chris Stapleton'],
  ['Joseph Kahn'], ['Rodrigo Prieto'], ['Emmanuel Lubezki', 'Lubezki'], ['Sam Wrench'], ['Mandy Moore'],
  ['Joseph Cassell Falconer', 'Joseph Cassell'], ['Pat McGrath'], ['Lorrie Turk'], ['Beth Garrabrant'],
  ['Mert Alas and Marcus Piggott', 'Mert and Marcus', 'Mert & Marcus'], ['Sugarland'], ['Trey Fanjoy'],
];

const venue = [
  ['Madison Square Garden', 'at the Garden'], ['Arrowhead Stadium', 'Arrowhead'], ['Bridgestone Arena'],
  ['Wembley Stadium', 'Wembley'], ['SoFi Stadium', 'SoFi'], ['Gillette Stadium'], ['MetLife Stadium'],
  ['Staples Center', 'Crypto.com Arena'], ['Tokyo Dome'], ['Hollywood Bowl'], ['Grand Ole Opry'], ['Bluebird Cafe'],
  ['Grammy Museum'], ['Academy Museum of Motion Pictures', 'Academy Museum'], ['Museum of Fine Arts', 'MFA Boston'],
  ['Electric Lady Studios', 'Electric Lady'], ['Long Pond'], ['Times Square'], ['Central Park'], ['Yankee Stadium'],
  ['Hyde Park'], ['O2 Arena', 'the O2'], ['Superdome'], ['Oheka Castle'], ['Beverly Hilton'], ['Radio City Music Hall'],
  ['Stonewall Inn'], ['State Farm Stadium'], ['Preservation Hall'], ['Peacock Theater'], ['Troubadour'], ['Largo'],
  ['Rock & Roll Hall of Fame', 'Rock Hall'], ['Anfield'], ['Murrayfield'], ['BC Place'], ['Arthur Ashe Stadium', 'Arthur Ashe'],
  ['V&A'], ['Cornelia Street'], ['MGM Grand Garden Arena', 'MGM Grand'], ['Dolby Theatre'], ['Beacon Theatre'],
  ['Watch Hill'], ['High Line'], ['Music City Center'],
];

const city = [
  ['Nashville'], ['London'], ['Paris'], ['Tokyo'], ['Singapore'], ['Sydney'], ['Melbourne'], ['Boston'], ['Cleveland'],
  ['Houston'], ['Detroit'], ['Omaha'], ['Seattle'], ['Vienna'], ['Toronto'], ['Vancouver'], ['New Orleans'],
  ['Buenos Aires'], ['Shanghai'], ['Amsterdam'], ['Miami'], ['Las Vegas'], ['Indianapolis'], ['Belfast'], ['Munich'],
  ['Denver'], ['Rome'], ['Buffalo'], ['Wyomissing'], ['Hendersonville'], ['Sundance'],
];

const designer = [
  ['Oscar de la Renta'], ['Dior', 'Christian Dior'], ['Versace', 'Atelier Versace'], ['Valentino', 'Valentino Garavani'], ['Chanel'],
  ['Balmain'], ['Roberto Cavalli', 'Cavalli'], ['Alberta Ferretti', 'Ferretti'], ['Etro'], ['Schiaparelli'], ['Vivienne Westwood'],
  ['Reem Acra'], ['J. Mendel'], ['Elie Saab'], ['Jenny Packham'], ['Julien Macdonald'], ['Zuhair Murad'],
  ['David Koma'], ['Gucci'], ['Louis Vuitton'], ['Ashish'], ['Jessica Jones'], ['Nicole + Felicia'], ['Zimmermann'],
  ['Christian Louboutin', 'Louboutin'], ['Jimmy Choo'], ['Lorraine Schwartz'], ['Mary Katrantzou'], ['Erdem'],
  ['Taller Marmo'], ['Raisa Vanessa'], ['Costarellos'], ['Markarian'], ['Stella McCartney'], ['Alaïa'], ['Free People'],
  ['Ralph Lauren', 'Polo Ralph Lauren'], ['Hervé Léger'], ['KaufmanFranco'], ['Johanna Ortiz'], ['Elena Velez'], ['Prada'], ['Miu Miu'],
  ['Tommy Hilfiger'], ['Bob Mackie'],
];

const award = [
  ['Grammys', 'Grammy Awards', 'Grammy'], ['CMA Awards', 'CMAs', 'CMA', 'Country Music Association Awards'],
  ['ACM Awards', 'ACMs', 'ACM'], ['VMAs', 'MTV Video Music Awards', 'VMA'], ['American Music Awards', 'AMAs', 'AMA'],
  ['Billboard Music Awards', 'BBMAs'], ['Golden Globes', 'Golden Globe'], ['BRIT Awards', 'BRITs'], ['Emmys', 'Emmy'],
  ['Nashville Songwriters Hall of Fame'], ['Songwriters Hall of Fame'], ['iHeartRadio Music Awards', 'iHeartRadio Awards'],
  ['Teen Choice Awards'], ['Kids’ Choice Awards'], ['CMT Music Awards', 'CMT Awards'], ['Met Gala'],
  ['Oscars', 'Academy Awards', 'Oscar race'], ['Entertainer of the Year'], ['Pinnacle Award'], ['Horizon Award'],
  ['Sherry Lansing Leadership Award'], ['Critics Choice Awards'], ['NSAI', 'Nashville Songwriters Association International'],
];

// No newspapers, magazines or streaming services: two stories in one outlet share a reporter, not a subject.
const brand = [
  ['Saturday Night Live', 'SNL'], ['Law & Order: SVU', 'Law & Order'], ['CSI'], ['New Girl'], ['The Ellen DeGeneres Show', 'Ellen'],
  ['Good Morning America', 'GMA'], ['Victoria’s Secret'], ['Big Machine'], ['Ticketmaster'], ['Netflix'], ['Tight End University'], ['New Heights'],
  ['Super Bowl'], ['Toy Story 5'], ['JetBlue'], ['Coachella'], ['Stanley Cup'],
];

/** Names that join two stories truthfully and still make a bad post: a past relationship or a feud. */
export const PAST_ROMANCES = [
  'Joe Jonas', 'Taylor Lautner', 'John Mayer', 'Jake Gyllenhaal', 'Conor Kennedy', 'Harry Styles', 'Calvin Harris',
  'Tom Hiddleston', 'Joe Alwyn', 'William Bowery', 'Matty Healy',
];
export const FEUDS = ['Kanye West', 'Kim Kardashian'];
const BUSINESS_DISPUTES = ['Scooter Braun', 'Scott Borchetta'];
export const NOT_A_LINK = [...PAST_ROMANCES, ...FEUDS, ...BUSINESS_DISPUTES];

const typed = (type, rows) => rows.map(([name, ...aliases]) => ({ type, name, spellings: [name, ...aliases] }));

export const ENTITIES = [
  ...typed('collaborator', collaborator),
  ...typed('person', person),
  ...typed('venue', venue),
  ...typed('city', city),
  ...typed('designer', designer),
  ...typed('award', award),
  ...typed('brand', brand),
].filter((entity, index, all) => all.findIndex((other) => other.name === entity.name) === index);
