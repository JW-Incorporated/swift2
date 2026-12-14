// What a group post may say, whatever its facts are: no brand talk, no pretending, no bait, no
// blocked topic, and nothing that gives the site away where the group forbids it.
import { aiTellHits, hasContrastFrame, hasTagAFriendCta, ngramOverlap } from '../../../packages/shared/src/voice/style-checks.ts';
import { plain } from '../links/text.mjs';
import { blockedTopic } from '../links/topics.mjs';

/** The only ways to name the site. Always as what it is: a free fan site, made by the person who posts. */
export const SITE_LINES = [
  'so I made a free Taylor fan site, longlivets.com.',
  'I made a free fan site about Taylor, longlivets.com.',
];
/** How much of the prose may match an earlier post, in runs of four words. */
export const OVERLAP_MAX = 0.2;
/** One or two short lines. */
const MAX_LENGTH = 180;
/** All that "I", "me" and "my" may say: a light opinion about the music. Anything else could be a made-up life. */
const OPINION = /\b(?:i'm (?:going with|torn between|team)|i'd (?:pick|go with|say)|i can't (?:pick|choose|decide)|i (?:pick|think)|my pick|for me)\b/gi;
/** For the first post in a group only. */
const HELLO = /\bnew (?:here|to (?:this|the) group)\b|\bfirst post here\b|\bjust joined\b|👋/iu;

const LINK = /https?:|www\.|\b[a-z0-9-]+\.(?:com|net|org|app|me|io|gg|ly|co)\b/i;
/** "Long Live" alone is her song, so it does not count. */
const SITE = /longlivets|\blong live (?:app|site|website|page|ts)\b|\bfan ?site\b|\b(?:my|our|this|the) (?:site|website|app|page|archive|blog)\b|\blink in\b|\bdm me\b|\bcheck (?:it|us|me) out\b/i;
export const namesSite = (text) => SITE.test(text) || LINK.test(text);

const RULES = [
  ['makes up a life for the person who posts', /(?:^|[.!?,]\s*|\b(?:and|but|also) )(?:been (?:a|to)|saw|went|cried|grew up|met|drove|flew|waited|remember(?:ing)?|got (?:to|tickets|into)|had tickets|just (?:got|saw|heard|finished|started))\b|\b(?:long ?time|lifelong|day one|huge|big|new) (?:fan|swiftie)\b|\bfan (?:since|for)\b/im],
  ['touches family, and somebody there may have lost theirs', /\b(?:mom|mum|mother|dad|father|parents?|grand(?:ma|pa|mother|father)|family|passed away)s?\b/i],
  ['hides who is posting', /\b(?:just a (?:random )?(?:fan|swiftie)|random (?:fan|swiftie)|not (?:affiliated|connected|promoting|selling)|no connection)\b/i],
  ['claims a feeling or a life for the person who posts', /\b(?:we|us|our(?! song\b)|ours)\b|\b(?:still|so) (?:not over|thinking|crying|happy|obsessed|sad)\b|\b(?:can't (?:stop|get over)|obsessed|crying|sobbing|my favou?rite)\b/i],
  ['tells people what to do', /\b(?:tell (?:us|me)|(?:write|post|share|drop|put) your|let (?:us|me) know|before you open|in the comments)\b/i],
  ['talks like a brand', /\b(?:our (?:readers|community|followers|team|story|timeline|vault)|we (?:posted|made|built|wrote|published)|follow (?:us|me)|stay tuned|don't miss|dive in(?:to)?|iconic|unforgettable|game[- ]chang\w+|journey|testament|masterclass|swipe|let that sink in|did you know|fun fact|calling all)\b/i],
  ['pretends not to know', /\b(?:does (?:any(?:one|body)) know|can (?:some|any)(?:one|body) (?:tell|explain|remind)|what year (?:was|did)|remind me|is it true|am i the only|unpopular opinion|just (?:found|learned|realized|realised|discovered))\b/i],
  ['begs for reactions', /\b(?:comment below|drop an? |smash|like if|share if|double tap|tag someone)/i],
  ['speaks as Taylor', /\b(?:love,? taylor|xo,? taylor)\b/i],
];

/** Song titles hold an "I" of their own. */
const unquoted = (text) => text.replace(/"[^"]*"/g, '""');

/** Problems with `text`, the whole post; `siteLine` is the one line of ours in it, or null; `first` says it is our first in that group. */
export function textProblems(text, { siteLine = null, first = false } = {}) {
  const problems = [];
  if (siteLine !== null && !(SITE_LINES.some((line) => line.toLowerCase() === siteLine.toLowerCase()) && text.includes(siteLine))) problems.push('names the site in words that are not on the list');
  const own = plain(siteLine === null ? text : text.replace(siteLine, ''));
  if (namesSite(own)) problems.push('holds a link or a hint at the site');
  for (const [why, pattern] of RULES) if (pattern.test(unquoted(own))) problems.push(why);
  if (/\b(?:i(?:'(?:m|ve|d|ll))?|me|my|mine|myself)\b/i.test(unquoted(own).replace(OPINION, ''))) problems.push('says more about the person who posts than a light opinion');
  if (HELLO.test(own) !== first) problems.push(first ? 'is our first in this group and does not say hello' : 'says hello, and only our first post in a group does');
  if ((own.match(/\?/g) ?? []).length !== 1) problems.push('does not ask exactly one question');
  if (text.includes('\n')) problems.push('has more than one paragraph or a list');
  if (/(^|\s)#[a-z_]/i.test(text)) problems.push('has a hashtag');
  if (hasContrastFrame(own)) problems.push('has an "it is not X, it is Y" frame');
  if (hasTagAFriendCta(own)) problems.push('asks people to tag a friend');
  for (const phrase of aiTellHits(own, 'community')) problems.push(`sounds like a machine (${phrase})`);
  if ((own.match(/!/g) ?? []).length > 1) problems.push('has more than one exclamation mark');
  if (text.length > MAX_LENGTH) problems.push(`is ${text.length} characters long; ${MAX_LENGTH} is the most`);
  const topic = blockedTopic({ title: own, lead: '', category: null });
  if (topic) problems.push(`touches a blocked topic (${topic})`);
  return problems;
}

/** Fresh wording: the prose of this post against the prose of every post before it. */
export const sameWords = (prose, earlier) => ngramOverlap(prose, earlier.filter(Boolean)) >= OVERLAP_MAX;
