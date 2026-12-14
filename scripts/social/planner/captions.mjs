// Captions: a feeling first, then the story as a fan would say it, then a question, and now and then
// who we are (docs/marketing/social-strategy.md, Voice). Each sentence is one of the frames below, with
// the hand-written line of the piece's script in it where there is one; words-gate.mjs refuses the rest. A feeling may hold no fact at all:
// no name, number, date or song.
import { checkOpeners, checkVoice } from '../check-drafts.mjs';
import { checkVoiceStyle } from '../lib/voice-gates.mjs';
import { turnOf } from './lines.mjs';
import { bannedIn, gateCaption } from './words-gate.mjs';

const FEELINGS = {
  'on-this-day': [
    'time is fake and this is my proof 🥹',
    'somebody hold my hand while we go back to this one',
    'my heart did a little flip when the calendar landed here',
    'every year this date sneaks up on me and every year it wins',
    'today gets a gold star in the fan calendar ✨',
    'we were so not ready for this day, were we',
    'not me getting emotional over a calendar again',
    'the way this still gives me goosebumps',
    'light a candle, it is an anniversary 🕯️',
    'some dates just live in your body',
    'raise a glass to this day, any glass will do 🥂',
    'feeling every single year of this one',
    'go easy on me, i remember it like it was last week',
    'a date to keep in your pocket',
    'wait, it has been how long??',
    'this day has its own little drawer in my head',
  ],
  week: [
    'loving her is a full time job and the week proved it 😭',
    'catching my breath, then catching you up',
    'what a week to be one of us 🧡',
    'if you blinked you missed something, so here you go',
    'quick, before the next thing happens',
    'another week of refreshing everything and regretting nothing',
    'sit down, we have things to go over',
    'grab a snack, this is the recap',
    'for everyone who was busy living a life this week',
    'my group chat earned a weekend off',
    'some weeks whisper. this one did not',
    'here is your homework and it is all fun 📝',
    'screenshots, tabs, feelings: here is the tidy version',
    'happy sunday-ish to everyone who kept up',
    'consider yourself caught up in three, two, one',
  ],
  clue: [
    'and we all walked right past it',
    'my clown shoes have never felt so comfortable 🤡',
    'one of those clues that makes you check everything twice',
    'the planning. the nerve. the patience!!',
    'rewatching everything now, do not wait up',
    'red string, corkboard, no sleep 🧵',
    'never trusting a background detail again',
    'hand me the magnifying glass 🔍',
    'this is why we zoom in',
    'nobody is safe from a good hint',
    'somewhere a fan guessed this and was told to go to bed',
    'i would like to be excused from class to think about this',
    'clowning is a sport and this was the final',
    'pause it. go back. there 👀',
    'told you it meant something',
    'every detail is a suspect now',
  ],
  'site-cut': [
    'lost a whole evening in here and would do it again 🥹',
    'this is what my brain looks like on the inside',
    'come wander around with me for a minute ✨',
    'built for people who say “one more” and mean nine',
    'somebody take my phone away, this is too much fun',
    'the rabbit hole has wallpaper and i live here now',
    'tell me you could scroll past this, i dare you',
    'my favorite way to lose an hour',
    'i came in for a minute and the sun is down',
    'putting this here for everyone who reads every caption',
    'like a museum, but you may touch everything',
    'me, opening it again, like the story might have changed',
    'cozy blanket, warm drink, this',
    'your screen time report will have questions 🫣',
    'for whoever needs a soft place to land today',
    'bookmark it now, thank me at midnight 🌙',
    'one tap and there goes the afternoon',
    'things to open when you should be asleep',
    'a little corner of the internet that loves her back',
    'welcome to the deep end, the water is lovely',
  ],
};
/** What a site cut shows, said plainly; each is true of the timeline it goes with (formats/site-cut.mjs). */
const ABOUT = {
  era: ['the {era} era on the site, from the front door to the stories inside.', '{era} has a whole page of its own, and every story in it opens.', 'photos, dates, the full stories: this is where we keep {era}.', 'a walk through {era}, one story at a time.'],
  versus: ['{era} or {other}. the whole site changes color with your answer.', '{era} on one side, {other} on the other, and you in the middle.', 'we put {era} next to {other} so you can hop between them.', 'two eras, one question: {era} or {other}?'],
  search: ['i typed “{query}” and it kept going.', '“{query}” is all you have to type, and this is what comes back.', 'one search, “{query}”, and a pile of stories to go through.', 'all of this is under “{query}”.'],
  theme: ['{theme}, era by era, on a line you can drag.', 'you can drag through {theme} from the first era to the latest one.', 'one long line of {theme}, and you hold the end of it.'],
  web: ['every dot is a clue, and the lines show where it leads.', 'a map of the clues, with a line from each one to where it led.', 'tap a dot and it shows you what the clue turned into.'],
};
/** Which of the sentences above a site cut takes. */
export const aboutOf = (structure, question) => turnOf('about', question, ABOUT[structure]?.length ?? 1);
const ASKS = {
  'on-this-day': [
    'where were you for this one?', 'who else remembers?', 'tell me your version of this day.', 'how old were you? you do not have to answer.', 'who were you with?', 'does it feel that long ago to you?', 'what else do you remember from back then?', 'were you already a fan?',
    'who should i send this to?', 'what would you give to go back for one night?', 'which year of hers do you miss the most?', 'is this one on your calendar too?', 'who got you into her?', 'what was your favorite part?', 'do you have a photo from back then?',
  ],
  week: [
    'which one made you scream?', 'what should have made the cut?', 'which one is still living in your head?', 'what did i forget?', 'best thing this week, go.', 'what are you hoping for next week?', 'which one did you hear about first?', 'who texted you about it first?',
    'what is your top moment?', 'did you keep up or is this all new?', 'which one do we talk about for years?', 'rate the week for me.', 'what would you put first?', 'where do you get your news when i am asleep?', 'one word for this week?',
  ],
  clue: [
    'be honest, did you catch it?', 'what is the best clue she ever left?', 'which clue got past you?', 'who called it first in your group?', 'what is your wildest theory that came true?', 'which one should i do next?', 'how long did it take you?', 'what are you side-eyeing right now?',
    'did you believe it at the time?', 'who do you text when you find one?', 'what is the smallest clue you ever caught?', 'real clue or lucky guess, what would you have said?', 'which clue do you still think about?', 'have you ever been right too early?', 'what gave it away for you?',
  ],
  // Site cuts ask about what they show first; these fit any of them.
  any: ['what did you open first?', 'what should i show you next?', 'how many tabs are you at?', 'what would you look for?', 'which story would you read first?', 'who needs to see this?', 'how long would you last in here?', 'what would you want in here that is missing?', 'where would you start?', 'what did you learn today?'],
  era: ['what is your favorite thing about this era?', 'which era should i walk through next?', 'is this your era or are you just visiting?', 'which song takes you straight back here?', 'what would you wear to this era?'],
  versus: ['so which is it?', 'pick a side and defend it.', 'tell me your pick and i will try to stay calm.', 'which one had you first?', 'which one would you keep on a desert island?'],
  search: ['what would you type first?', 'give me a word and i will go look.', 'what should i search next?', 'what is the first word you think of?', 'which word would break it?'],
  theme: ['which era wins this?', 'which stop would you get off at?', 'whose favorite did i just skip past?', 'which one would you wear?', 'what would you put in a glass case?'],
  web: ['which clue got you the worst?', 'which clue would you follow first?', 'which clue would you show a friend?', 'which dot would you tap?', 'which line surprised you?'],
};
const TOLD = '{told}';
/** A round-up lists every headline it shows, whole, so the caption is clear to somebody who never plays the video. */
const GAVE = ['this week:', 'on the list:', 'your recap:', 'the week in headlines:'];
const VIA = '(via {outlet})';
/** Where the rest is. The profile links the site, so half of the captions leave it out. */
const SITE = [
  'every story with its sources is at longlivets.com',
  'it all lives at longlivets.com',
  'the long version, with sources, is on longlivets.com',
  'we keep every era in one place: longlivets.com',
  'there is more where this came from: longlivets.com',
  'the rest of the archive: longlivets.com',
  'go dig for yourself at longlivets.com',
];
/** Every caption says that fans made it (docs/social/guardrails.md): a reel of her photos must never pass for hers. */
const LABELS = ['this is fan-made 🧡', 'made by fans, for fans', 'a fan-made little thing', 'fan-made, always', 'unofficial and fan-made', 'fans made this', 'just a fan-made archive', 'fan project, made with love', 'made by fans'];
export const SAYS_FANS = /\bfan(?:s|-made| project)\b/i;
const TAGS = ['#taylorswift #swifties', '#swiftie #taylorswift', '#taylorswift #swiftie #swifties', '#taylorswift', '#swifties #taylorswift'];
/** Ways to sign off, each with its label: every second one leaves out the site. */
export const SIGNS = SITE.length * 2 * LABELS.length;
export const signed = (sign) => ({ site: sign % 2 ? null : SITE[(sign / 2) % SITE.length], label: LABELS[sign % LABELS.length], tags: TAGS[sign % TAGS.length] });
/** Labels of their own, apart from the frames that slots are filled in. */
export const CAPTION_FRAMES = [...Object.values(FEELINGS).flat(), ...Object.values(ABOUT).flat(), ...Object.values(ASKS).flat(), TOLD, ...GAVE, VIA, ...SITE, ...LABELS, ...TAGS];
export const feelingsFor = (kind) => FEELINGS[kind];
export const asksFor = ({ kind, structures }) => ASKS[kind] ?? [...ASKS[structures[0]], ...ASKS.any];

