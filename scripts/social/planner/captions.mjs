// Captions: a feeling first, then the story's own headline, then a question, then who we are
// (docs/marketing/social-strategy.md, Voice). Each sentence is one of the frames below or a whole
// sentence of the story; words-gate.mjs refuses anything else. A feeling may hold no fact at all:
// no name, number, date or song.
import { checkOpeners, checkVoice } from '../check-drafts.mjs';
import { checkVoiceStyle } from '../lib/voice-gates.mjs';
import { bannedIn, gateCaption } from './words-gate.mjs';
import { curly, dayLabel } from './words.mjs';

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
  ],
  week: [
    'loving her is a full time job and the week proved it 😭',
    'catching my breath, then catching you up',
    'what a week to be one of us 🧡',
    'if you blinked you missed something, so here you go',
    'quick, before the next thing happens',
    'another week of refreshing everything and regretting nothing',
  ],
  clue: [
    'she was laughing at us the whole time, i just know it 😭',
    'and we all walked right past it',
    'my clown shoes have never felt so comfortable 🤡',
    'one of those clues that makes you check everything twice',
    'the planning. the nerve. the patience!!',
    'rewatching everything now, do not wait up',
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
  ],
};
const ASKS = {
  'on-this-day': ['where were you for this one?', 'who else remembers?', 'tell me your version of this day.'],
  week: ['which one made you scream?', 'what should have made the cut?', 'which one is still living in your head?'],
  clue: ['be honest, did you catch it?', 'what is the best clue she ever left?', 'which clue got past you?'],
  'site-cut': ['which one are you opening first?', 'what would you look up?', 'tell me your pick and i will try to stay calm.'],
};
const SITE = 'long live is a fan-made archive, every story with its sources: longlivets.com';
const DATED = '{day}, {year}:';
const REPORTED = '{outlet} reports:';
const TAGS = '#taylorswift #swifties';
export const CAPTION_FRAMES = [...Object.values(FEELINGS).flat(), ...Object.values(ASKS).flat(), SITE, DATED, REPORTED, TAGS];
export const feelingsFor = (kind) => FEELINGS[kind];
export const asksFor = (kind) => ASKS[kind];

const ended = (sentence) => (/[.!?…]”?$/.test(sentence) ? sentence : `${sentence}.`);

/** `{ body, parts }`. `feeling` and `ask` are indexes into the lists, so the plan can keep them from repeating. */
export function writeCaption({ kind, feeling, ask, facts }) {
  const own = (frame, slots) => ({ text: frame.replace(/\{(\w+)\}/g, (_all, name) => slots[name]), frame, ...(slots ? { slots } : {}) });
  const told = (story, field, text) => ({ text: ended(curly(text)), story, field });
  const middle = [];
  if (facts.clue) middle.push([told(facts.clue.id, 'connection', facts.clue.connection)]);
  else if (kind === 'on-this-day') {
    const [story] = facts.stories;
    middle.push([own(DATED, { day: dayLabel(story.date), year: String(story.date.year) }), told(story.id, 'title', story.title)]);
  } else if (kind === 'week') for (const story of facts.stories) middle.push([...(story.outlet ? [own(REPORTED, { outlet: story.outlet })] : []), told(story.id, 'title', story.title)]);
  const blocks = [[own(FEELINGS[kind][feeling])], ...middle, [own(ASKS[kind][ask])], [own(SITE)], [own(TAGS)]];
  return { parts: blocks.flat(), body: blocks.map((block) => block.map(({ text }) => text).join(' ')).join('\n\n') };
}

/** Every rule a caption meets before the judge sees it: our own gate, then the house's voice and opener rules. */
export async function checkCaption(caption, facts, { posted = [], name = 'reel' } = {}) {
  const draft = { platform: 'instagram', body: caption.body, campaign: `reel:${name}` };
  return [
    ...gateCaption(caption, facts, CAPTION_FRAMES),
    ...bannedIn(caption.body),
    ...(await checkVoice(name, caption.body)),
    ...checkOpeners(name, draft, []),
    ...checkVoiceStyle(draft, posted),
  ];
}
