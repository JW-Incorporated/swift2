// This week in Taylor: the three or four stories that mattered, 16 to 20 seconds.
// Confirmed stories from the vault, and reported ones only with the outlet named on screen.
import { lookOf, oncePerEvent } from '../material.mjs';
import { emblemFor } from '../emblems.mjs';
import { HELD, entrance, startCut } from '../cut.mjs';
import { line } from '../lines.mjs';
import { WEEKDAYS } from '../words-gate.mjs';
import { readingTime } from '../words.mjs';

export const KIND = 'week';
export const BAR = 0;
const DAY_MS = 86_400_000;
/** Each story in a light of its own, so four stories do not look like one. */
const LIGHTS = ['tloas', 'midnights', 'lover', '1989'];
const at = ({ year, month, day }) => Date.UTC(year, month - 1, day);
const names = (story) => new Set((story.title.match(/\p{Lu}[\p{L}’']{3,}/gu) ?? []).filter((w) => !['Taylor', 'Swift', 'Knew', 'With'].includes(w)));

/** The same news told by the vault and by the feed: one is enough, and the vault's is the better told. */
const sameNews = (a, b) => [...names(a)].filter((w) => names(b).has(w)).length >= 2;

/** The seven days up to `date`. One candidate, or none when fewer than three stories are worth telling. */
export function candidates({ vault, live }, date) {
  const end = Date.parse(date);
  const fresh = (s) => !s.hold && !(s.outlet && /\p{N}/u.test(s.title)) && s.date?.day && at(s.date) <= end && at(s.date) > end - 7 * DAY_MS && s.interest >= BAR;
  const told = oncePerEvent(vault.filter(fresh));
  for (const story of live.filter(fresh).sort((a, b) => b.interest - a.interest)) if (!told.some((other) => sameNews(other, story))) told.push(story);
  const short = told.filter((s) => s.pieces.reduce((sum, p) => sum + readingTime(p), 0) <= 5.4);
  const best = short.sort((a, b) => b.interest - a.interest || (a.id < b.id ? -1 : 1)).slice(0, 4);
  if (best.length < 3) return [];
  return [{ kind: KIND, key: `${KIND}-${date}`, timing: 'news', date, stories: best, score: 100, structures: ['countdown', 'straight-in', 'diary'].filter((s) => s !== 'countdown' || best.filter((x) => x.photos.length).length >= 2) }];
}

export const OPENINGS = { countdown: 'deal', 'straight-in': 'story-first', diary: 'leaf' };

export function build({ stories, date, key }, { structure, track, question = 0 }, looksAt) {
  const [year, month, day] = date.split('-').map(Number);
  // The biggest comes last when counting down, first when we go straight in, and a diary goes by the day.
  const order = { countdown: [...stories].reverse(), 'straight-in': stories, diary: [...stories].sort((a, b) => at(a.date) - at(b.date)) }[structure];
  const facts = { stories: order, date: { year, month, day } };
  const look = lookOf('tloas');
  const room = { bg: look.bg, art: look.art, accent: look.accent };
  const cut = startCut({ id: key, title: 'This week in Taylor', track, look, backdrop: look.bg, facts });

  const END = 4;
  const START = structure === 'straight-in' ? 0 : 4;
  const said = (s) => [...(s.outlet ? [line('outlet-says', { outlet: s.outlet })] : []), ...s.pieces.map((piece) => [piece, { story: s.id, field: 'title' }])];
  const weight = order.map((s) => said(s).reduce((sum, [piece]) => sum + readingTime(piece), 0));
  const space = cut.left() - START - END;
  const total = weight.reduce((a, b) => a + b, 0);
  // Whole beats for each story, by how much there is to read; what is left over goes to the last.
  const beats = weight.map((w) => Math.max(3, Math.floor((w / total) * space)));
  beats[beats.length - 1] += space - beats.reduce((a, b) => a + b, 0);

  const pictured = order.filter((s) => s.photos.length);
  if (structure === 'countdown') {
    cut.scene('deal', { scene: 'drawn', kind: 'deal', photos: pictured.map((s) => s.photos[0].url), focus: pictured.map((s) => looksAt[s.photos[0].url].focus), every: Number((cut.perBeat / 2).toFixed(3)), ...room });
    cut.say(...line('this-week'), { at: 0, len: 2, hard: true, most: 170 });
    cut.say(...line('you-missed'), { at: 2, len: 2, most: 170 });
    cut.shot('deal', 4, { kick: 0.03 });
  } else if (structure === 'diary') {
    const first = order[0].date;
    cut.scene('leaf0', { scene: 'drawn', kind: 'leaves', days: [...order, { date: facts.date }].map(({ date: d }) => ({ day: d.day, name: WEEKDAYS[new Date(at(d)).getUTCDay()] })).slice(0, 5), every: Number(cut.perBeat.toFixed(3)), month: first.month, ...room });
    cut.say(...line('her-week'), { at: 0, len: 4, hard: true, most: 170 });
    cut.shot('leaf0', 4, { kick: 0.02 });
  }
  let posterBeat = cut.at + 1.6;
  for (const [i, story] of order.entries()) {
    const light = lookOf(LIGHTS[i % LIGHTS.length]);
    const own = { bg: light.bg, art: light.art, accent: light.accent };
    const label = structure === 'straight-in' && i === 0 ? 'THIS WEEK' : structure === 'countdown' ? `${order.length - i}` : WEEKDAYS[new Date(at(story.date)).getUTCDay()];
    const photo = story.photos[0];
    const name = `story${i}`;
    const tilt = [-3, 2.5, -2, 3][i % 4];
    if (photo) cut.scene(name, { scene: 'drawn', kind: 'print', ...shows(story), photo: photo.url, credit: photo.credit, focus: looksAt[photo.url].focus, ratio: looksAt[photo.url].ratio, label, tilt, ...own });
    else if (emblemFor(story.title)) cut.scene(name, { scene: 'drawn', kind: 'emblem', ...shows(story), name: emblemFor(story.title), label, ...own });
    else cut.scene(name, { scene: 'drawn', kind: 'leaf', ...shows(story), day: story.date.day, name: WEEKDAYS[new Date(at(story.date)).getUTCDay()], label: structure === 'diary' || (structure === 'straight-in' && i > 0) ? null : label, tilt, ...own });
    tellStory(cut, said(story), cut.at, beats[i], light.accent);
    if (photo) posterBeat = cut.at + Math.min(beats[i] - 0.5, 1.6);
    const enter = i === 0 && structure === 'straight-in' ? { kick: 0.02 } : { enter: entrance(i + (structure === 'diary' ? 2 : 0)) };
    // A story that takes long to read is seen twice: whole, then close.
    const first = beats[i] >= 6 ? Math.ceil(beats[i] / 2) : beats[i];
    cut.shot(name, first, enter);
    if (first < beats[i]) {
      cut.reel.scenes[name].seconds = Math.ceil((cut.seconds(beats[i]) + 0.45) * 10) / 10;
      const len = beats[i] - first;
      cut.shot(name, len, { in: Number(cut.seconds(first).toFixed(3)), enter: { type: 'punch', len: 0.5, amount: 0.35, flash: 0.2 }, cam: [{ b: 0, zoom: 1.18, x: 0.36, y: 0.51 }, { b: len, zoom: 1.27, x: 0.36, y: 0.51, ease: 'sine' }] });
    }
  }
  cut.say(...line(question % 2 ? 'biggest' : 'which-one'), { at: cut.at, len: 2, zone: 'high', most: 150 });
  cut.say(...line('site'), { at: cut.at + 2, len: END - 2, zone: { y: 300, height: 150 }, face: 'plain', most: 116, hard: true });
  const top = stories.find((s) => !s.outlet && !s.pageHold && s.photos.length);
  cut.shot(cut.scene('page', top ? { scene: 'story-page', era: top.eraId, item: top.id, start: 0, distance: 220, seconds: 3.4, scale: 3 } : { scene: 'era-hero', era: 'tloas', seconds: 3.4, drift: 120 }), END, { in: 0, speed: 0.9, enter: entrance(4), cam: [{ b: 0, ...HELD }, { b: END, ...HELD, y: 1.6 }] });
  return { ...cut.done({ beat: posterBeat }), facts };
}

/** A vault story is named, so the studio looks it up. One from the feed has no record there; its outlet is on screen. */
const shows = (story) => (story.outlet ? {} : { era: story.eraId, item: story.id });

/** Pieces of one story across its beats, on half beats. */
function tellStory(cut, pieces, start, len, accent) {
  const need = pieces.map(([piece]) => readingTime(piece));
  const total = need.reduce((a, b) => a + b, 0);
  if (total > len * cut.perBeat + 0.5) throw new Error(`a story needs ${total.toFixed(1)} s to read and has ${(len * cut.perBeat).toFixed(1)} s`);
  let from = start;
  pieces.forEach(([piece, source], i) => {
    const until = i === pieces.length - 1 ? start + len : Math.max(from + 1, Math.round((from + (need[i] / total) * len) * 2) / 2);
    cut.say(piece, source, { at: from, len: until - from, most: 150, accent, ...(i === 0 && from === 0 ? { hard: true } : {}) });
    from = until;
  });
}

export function beatsNeeded({ stories }, perBeat, structure) {
  const read = stories.reduce((sum, s) => sum + (s.outlet ? readingTime('x reports') : 0) + s.pieces.reduce((a, p) => a + readingTime(p), 0), 0);
  return (structure === 'straight-in' ? 4 : 8) + Math.ceil(read / perBeat) + stories.length - 1;
}
