// The gate on words. It refuses any line on screen or sentence in a caption that is not either a
// run of the source story's own words, unbroken and in order, or one of our fixed lines with every
// slot worked out again from the source. So no name, number, date or claim can come in from
// outside, whoever wrote it: a template, a person or a model.
import { LINES, THEMES, fill, thingOf } from './lines.mjs';
import { counts, tokens } from '../studio/claims.mjs';
import { hook } from './headline.mjs';
import { clean, curly, dayLabel } from './words.mjs';
import { linesOf, scriptFindings } from './written.mjs';

const DAY_MS = 86_400_000;
const bare = (text) => curly(text).toLowerCase().replace(/[*“”‘’"',.;:!?()—–-]+/g, ' ').replace(/\s+/g, ' ').trim();
const within = (part, whole) => ` ${bare(whole)} `.includes(` ${bare(part)} `);
export const daysApart = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);

/** A card prints the whole headline. A number in one that was only reported has no record to look it up in, so that story has no card. */
export const mayPrint = ({ title, outlet }) => !outlet || !tokens(title).some(counts);
/** What stands over the headline on a card: who reported it, or the day. */
export const labelOf = ({ outlet, date }) => (outlet ? fill('outlet-says', { outlet }) : dayLabel(date));

const FIELDS = new Set(['title', 'lead', 'what', 'label', 'connection']);

/**
 * What each slot must be, from the piece's own facts: `{ date, stories, clue, eras, query, theme }`. A slot with no rule here can never be filled.
 */
const SLOTS = {
  year: (facts, value) => facts.stories.some(({ date }) => String(date.year) === value),
  until: (facts, value) => dayLabel(facts.date) === value,
  day: (facts, value) => facts.stories.some(({ date }) => date.day && dayLabel(date) === value),
  years: (facts, value) => facts.stories.some(({ date }) => date.month === facts.date.month && date.day === facts.date.day && String(facts.date.year - date.year) === value),
  outlet: (facts, value) => facts.stories.some(({ outlet }) => outlet === value),
  days: (facts, value) => facts.clue && String(daysApart(facts.clue.plant.date, facts.clue.payoff.date)) === value,
  era: (facts, value) => (facts.eras ?? []).includes(value),
  other: (facts, value) => (facts.eras ?? []).includes(value),
  query: (facts, value) => facts.query === value && facts.stories.every(({ title, lead, body }) => bare(`${title} ${lead} ${body}`).includes(bare(value))),
  thing: (facts, value) => facts.stories.some(({ title }) => thingOf(title) === value),
  told: (facts, value) => facts.script?.told === value,
  theme: (facts, value) => facts.theme === value && Object.hasOwn(THEMES, value),
};

function lineFault({ text, story, field, frame, slots = {}, written, line }, facts) {
  if (written) {
    const own = line === 'ask' ? facts.script?.ask : linesOf(facts.script ?? { lines: [] })[line]?.say;
    const source = written === facts.clue?.id ? facts.clue : facts.stories.find(({ id }) => id === written);
    if (!own || !source) return `"${text}" is from no script of this piece`;
    return own.replaceAll('*', '') === text ? null : `"${text}" is not what the script says`;
  }
  if (frame) {
    if (!Object.hasOwn(LINES, frame)) return `"${text}" is from no line we know`;
    for (const [name, value] of Object.entries(slots)) if (!SLOTS[name]?.(facts, String(value))) return `"${text}": ${name} "${value}" does not follow from the source`;
    if (frame === 'one-day-later' && daysApart(facts.clue?.plant.date, facts.clue?.payoff.date) !== 1) return `"${text}" is not true of this clue`;
    return clean(fill(frame, slots)) === clean(text) ? null : `"${text}" is not "${fill(frame, slots)}"`;
  }
  if (field === 'hook') {
    const whole = facts.stories.find(({ id }) => id === story)?.title;
    return whole && within(text, hook(whole) ?? '') ? null : `"${text}" is not how the headline of ${story} opens`;
  }
  if (!FIELDS.has(field)) return `"${text}" names no source`;
  const source = story === facts.clue?.id ? clueText(facts.clue, field) : facts.stories.find(({ id }) => id === story)?.[field];
  if (!source) return `"${text}" says it comes from ${story}, which is not in this piece`;
  return within(text, source) ? null : `"${text}" is not in the ${field} of ${story}`;
}

const clueText = ({ title, plant, payoff, connection }, field) => (field === 'label' ? title : field === 'connection' ? connection : `${plant.what} \n ${payoff.what}`);

/** The figures the planner draws into its own pictures, worked out again. */
export function pictureFaults(reel, facts) {
  const found = [];
  for (const s of Object.values(reel.scenes).filter(({ scene }) => scene === 'drawn')) {
    if (s.kind === 'gap' && !(s.days === daysApart(facts.clue.plant.date, facts.clue.payoff.date) && s.start === facts.clue.plant.dateLabel && s.end === facts.clue.payoff.dateLabel)) found.push(`the count runs to ${s.days}`);
    if (s.kind === 'card') {
      const story = facts.stories.find(({ photos }) => photos.some(({ url }) => url === s.photo));
      if (!story || !mayPrint(story) || s.lines.join(' ') !== curly(story.title) || s.label !== labelOf(story)) found.push(`a card does not say what its story says: "${s.lines.join(' ')}"`);
    }
    if (['print', 'close'].includes(s.kind) && !facts.stories.some((story) => story.photos.some(({ url }) => url === s.photo))) found.push(`a photo is from no story here: ${s.photo}`);
  }
  return found;
}

/** The order a title's words appear in must be kept, or a true word can tell a false story. */
function orderFaults(said, facts) {
  const found = [];
  for (const { id, title } of facts.stories) {
    const told = said.filter((item) => item.story === id && item.field === 'title').map(({ text }) => bare(text)).join(' ');
    if (told && told !== bare(title)) found.push(`the headline of ${id} is told as "${told}"`);
  }
  for (const { id, title } of facts.stories) {
    const told = said.filter((item) => item.story === id && item.field === 'hook').map(({ text }) => bare(text)).join(' ');
    if (told && told !== bare(hook(title))) found.push(`the opening of ${id} is cut short: "${told}"`);
  }
  for (const { id, lead } of facts.stories) {
    const told = said.filter((item) => item.story === id && item.field === 'lead').map(({ text }) => bare(text)).join(' ');
    if (told && told !== bare(lead)) found.push(`the summary of ${id} is cut short: "${told}"`);
  }
  return found;
}

/**
 * Our own words on screen ask the viewer nothing: a question over a film reads as a quiz and a reflex (the judge marks it
 * down as formula). The same rule as the Blank Spaces series. A headline of the archive keeps its words.
 */
export const asksOnScreen = (said) => said.filter(({ text, frame, written }) => (frame || written) && text.includes('?')).map(({ text }) => `"${text}" asks the viewer a question on screen: say it as a statement or a tease`);

/** Findings for the words on screen; `[]` when every one of them is backed. Reported news must name who reported it. */
export function gateScreen(said, facts) {
  const found = [...said.map((item) => lineFault(item, facts)).filter(Boolean), ...asksOnScreen(said)];
  for (const story of facts.stories) {
    if (story.hold) found.push(`${story.id} may not be used: ${story.hold}`);
    if (story.outlet && said.some((item) => item.story === story.id) && !said.some((item) => item.frame === 'outlet-says' && item.slots?.outlet === story.outlet))
      found.push(`${story.id} is only reported by ${story.outlet}, and the video does not say so`);
  }
  if (facts.script) found.push(...scriptFindings(facts.script, facts.clue ?? facts.stories[0]));
  if (facts.clue && facts.clue.confirmed !== true) found.push(`${facts.clue.id} is not a confirmed clue`);
  return [...found, ...orderFaults(said, facts)];
}

/**
 * Findings for a caption. `parts` are its sentences, each `{ text, frame }` from a closed list
 * (captions.mjs) or `{ text, story, field }`; `body` must be exactly those parts put together.
 */
export function gateCaption({ body, parts }, facts, frames) {
  const found = [];
  if (clean(parts.map(({ text }) => text).join(' ')) !== clean(body)) found.push('the caption holds words that are in none of its parts');
  for (const part of parts) {
    if (part.frame) {
      if (!frames.includes(part.frame)) found.push(`"${part.text}" is from no caption line we know`);
      const wanted = part.frame.replace(/\{(\w+)\}/g, (_all, name) => part.slots?.[name] ?? '');
      if (wanted !== part.text) found.push(`"${part.text}" is not "${wanted}"`);
      for (const [name, value] of Object.entries(part.slots ?? {})) if (!SLOTS[name]?.(facts, String(value))) found.push(`caption: ${name} "${value}" does not follow from the source`);
    } else {
      const fault = lineFault(part, facts);
      if (fault) found.push(`caption: ${fault}`);
      const source = part.story === facts.clue?.id ? clueText(facts.clue, part.field) : facts.stories.find(({ id }) => id === part.story)?.[part.field];
      // A caption quotes a whole headline or sentence. A run of words cut out of one could turn its meaning.
      if (source && !source.split(' \n ').some((whole) => bare(whole) === bare(part.text))) found.push(`caption: "${part.text}" is only part of what ${part.story} says`);
    }
  }
  return found;
}

/** What the other gates do not look for: speaking as her, or promising what nobody can know. */
export function bannedIn(body) {
  return /\b(?:my (?:new )?(?:album|tour|single)|love,? taylor|guarantee\w*|confirmed by us)\b/i.test(body) ? ['the caption speaks as Taylor, or promises something'] : [];
}