/** `{ body, parts }`. `feeling`, `ask` and `sign` are indexes into the lists, so the plan can keep them from repeating. */
export function writeCaption({ candidate, feeling, ask, sign = 0, question = 0, facts }) {
  const { kind, structures } = candidate;
  const own = (frame, values = {}) => {
    const slots = Object.fromEntries([...frame.matchAll(/\{(\w+)\}/g)].map(([, name]) => [name, values[name]]));
    return { text: frame.replace(/\{(\w+)\}/g, (_all, name) => slots[name]), frame, slots };
  };
  const middle = [];
  if (facts.script) middle.push([own(TOLD, { told: facts.script.told })]);
  else if (kind === 'week') {
    middle.push([own(GAVE[turnOf('gave', question, GAVE.length)])]);
    for (const { id, title, outlet } of facts.stories) middle.push([{ text: title, story: id, field: 'title' }, ...(outlet ? [own(VIA, { outlet })] : [])]);
  } else {
    const [era, other] = facts.eras;
    const about = ABOUT[structures[0]];
    middle.push([own(about[aboutOf(structures[0], question)], { era, other, query: facts.query, theme: facts.theme })]);
  }
  const { site, label, tags } = signed(sign);
  const blocks = [[own(FEELINGS[kind][feeling])], ...middle, [own(asksFor(candidate)[ask])], ...(site ? [[own(site)]] : []), [own(label), own(tags)]];
  return { parts: blocks.flat(), body: blocks.map((block) => block.map(({ text }) => text).join(' ')).join('\n\n') };
}

/** Every rule a caption meets before the judge sees it: our own gate, then the house's voice and opener rules. */
export async function checkCaption(caption, facts, { posted = [], name = 'reel' } = {}) {
  const draft = { platform: 'instagram', body: caption.body, campaign: `reel:${name}` };
  return [
    ...gateCaption(caption, facts, CAPTION_FRAMES),
    ...bannedIn(caption.body),
    ...(SAYS_FANS.test(caption.body) ? [] : ['the caption does not say that fans made this']),
    ...(await checkVoice(name, caption.body)),
    ...checkOpeners(name, draft, []),
    ...checkVoiceStyle(draft, posted),
  ];
}
