// The code check on every comment a model wrote. It reads words, not meaning: it catches the usual
// ways to go wrong, and the person who posts is the last check.
import { aiTellHits, hasContrastFrame, hasTagAFriendCta, ngramOverlap } from '../../../../packages/shared/src/voice/style-checks.ts';
import { ENTITIES } from '../../links/entities.mjs';
import { escapeRe, plain } from '../../links/text.mjs';
import { skipReason } from './pick.mjs';

export const MAX_LENGTH = 130;
const MIN_LENGTH = 8;
/** How much of a comment may match an earlier one, in runs of three words. */
const OVERLAP_MAX = 0.3;

const RULES = [
  ['a link or an address', /https?:|www\.|\b[a-z0-9-]+\.(?:com|net|org|app|me|io|gg|ly|co)\b/i],
  ['our site', /long ?live|\bfan ?site\b|\b(?:my|our) (?:site|website|app|page|blog|archive|group)\b|\blink in\b|\bdm me\b|\bcheck (?:it|us|me|out)\b|\bfollow (?:me|us)\b/i],
  ['a hashtag or a name tag', /(?:^|\s)[#@]\w/],
  ['a made-up life', /\b(?:i|we) (?:was|were|went|saw|met|had|got|bought|own|grew|cried|drove|flew|paid|waited|remember|used to|have (?:a|an|the|been|seen|had|two|three|every|all|each|both|them|it|one|most|\d+)|still have|always|once|never)\b|\b(?:i've|we've) (?:been|seen|had|got|met|owned|waited|loved|never|always)\b|\bmy (?:mom|mum|dad|sister|brother|friends?|bestie|bff|daughter|son|kids?|husband|wife|boyfriend|girlfriend|partner|job|boss|therapist|cat|dog|wallet|closet|house|room|car|first|tickets?|seats?|copy|vinyls?|collection|cardigan|shirt|playlist|phone|birthday|school|most|favou?rite|own|pick)\b|\bi (?:cry|cried|sobbed|screamed|love this|love that|feel this)\b|\b(?:reporting for duty|checking in|present and accounted)\b|\b(?:swifties?|fans?|girls?|gals?|local|resident|native) (?:right |over )?here\b|\b(?:i'm|im|i am|we're|we are) (?:from|in|at|going|also|one of)\b|\bas an? (?:fan|swiftie|mom|teacher)\b|\b(?:since i was|when i was|years ago|last (?:night|week|year|tour))\b/i],
  ['"me too", which claims a life', /\b(?:same here|me too|happened to me|been there|i did too|mine (?:is|was|has|came|arrived|did))\b/i],
  ['an unkind word', /\b(?:stupid|dumb|idiot\w*|ugly|cringe|delusional|pathetic|lame|trash|garbage|gross|embarrassing|shut up|hate[sd]?|boring|weird|crazy|insane|psycho|unhinged|lying|liar|fake|wrong|ur a|you need help|get a life|touch grass)\b/i],
  ['a correction', /\b(?:actually,|it's spelled|spelling|typo|you mean|correction|grammar|\*\w+$)/i],
  ['a swear word', /\b(?:fuck\w*|shit\w*|bitch\w*|damn|ass|hell|crap|wtf|af|bloody)\b/i],
  ['begging for reactions', /\b(?:comment below|drop an?|smash|like if|share if|let (?:me|us) know|tag someone)\b/i],
  ['words of a brand', /\b(?:iconic|unforgettable|masterpiece|testament|journey|timeless|stunning|absolutely|truly|serving|slay\w*|queen|vibes?|goosebumps|obsessed)\b/i],
];
const EMOJI = /\p{Extended_Pictographic}/gu;
const numbers = (text) => [...text.matchAll(/\d+(?:[.,]\d+)?/g)].map(([number]) => number);
const people = [...new Set(ENTITIES.filter(({ type }) => ['person', 'collaborator'].includes(type)).flatMap(({ full, short }) => [...full, ...short]).map(plain))].filter((name) => !/^(?:Taylor|Swift|Taylor Swift)$/.test(name));
const PERSON = new RegExp(`\\b(?:${people.map(escapeRe).join('|')})\\b`, 'gi');

/** Why this comment may not be offered; [] when it may. `source` is all that the post shows. */
export function commentProblems(comment, source) {
  const text = plain(comment);
  const problems = RULES.filter(([, pattern]) => pattern.test(text)).map(([why]) => why);
  if (text.length < MIN_LENGTH || text.length > MAX_LENGTH || /\n/.test(comment)) problems.push(`not ${MIN_LENGTH} to ${MAX_LENGTH} characters on one line`);
  const known = plain(source).toLowerCase();
  if (numbers(text).some((number) => !numbers(known).includes(number) && !['1', '13', '22', '1989'].includes(number))) problems.push('a number that is not in the post');
  if ([...text.matchAll(PERSON)].some(([name]) => !known.includes(name.toLowerCase()))) problems.push('a person who is not in the post');
  if ([...text.matchAll(EMOJI)].length > 1) problems.push('more than one emoji');
  if (/[—–;]/.test(text) || /!{2}/.test(text) || /["“”]/.test(comment)) problems.push('punctuation nobody types in a comment');
  if (hasContrastFrame(text)) problems.push('an "it is not X, it is Y" frame');
  if (hasTagAFriendCta(text)) problems.push('asks to tag a friend');
  const tells = [...aiTellHits(text, 'community'), ...aiTellHits(text, 'voice')];
  if (tells.length) problems.push(`sounds like a machine (${tells[0]})`);
  const topic = skipReason({ text });
  if (topic) problems.push(`a topic we stay out of (${topic})`);
  return problems;
}

const words = (text) => plain(text).toLowerCase().replace(/[^\p{L}\p{N}' ]+/gu, ' ').split(/\s+/).filter(Boolean);
const start = (text) => words(text).slice(0, 2).join(' ');
/** Too close to one of these: the same run of words, or the same words in another order. */
export function tooClose(comment, earlier) {
  if (ngramOverlap(comment, earlier, 3) > OVERLAP_MAX) return true;
  const mine = new Set(words(comment));
  return earlier.some((other) => {
    const theirs = new Set(words(other));
    const both = [...mine].filter((word) => theirs.has(word)).length;
    return both / Math.min(mine.size, theirs.size) > 0.7;
  });
}
/** Three comments of one day that begin alike look like a machine. */
export const sameStart = (comment, today) => today.filter((other) => start(other) === start(comment)).length >= 2;
