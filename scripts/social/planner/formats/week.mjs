// This week in Taylor: two to four stories, each as its real photo or its own page on the site, with
// one short line. Confirmed stories from the vault, and reported ones only with the outlet named.
import { entrance, fillCut, startCut } from '../cut.mjs';
import { glimpse, shortLine } from '../headline.mjs';
import { line } from '../lines.mjs';
import { lookOf, oncePerEvent } from '../material.mjs';
import { clean, readingTime } from '../words.mjs';
import { viewsFor } from '../views.mjs';

export const KIND = 'week';
export const BAR = 0;
const LEAST = 2;
const MOST = 4;
const DAY_MS = 86_400_000;
/** A round-up whose pictures are mostly the same era art is no round-up. */
const MOST_WITHOUT_PHOTO = 1;
const END = 5;
/** How long a photo stands alone before its page. */
const PHOTO_SECONDS = 1.1;
/** Longest a page stands: past this it is a slide and not a film. */
const PAGE_SECONDS = 2.9;
/** News no fan is happy about: she loses, is passed or is criticised. Better no round-up than one with that in it. */
const SOUR = /\b(?:ends? (?:taylor|her|its)|los(?:es?|ing|t)|beat(?:s|en)?|over taylor|overt(?:akes?|ook)|falls|fell|slid(?:es?)?|slips?|drops? (?:from|to|out)|dethron\w*|snub\w*|miss(?:es|ed)|critici\w+|slams?|mocks?|jab|questions|behind|no longer|walks? back|rejects?|0 for|cancel\w*|shut out|wouldn[’']t|backlash|too [“"]?poor|boo(?:s|ed)|flops?)\b/i;
const SOUR_LEAD = /\b(?:taylor (?:was |came |in )?second|runner-up|hasn[’']t topped|lost to)\b/i;
const unquoted = (text) => clean(text).replace(/[“"][^”"]+[”"]/g, ' ');
export const happy = ({ title, lead }) => !SOUR.test(unquoted(title)) && !SOUR_LEAD.test(unquoted(lead ?? ''));
const at = ({ year, month, day }) => Date.UTC(year, month - 1, day);
const names = (story) => new Set((story.title.match(/\p{Lu}[\p{L}’']{3,}/gu) ?? []).filter((w) => !['Taylor', 'Swift', 'Knew', 'With'].includes(w)));

/** The same news told by the vault and by the feed: one is enough, and the vault's is the better told. */
const sameNews = (a, b) => [...names(a)].filter((w) => names(b).has(w)).length >= 2;

/**
 * How a story can be shown: `photo` (its real photo, our line), `page` (its own page, which prints the
 * whole headline), `art` (the era's art, our line), or null when it has neither a picture nor a line.
 */
export function showing(story) {
  const said = shortLine(story.title);
  const filmed = !story.outlet && !story.pageHold && !story.standIn;
  if (story.photos.length && !story.photos[0].flat && said) return 'photo';
  if (filmed && story.photos.length) return 'page';
  return said && !story.outlet ? 'art' : null;
}

/** The seven days up to `date`. One candidate, or none when fewer than two stories can be shown well. */
export function candidates({ vault, live }, date) {
  const end = Date.parse(date);
  const fresh = (s) => !s.hold && s.date?.day && at(s.date) <= end && at(s.date) > end - 7 * DAY_MS && s.interest >= BAR && happy(s) && showing(s);
  const told = oncePerEvent(vault.filter(fresh));
  for (const story of live.filter(fresh).sort((a, b) => b.interest - a.interest)) if (!told.some((other) => sameNews(other, story))) told.push(story);
  const byWorth = told.sort((a, b) => b.interest - a.interest || (a.id < b.id ? -1 : 1));
  const plain = byWorth.filter((s) => showing(s) === 'art').slice(0, MOST_WITHOUT_PHOTO);
  const best = byWorth.filter((s) => showing(s) !== 'art' || plain.includes(s)).slice(0, MOST);
  if (best.length < LEAST) return [];
  const structures = best.filter((s) => s.photos.length).length >= 3 ? ['countdown', 'straight-in'] : ['straight-in', 'front-page'];
  return [{ kind: KIND, key: `${KIND}-${date}`, timing: 'news', date, stories: best, score: 100, structures }];
}

export const OPENINGS = { countdown: 'deal', 'straight-in': 'story-first', 'front-page': 'front-page' };
/** A round-up about Taylor opens on news she makes herself, not on a guest's, when there is any. */
const herFirst = (stories) => {
  const own = stories.find((s) => !s.outlet && s.photos.length && !s.photos[0].flat && /(?:^|, )Taylor (?!Swift[’'])/.test(clean(s.title)));
  const first = own ?? stories.find((s) => s.photos.length && !s.photos[0].flat);
  return first ? [first, ...stories.filter((s) => s !== first)] : stories;
};

/** Beats to see a story and read what is said: more where the page's whole headline is the text. */
const beatsOf = (story, perBeat) => {
  const page = showing(story) === 'page';
  // A headline on a page is read in one sweep, faster than lines that come and go.
  const read = page ? PHOTO_SECONDS + Math.min(PAGE_SECONDS, 0.5 + 0.17 * story.title.split(' ').length) : readingTime(shortLine(story.title)) + 0.5 + (story.outlet ? 0.8 : 0);
  return Math.max(4, Math.ceil(read / perBeat));
};

export function build({ stories, date, key }, { structure, track, question = 0 }, looksAt) {
  const [year, month, day] = date.split('-').map(Number);
  // The biggest comes last when counting down, and first when going straight in.
  const order = structure === 'countdown' ? [...stories].reverse() : herFirst(stories);
  const look = lookOf('tloas');
  const facts = { stories: order, date: { year, month, day } };
  const cut = startCut({ id: key, title: 'This week in Taylor', track, look, backdrop: look.bg, facts });
  let poster = 1.5;

  const tell = (story, i) => ({
    least: beatsOf(story, cut.perBeat), grow: true,
    go(len) {
      const view = viewsFor(cut, { look: lookOf(story.eraId), looksAt, story: story.outlet ? { ...story, id: undefined, eraId: undefined } : story });
      const how = showing(story);
      const enter = i === 0 && structure === 'straight-in' ? { type: 'cut' } : entrance(i * 2 + question);
      const start = cut.at;
      if (how === 'page') {
        // The photo with what it is about, then the page, which tells it itself. Without a person to see, or words of its own, the page alone.
        const words = glimpse(story.title);
        if (start > 0 && (story.photos[0].flat || !words)) return void view('headline', len, enter);
        const photo = Math.max(2, Math.ceil(PHOTO_SECONDS / cut.perBeat));
        cut.say(...(start === 0 ? line('this-week') : [words, { story: story.id, field: 'glimpse' }]), { at: start, len: photo, most: 180, ...(start === 0 ? { hard: true } : {}) });
        view('close', photo, enter, { from: 1.9, to: 1.3 });
        view('headline', len - photo, { type: 'whip', len: 0.5, from: 'bottom' });
        return;
      }
      const opens = i === 0 && structure === 'straight-in';
      const first = opens || story.outlet ? Math.min(2, len / 2) : 0;
      if (opens) cut.say(...line('this-week'), { at: 0, len: first, hard: true, most: 180 });
      else if (story.outlet) cut.say(...line('outlet-says', { outlet: story.outlet }), { at: start, len: first, most: 130 });
      cut.say(shortLine(story.title), { story: story.id, field: 'short' }, { at: start + first, len: len - first, most: 160 });
      poster = start + first + 1.2;
      if (how === 'art') return void view('tile', len, enter, { from: 2.4 });
      const focus = looksAt[story.photos[0].url].focus;
      const half = Math.ceil(len / 2);
      view('close', half, enter, { at: focus, from: 2.1, to: 1.35 });
      // Seen twice, never the same way: another photo, the whole of this one, or its page.
      const turn = { type: 'punch', len: 0.45, amount: 0.4, flash: 0.25 };
      view('close', len - half, turn, story.photos[1] ? { of: 1, from: 1.5, to: 1.15 } : { at: [focus[0], 0.5], from: 1.02, to: 1.16 });
    },
  });

  const opening = {
    countdown: { least: 4, go(len) {
      const pictured = order.filter((s) => s.photos.length);
      cut.scene('deal', { scene: 'drawn', kind: 'deal', photos: pictured.map((s) => s.photos[0].url), focus: pictured.map((s) => looksAt[s.photos[0].url].focus), every: Number((cut.perBeat / 2).toFixed(3)), bg: look.bg, art: look.art, accent: look.accent });
      cut.say(...line('this-week'), { at: 0, len, hard: true, most: 180 });
      cut.shot('deal', len, { kick: 0.03 });
    } },
    'front-page': { least: 4, go(len) {
      cut.say(...line('this-week'), { at: 0, len, hard: true, most: 180 });
      viewsFor(cut, { look })('tile', len, { type: 'cut' }, { from: 2.6 });
    } },
  }[structure];

  fillCut(cut, [
    ...(opening ? [opening] : []),
    ...order.map(tell),
    { least: END, go(len) {
      cut.say(...line(question % 2 ? 'biggest' : 'which-one'), { at: cut.at, len: len - 2, zone: 'high', most: 150 });
      cut.say(...line('site'), { at: cut.at + len - 2, len: 2, zone: { y: 300, height: 150 }, face: 'plain', most: 116, hard: true });
      const top = order.find((s) => !s.outlet && !s.pageHold && !s.standIn && s.photos.length);
      viewsFor(cut, { look: lookOf(top?.eraId ?? 'tloas'), story: top })('held', len, entrance(4));
    } },
  ]);
  return { ...cut.done({ beat: poster }), facts };
}

export const beatsNeeded = ({ stories }, perBeat, structure) => stories.reduce((sum, s) => sum + beatsOf(s, perBeat), 0) + (structure === 'straight-in' ? 0 : 4) + END;
