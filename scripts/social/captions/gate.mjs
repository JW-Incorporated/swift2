// The code gate on a caption that a model wrote (docs/social/captions.md). The model's own word counts for nothing:
// every figure, name, date and big claim has to be in one of the piece's stories, the detail it stands on has to be
// quoted from there, and stock phrases, made-up memories, lyrics and repeats are refused. The judge comes after this.
import { ngramOverlap } from '../../../packages/shared/src/voice/style-checks.ts';
import { checkOpeners, checkVoice, isWarningFinding } from '../check-drafts.mjs';
import { ALWAYS_NAMED, mixedUp } from '../lib/carousel-facts.mjs';
import { claimsIn, namesIn, numbersIn, wordsOf } from '../lib/carousel-words.mjs';
import { captionText, checkVoiceStyle } from '../lib/voice-gates.mjs';
import { CAPTION_FRAMES } from '../planner/captions.mjs';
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
/** The account is a fan and no person: it has opinions and no past, no family and no diary. */
const BIOGRAPHY = [
  /\b(?:i|we) (?:was|were|went|saw|bought|cried|screamed|got|found|watched|made|typed|searched|spent|lost|woke|wore|drove|paid|stood|sang|grew|met|had (?:a|the|my|tickets)|remember|used to)\b/i,
  /\bmy (?:mom|mum|mother|dad|father|sister|brother|friends?|best friend|boss|boyfriend|girlfriend|husband|wife|kids?|daughter|son|teacher|therapist|prom|wedding|school|job|ex|ticket|seat|childhood|birthday)\b/i,
  /\bwhen i (?:was|first|heard|saw)\b|\byears? old\b.*\bi\b/i,
];
/** Claims about a record or a rank. "everyone" and "nobody" are how a fan talks; these are facts. */
const RANKS = new Set(['biggest', 'largest', 'highest', 'greatest', 'longest', 'youngest', 'oldest', 'fastest', 'first', 'last', 'only', 'most', 'record', 'all time', 'unprecedented', 'sold out', 'history', 'no one else']);
/** A "never" about her is a fact as well. */
const ABOUT_HER = /\b(?:she|taylor|her \w+) (?:has |had |would |will )?(?:never|always)\b/i;

const bare = (text) => wordsOf(text).join(' ');
const within = (part, whole) => bare(part) !== '' && ` ${bare(whole)} `.includes(` ${bare(part)} `);
const COMMON = new Set('taylor swift taylors with from that this they them their there then than have been were what when which into over about after before again song songs album albums tour show shows video night year years date title summary'.split(' '));
/** The words of a quote that carry something: a figure, or a word that is not in every second story. */
const telling = (text) => [...new Set([...numbersIn(text), ...wordsOf(text).map((w) => w.replace(/'s$/, '')).filter((w) => w.length > 3 && !COMMON.has(w))])];

/** Is the quote in its story, and does the caption really use it? */
function detailFaults(text, { story, quote }, sources) {
  const source = sources.find(({ id }) => id === story);
  if (!source) return [`it stands on the story "${story}", which is not in this piece`];
  if (wordsOf(quote).length < 2 || !within(quote, source.text)) return [`the quote "${quote}" is not in the story it names, word for word`];
  const said = new Set([...numbersIn(text), ...wordsOf(text).map((w) => w.replace(/'s$/, ''))]);
  return telling(quote).some((w) => said.has(w)) ? [] : [`nothing of the quote "${quote}" is in the caption: name the detail itself`];
}

function factFaults(text, { sources, outlets }, archive) {
  const texts = sources.map((s) => s.text);
  const all = texts.join('\n');
  const [numbers, words, claims] = [new Set(numbersIn(all)), new Set(wordsOf(all).map((w) => w.replace(/'s$/, ''))), new Set(claimsIn(all))];
  // Who reports a story stands on the card before it, and no story has to repeat it.
  const told = outlets.reduce((rest, name) => rest.replace(new RegExp(escapeRe(name), 'gi'), 'they'), text);
  const names = namesIn(told, archive).filter((name) => !ALWAYS_NAMED.has(name));
  const mixed = mixedUp(told, texts, archive, -1);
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
  return used && !says ? ['it tells something that was only reported as if it were settled: name who reports it, or take another story'] : [];
}

const opening = (text) => wordsOf(text).slice(0, 3).join(' ');
const lastLine = (body) => captionText(body).split('\n').map((l) => l.trim()).filter((l) => l && !CAPTION_FRAMES.includes(l)).at(-1) ?? '';

function echoFaults(text, recent) {
  const texts = recent.map(captionText);
  const found = [];
  if (ngramOverlap(text, texts, 3) >= 0.25) found.push('it repeats a recent caption: say it in other words');
  if (texts.some((t) => opening(t) === opening(text))) found.push(`it opens like a recent caption: "${opening(text)}"`);
  if (ngramOverlap(lastLine(text), recent.map(lastLine), 3) >= 0.5) found.push('its last line is the last line of a recent caption');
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
 * What is wrong with `{ lines, story, quote }`; `[]` when it may go to the judge. `recent` are the bodies of recent
 * captions, `posted` the records of social/posted for the house's voice rules.
 */
export async function captionFaults({ lines, story, quote }, { brief, archive, recent = [], posted = [], openers = [], now = Date.now(), name = 'caption' }) {
  const shape = shapeFaults(lines);
  const text = lines.join('\n');
  if (shape.length) return shape;
  const draft = { platform: 'instagram', body: text, campaign: `caption:${name}` };
  const topic = blockedTopic({ title: text, lead: '' }) ?? unwanted({ title: text, summary: '' });
  return [
    ...detailFaults(text, { story, quote }, brief.sources),
    ...factFaults(text, brief, archive),
    ...STOCK.flatMap((re) => re.exec(text) ?? []).slice(0, 2).map((hit) => `stock phrase: "${hit}"`),
    ...BIOGRAPHY.flatMap((re) => re.exec(text)?.[0] ?? []).slice(0, 1).map((hit) => `"${hit}" invents a life for the account: an opinion, no memory`),
    ...(topic ? [`it touches what we leave alone: ${topic}`] : []),
    ...bannedIn(text),
    ...echoFaults(text, recent),
    ...(await checkVoice(name, text)),
    ...checkOpeners(name, draft, openers),
    ...checkVoiceStyle(draft, posted, { now }),
  ].filter((f) => !isWarningFinding(f));
}
