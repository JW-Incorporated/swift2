// The code gate on a caption that a model wrote (docs/social/captions.md). The model's own word counts for nothing:
// every figure, name, date and big claim has to be in one of the piece's stories, every line that states something has
// to name the passage it stands on, and stock phrases, made-up memories, lyrics and repeats are refused. The judge comes after this.
import { ngramOverlap } from '../../../packages/shared/src/voice/style-checks.ts';
import { checkOpeners, checkVoice, isWarningFinding } from '../check-drafts.mjs';
import { ALWAYS_NAMED, mixedUp } from '../lib/carousel-facts.mjs';
import { claimsIn, namesIn, numbersIn, wordsOf } from '../lib/carousel-words.mjs';
import { captionText, checkVoiceStyle } from '../lib/voice-gates.mjs';
import { CAPTION_FRAMES } from '../planner/captions.mjs';
import { LINES } from '../planner/lines.mjs';
import { unwanted } from '../planner/topics.mjs';
import { bannedIn } from '../planner/words-gate.mjs';
import { escapeRe } from '../links/text.mjs';
import { blockedTopic } from '../links/topics.mjs';

export const BOUNDS = Object.freeze({ lines: 3, line: 130, all: 230, emoji: 2, least: 25 });

/** What the old captions said, what the owner turned down, and the frames the judge marks down. */
const STOCK = [
  /come (?:wander|with me|along)|wander around|rabbit hole|(?:little )?drawer in my|did a (?:little )?flip|bookmark|thank me|lost (?:a|my) (?:whole )?(?:evening|afternoon|hour)|screen time/i,
  /core memory|rent[- ]free|hits? different|gets me every time|stop thinking about|goosebumps|chills|time is fake|it'?s giving|iconic|masterclass|chef'?s kiss|main character|say less|no notes|the way (?:she|this|that|i)\b|not me \w+ing|tell me you/i,
  /somebody hold me|hold my hand|i'?m on the floor|i'?m not (?:okay|ok|crying)|crying in the club|grab a snack|take my phone|buckle|a fan calendar|gold star|fight me|prove it|didn't happen|doing a lot of (?:the )?(?:work|heavy)|(?:not|no) (?:be )?taking questions|(?:this|that|a) hill\b|hill (?:i|to)\b|taking (?:other )?answers/i,
  /what did you open|where would you start|how many tabs|who (?:else )?remembers|where were you|which (?:one|look|era|story) is your(?:s| fav)|what(?:'s| is) your fav|thoughts\?|agree\?|let me know|in the comments|comment below|drop (?:your|a)|tag (?:a|your|the)|share this|send this|save this|link in bio|swipe|follow (?:us|for)|check out|dive in|dig in/i,
  /(?:that'?s|this is) (?:the whole|what|why|how) \w+ (?:is|was|means)|the rest is history|and the rest|a reminder that|here'?s (?:the|your) reminder|let that sink in|say it with me|read that again/i,
];
/** A line about the post itself ("the word i love most on the Fearless slide", "in this video"): talk about the thing. */
const META = /\b(?:this|that) (?:video|film|reel|clip|post|carousel|edit)\b|\b(?:the|this|that|each|every|first|last|next)(?: [\w'-]+)? slides?\b|\bon (?:the )?screen\b|\bin (?:the|this) (?:video|reel|clip|post)\b/i;
/** The account is a fan and no person: it has opinions and no past, no family and no diary. */
const BIOGRAPHY = [
  /\b(?:i|we) (?:was|were|went|saw|bought|cried|screamed|got|found|watched|made|typed|searched|spent|lost|woke|wore|drove|paid|stood|sang|grew|met|knew|had (?:a|the|my|tickets)|remember|used to)\b/i,
  /\bmy (?:mom|mum|mother|dad|father|sister|brother|friends?|best friend|boss|boyfriend|girlfriend|husband|wife|kids?|daughter|son|teacher|therapist|prom|wedding|school|job|ex|ticket|seat|childhood|birthday)\b/i,
  /\bwhen i (?:was|first|heard|saw)\b|\byears? old\b.*\bi\b/i,
];
/** "I Knew It, I Knew You" is a song: with a capital, and in a story. */
const inTitle = (hit, { sources }) => /^I \p{Lu}/u.test(hit) && sources.some((s) => s.text.includes(hit));
/** Claims about a record or a rank. "everyone" and "nobody" are how a fan talks; these are facts. */
const RANKS = new Set(['biggest', 'largest', 'highest', 'greatest', 'longest', 'youngest', 'oldest', 'fastest', 'first', 'last', 'only', 'most', 'record', 'all time', 'unprecedented', 'sold out', 'history', 'no one else']);
/** A "never" about her is a fact as well. */
const ABOUT_HER = /\b(?:she|taylor|her \w+) (?:has |had |would |will )?(?:never|always)\b/i;

const bare = (text) => wordsOf(text).join(' ');
const within = (part, whole) => bare(part) !== '' && ` ${bare(whole)} `.includes(` ${bare(part)} `);
const COMMON = new Set('taylor swift taylors with from that this they them their there then than have been were what when which into over about after before again song songs album albums tour show shows video night year years date title summary'.split(' '));
/** The words of a quote that carry something: a figure, or a word that is not in every second story. */
const telling = (text) => [...new Set([...numbersIn(text), ...wordsOf(text).map((w) => w.replace(/'s$/, '')).filter((w) => w.length > 3 && !COMMON.has(w))])];

/** A word without its ending, so that "wore boots" finds "wearing a boot". */
const stem = (word) => word.replace(/'s$/, '').replace(/(?:ings?|ed|es|s|ly)$/, '');
const stemsOf = (text) => new Set(wordsOf(text).map(stem));
const told = (word, stems) => stems.has(stem(word)) || (stem(word).length > 3 && [...stems].some((s) => s.length > 3 && (s.startsWith(stem(word)) || stem(word).startsWith(s))));
/** Does the line use something of these words? */
const uses = (line, words) => { const said = stemsOf(line); return telling(words).some((w) => told(w, said)); };

/** A line about somebody or with a figure states something, and has to say where it stands. */
const STATES = /\b(?:she|taylor|he|they|fans)(?:'s|'d|'re)?\b/i;
/** Who speaks of himself, or of what could be, states nothing. */
const IDLE = /\b(?:i|i'\w+|we|you|if|would|could|should|might|imagine|want|need|let|please)\b/i;
/** "on a plane", "in her kitchen": where, when and with whom is what a model makes up most easily. */
const AROUND = /\b(?:on|in|at|with|from|inside|under|during|after|before|into|by|near|for) (?:(?:a|an|the|her|his|their|some|one) )?([\p{L}'-]+)/giu;
const LOOSE = new Set('it that this them him her me us you all fun real purpose there here everyone everybody nobody everything anything nothing once ever now good sure love'.split(' '));

/**
 * Where each line stands. `from` is a passage of one of the stories, word for word, or empty for a line that is only
 * an opinion. What is left to the judge: a wrong verb ("she hated it"), and an opinion that hides a claim.
 */
function lineFaults(lines, sources) {
  const all = sources.map((s) => s.text).join('\n');
  const stems = stemsOf(all);
  const found = [];
  for (const { text, from } of lines) {
    if (from) {
      if (wordsOf(from).length < 2 || !sources.some((s) => within(from, s.text))) found.push(`the passage "${from}" is in none of the stories, word for word`);
      else if (!uses(text, from)) found.push(`nothing of the passage "${from}" is in the line "${text}"`);
    } else if (STATES.test(text) || numbersIn(text).length) found.push(`the line "${text}" states something and names no passage it stands on`);
    for (const clause of text.split(/[.,!?:]|\b(?:and|but|so|because) (?=i\b|you\b|we\b)/i)) {
      if (!STATES.test(clause) || IDLE.test(clause)) continue;
      for (const [said, word] of clause.matchAll(AROUND)) if (!LOOSE.has(word.toLowerCase()) && !told(word.toLowerCase(), stems)) found.push(`"${said}" is in none of the stories`);
    }
  }
  if (!lines.some(({ from }) => from)) found.push('no line stands on a detail of the stories');
  return found;
}

/** A site cut is a film about something: its caption has to touch an era it shows or a headline on its cards. */
const filmFaults = (text, film) => (!film || uses(text, [...film.eras, ...film.headlines].join(' ')) ? [] : ['it has nothing to do with what the film shows: take the detail from one of its headlines']);

/** The planner's own words on screen ("you zoomed in, right?") are no detail: only a story's are. */
const FRAME_WORDS = new Set(Object.values(LINES).flatMap((frame) => wordsOf(frame.replace(/\{\w+\}/g, ' '))));
/** The name of the era a film is about is on screen all the time, and says nothing about one thing in it. */
const without = (text, eras) => eras.reduce((rest, era) => rest.replace(new RegExp(`\\b${escapeRe(era)}\\b`, 'gi'), ' '), text);
/**
 * The detail the caption is about is one the viewer SEES: the first line that stands on a passage has to use the words
 * on screen, a headline shown or what a picture shows, and its passage is of a story the film opens, or is itself on
 * screen. A detail from deep inside a story behind one card reads as a caption of another video.
 */
function seenFaults(lines, brief) {
  const { seen } = brief;
  const main = lines.find(({ from }) => from);
  if (!seen || !main) return [];
  const shown = without(seen.text, seen.eras);
  const found = [];
  const said = stemsOf(without(main.text, seen.eras));
  if (!telling(shown).some((w) => !FRAME_WORDS.has(w) && told(w, said))) found.push(`the line "${main.text}" is about something the viewer never sees: take its detail from the words on screen, a headline shown or a picture`);
  const lead = brief.sources.filter((s) => seen.lead.includes(s.id));
  if (!lead.some((s) => within(main.from, s.text)) && !within(main.from, seen.text)) found.push(`the passage "${main.from}" is from a story the film only passes by: take the main detail from the story it opens, or from a headline or picture on screen`);
  return found;
}

/** "i'd", "i want", "i need": a fan starts like that now and then, and not every time. */
const OPENS_ON_I = /^[^\p{L}]*i(?:'\w+)?\b/iu;
/** At most one in so many captions in a row. */
export const I_EVERY = 5;
const lately = (re) => (recent) => recent.slice(0, I_EVERY - 1).some((body) => re.test(body));
export const iIsSpent = lately(OPENS_ON_I);
/** "... and i'm framing it": the same habit, moved to the end of the line. */
const AND_I = /\bi['’]m\b|\band i\b/iu;
export const andIIsSpent = lately(AND_I);

function factFaults(text, { sources, outlets }, archive) {
  const texts = sources.map((s) => s.text);
  const all = texts.join('\n');
  const [numbers, words, claims] = [new Set(numbersIn(all)), new Set(wordsOf(all).map((w) => w.replace(/'s$/, ''))), new Set(claimsIn(all))];
  // Who reports a story stands on the card before it, and no story has to repeat it.
  const ours = outlets.reduce((rest, name) => rest.replace(new RegExp(escapeRe(name), 'gi'), 'they'), text);
  const names = namesIn(ours, archive).filter((name) => !ALWAYS_NAMED.has(name));
  const mixed = mixedUp(ours, texts, archive, -1);
  return [
    ...numbersIn(text).filter((n) => !numbers.has(n)).map((n) => `the number "${n}" is in none of the stories`),
    ...names.filter((name) => !name.split(' ').every((w) => words.has(w))).map((name) => `the name "${name}" is in none of the stories`),
    ...claimsIn(text).filter((c) => RANKS.has(c) && !claims.has(c)).map((c) => `the claim "${c}" is in none of the stories`),
    ...(ABOUT_HER.test(text) && !/\b(?:never|always)\b/i.test(all) ? ['it says what she never or always does, which no story says'] : []),
    ...(mixed ? [`"${mixed.trim()}" puts together what no single story says`] : []),
    // Quoted words are a title, or words a story quotes. Anything else could be a lyric.
    ...[...text.matchAll(/["“]([^"”]+)["”]/g)].filter(([, q]) => !within(q, all)).map(([, q]) => `the quoted words "${q}" are in none of the stories`),
    ...reportedFaults(text, sources, outlets),
  ];
}

/** News that an outlet only reported is told as reported. */
function reportedFaults(text, sources, outlets) {
  const reported = sources.filter((s) => s.reported);
  const used = reported.some((s) => telling(text).some((w) => wordsOf(s.text).includes(w) && !sources.some((o) => !o.reported && wordsOf(o.text).includes(w))));
  const says = /\b(?:report(?:s|ed|edly)?|says|according)\b/i.test(text) || outlets.some((name) => within(name, text));
  return used && !says ? ['it tells something that was only reported as if it were settled: name the outlet in passing ("via vogue"), or take another story'] : [];
}

const opening = (text) => wordsOf(text).slice(0, 3).join(' ');
const lastLine = (body) => captionText(body).split('\n').map((l) => l.trim()).filter((l) => l && !CAPTION_FRAMES.includes(l)).at(-1) ?? '';

function echoFaults(text, recent) {
  const texts = recent.map(captionText);
  const found = [];
  if (ngramOverlap(text, texts, 3) >= 0.25) found.push('it repeats a recent caption: say it in other words');
  if (texts.some((t) => opening(t) === opening(text))) found.push(`it opens like a recent caption: "${opening(text)}"`);
  if (ngramOverlap(lastLine(text), recent.map(lastLine), 3) >= 0.5) found.push('its last line is the last line of a recent caption');
  if (OPENS_ON_I.test(text) && iIsSpent(recent)) found.push(`it opens on "i", and one of the last ${I_EVERY - 1} captions did too: begin another way`);
  if (AND_I.test(text) && andIIsSpent(recent)) found.push(`it says "i'm" or "and i", and one of the last ${I_EVERY - 1} captions did too: say what the thing is, not what you do about it`);
  const stock = CAPTION_FRAMES.filter((frame) => !frame.includes('{'));
  if (ngramOverlap(text, stock, 4) >= 0.15) found.push('it uses a stock line of the planner');
  return found;
}

function shapeFaults(lines) {
  const text = lines.join('\n');
  const found = [];
  if (lines.length < 1 || lines.length > BOUNDS.lines) found.push(`it has ${lines.length} lines, 1 to ${BOUNDS.lines} are allowed`);
  const long = lines.find((line) => line.length > BOUNDS.line);
  if (long) found.push(`a line has ${long.length} characters, ${BOUNDS.line} at most`);
  if (text.length > BOUNDS.all || text.length < BOUNDS.least) found.push(`it has ${text.length} characters, ${BOUNDS.least} to ${BOUNDS.all} are allowed`);
  if (/[#@]|https?:|longlivets|\.com\b|[<>{}*]/i.test(text)) found.push('tags, links and marks are added by code: leave them out');
  if ((text.match(/\p{Extended_Pictographic}/gu) ?? []).length > BOUNDS.emoji) found.push(`more than ${BOUNDS.emoji} emoji`);
  if (/—|;/.test(text)) found.push('no long dash and no semicolon: nobody types those in a comment');
  return found;
}

/**
 * What is wrong with `{ lines }`, each `{ text, from }`; `[]` when it may go to the judge. `recent` are the bodies of
 * recent captions, newest first, `posted` the records of social/posted for the house's voice rules.
 */
export async function captionFaults({ lines }, { brief, archive, recent = [], posted = [], openers = [], now = Date.now(), name = 'caption' }) {
  const shape = shapeFaults(lines.map((l) => l.text));
  const text = lines.map((l) => l.text).join('\n');
  if (shape.length) return shape;
  const draft = { platform: 'instagram', body: text, campaign: `caption:${name}` };
  const topic = blockedTopic({ title: text, lead: '' }) ?? unwanted({ title: text, summary: '' });
  return [
    ...lineFaults(lines, brief.sources),
    ...filmFaults(text, brief.film),
    ...seenFaults(lines, brief),
    ...factFaults(text, brief, archive),
    ...STOCK.flatMap((re) => re.exec(text) ?? []).slice(0, 2).map((hit) => `stock phrase: "${hit}"`),
    ...[META.exec(text)?.[0]].filter(Boolean).map((hit) => `"${hit}" talks about the post itself: say something about the thing it shows`),
    ...BIOGRAPHY.flatMap((re) => re.exec(text)?.[0] ?? []).filter((hit) => !inTitle(hit, brief)).slice(0, 1).map((hit) => `"${hit}" invents a life for the account: an opinion, no memory`),
    ...(topic ? [`it touches what we leave alone: ${topic}`] : []),
    ...bannedIn(text),
    ...echoFaults(text, recent),
    ...(await checkVoice(name, text)),
    ...checkOpeners(name, draft, openers),
    ...checkVoiceStyle(draft, posted, { now }),
  ].filter((f) => !isWarningFinding(f));
}
