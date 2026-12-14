// What a reel leaves alone although the archive may tell it: old quarrels, and what nobody wants under a drum
// beat. On top of the studio's own rules (studio/standing.mjs), which decide what is settled and what is sensitive.
import { storyFault } from '../studio/standing.mjs';
import { politicalSource, storyTopic } from '../studio/topics.mjs';

/** Old quarrels: nothing an account that nobody reads first should stir up. The people anywhere in a record, the words where they are shown. */
const RIVALS = /\b(?:Kanye|Kardashian|Scooter|Borchetta|Calvin Harris|Damon Albarn)\b/i;
const QUARREL = /\b(?:feud\w*|beef|diss(?:es|ed|ing)?|backlash|controvers\w+|lawsuit|sue[sd]?|snub\w*|slam(?:s|med)|claps? back|masters|outrage|boycott\w*|fell out|falling out|friendship it ended|cut(?:s|ting)? ties|(?:answers?|responds? to|takes? on|calls? out) (?:a |her |the )?(?:critics?|haters?|naysayers)|critic[’']s (?:review|column)|ends? (?:her |his )?silence|breaks? (?:her |his )?silence)\b/i;
/** Death, illness and violence, a song's as well as a family's. */
const HEAVY = /\b(?:murder\w*|health|tributes?|memorial\w*|hospitals?|hospitali[sz]\w+|funeral|widow\w*|grie(?:f|v\w+)|mourn\w*|late (?:grand)?(?:mother|father)|grand(?:mother|father|ma|pa)(?:[’']s)?|passed away|her death|cancer|stillb\w+|miscarr\w+|tumou?r|overdose|suicid\w+)\b/i;
/** "The late Somebody", but not the late show, night or October; and "her late friend". */
const LATE = /\b(?:[Tt]he|[Hh]er|[Hh]is|[Tt]heir|[Tt]o) [Ll]ate (?!(?:Late|Show|Night|January|February|March|April|May|June|July|August|September|October|November|December|Spring|Summer|Autumn|Fall|Winter)\b)(?:[A-Z]|(?:great )?(?:singer|rapper|star|legend|icon|actor|actress|musician|producer|songwriter|friend|fan|husband|wife|uncle|aunt|cousin|mom|dad|grandma|grandpa)\b)/;
/** Making up with somebody is the old quarrel again when it is one of these, or an ex. */
const RECONCILED = /\breuni(?:t\w+|ons?)\b.*\b(?:Karlie|Kloss|Blake Lively|Baldoni|Katy Perry|Olivia Rodrigo|Demi Lovato|Nicki Minaj|Abigail|Big Machine|ex(?:es)?|family)\b|\b(?:Karlie|Kloss|Blake Lively|Baldoni|Katy Perry|Olivia Rodrigo|Demi Lovato|Nicki Minaj|Abigail|Big Machine|ex(?:es)?|family)\b.*\breuni(?:t\w+|ons?)\b/i;
/** The song is about an affair, and so is every story about it. */
const AFFAIR = /^\W*illicit affairs\b/i;
/** A story about a heart that was broken, told as such. */
const HEARTBREAK = /\b(?:heartbreaks?|heartbroken|break-?ups?|broke up|cheat(?:s|ed|ing)?|jilted|ex-(?:boyfriend|lover)s?|past (?:love|romance)s?)\b/i;
/** Losing, and the complaints around her: prices, planes, being left out. */
const SOUR = /\b(?:emissions?|carbon|private jets?|zero wins|goes? 0-for|0-for-\d|shut out|(?:comes?|came|finish\w+|in) second (?:to|behind)|runner-up|(?:is|are|was|were|gets?|got|been) (?:cut|dropped|left) (?:from|out|off)|cut from (?:the|an?|her) (?:album|set|setlist|tracklist|film|show|lineup|list)|(?:ticket )?prices? (?:spark|anger|outrage)\w*|price (?:hikes?|goug\w+)|sparks? (?:anger|fury|criticism)|anger(?:s|ed)?|angry|loses|lost to)\b/i;

/** Not only the worst of it: what no fan is glad to see in a round-up, or as one of the stories that show the site. */
const DOWN = /\b(?:ends? (?:taylor|her|its)|los(?:es?|ing|t)|beat(?:s|en)?|over taylor|overt(?:akes?|ook)|falls|fell|slid(?:es?)?|slips?|drops? (?:from|to|out)|dethron\w*|snub\w*|miss(?:es|ed)|critici\w+|slams?|mocks?|jab|questions|behind|no longer|walks? back|rejects?|0 for|cancel\w*|shut out|wouldn[’']t|backlash|too [“"]?poor|boo(?:s|ed)|flops?|protest|leaks?|double standard|death|attack)\b/i;
const DOWN_LEAD = /\b(?:taylor (?:was |came |in )?second|runner-up|hasn[’']t topped|lost to)\b/i;

/** Song titles that are no words to open a film on: they swear, name somebody else, or sound like bad news to who does not know the song. */
const SWEARS = /(?<!\p{L})(?:slut\p{L}*|shit\p{L}*|bullshit|fuck\p{L}*|bitch\p{L}*|whore\p{L}*|asshole\p{L}*|damn|goddamn)(?!\p{L})/iu;
const SOMEBODY_ELSE = /\b(?:Elizabeth Taylor|Clara Bow|Tim McGraw)\b|[“"‘'](?:Dear John|Peter|Robin|Cassandra|Betty|Dorothea|Marjorie|Ronan)[”"’']/i;
const SOUNDS_BAD = /[“"‘'](?:Wood|Cancelled!?|Guilty as Sin\??|Fresh Out the Slammer|Death by a Thousand Cuts|no body, no crime|High Infidelity|Down Bad|I Did Something Bad|Bad Blood)[”"’']/i;
/** True for an opening that a stranger would take for something else. The story may still be a card, where its whole headline explains it. */
export const misread = (text) => [SWEARS, SOMEBODY_ELSE, SOUNDS_BAD].some((list) => list.test(text));

/** A quoted title is a name and tells no story: “Heartbreak Prince” may be named. */
const unquoted = (text) => String(text ?? '').replace(/[“"][^”"]+[”"]/g, ' ').replace(/\bHeartbreak (?:Prince|Is the National Anthem)\b/gi, ' ');

export const happy = ({ title, lead }) => !DOWN.test(unquoted(title)) && !DOWN_LEAD.test(unquoted(lead));

/** Why a story's words are nothing for a reel, or null. `page` is for scenes that open the story, where its whole text can be read. */
export function unwanted({ title, summary, body }, { page = false } = {}) {
  const everything = [title, summary, body].flat().join(' ');
  const shown = `${title}. ${summary ?? ''}`;
  const told = unquoted(shown);
  for (const [what, hit] of [
    ['stirs an old quarrel', RIVALS.exec(everything) ?? QUARREL.exec(shown) ?? RECONCILED.exec(shown)],
    ['is too heavy for a reel', HEAVY.exec(page ? everything : shown) ?? LATE.exec(page ? everything : shown)],
    ['is a story of heartbreak', AFFAIR.exec(title) ?? HEARTBREAK.exec(told)],
    ['is no happy news', SOUR.exec(told)],
  ]) if (hit) return `${what}: "${hit[0]}"`;
  return null;
}

/** What the film must not even show in passing, in a search list or on an era's page: the words a card prints. */
export const offScreen = ({ title, summary }) => unwanted({ title, summary });

const political = (sources = []) => (politicalSource(sources) ? 'is filed under politics' : null);

/** Why a vault story may not be used, or null. `record` is the studio's (studio/archive.mjs). */
export const refused = (record, { page = false } = {}) => storyFault(record, { wholePage: page }) ?? unwanted(record, { page }) ?? political(record.sources);

/**
 * The same question for an item of the live feed. The studio has no record of it, and whether it may be called
 * true is settled by its status and the outlet that is named (links/stories.mjs); the topics are the same.
 */
export function refusedLive(story, sources = []) {
  const record = { title: story.title, summary: story.lead, body: story.body, sources };
  const topic = storyTopic(record);
  return (topic && `touches ${topic.topic}: "${topic.match[0].trim()}"`) ?? unwanted(record) ?? political(sources);
}
