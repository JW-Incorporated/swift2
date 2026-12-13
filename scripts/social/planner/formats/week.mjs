// This week in Taylor: the three or four stories that mattered, 16 to 20 seconds.
// Confirmed stories from the vault, and reported ones only with the outlet named on screen.
import { lookOf, oncePerEvent } from '../material.mjs';
import { HELD, beatsFor, entrance, startCut } from '../cut.mjs';
import { line } from '../lines.mjs';
import { readingTime } from '../words.mjs';

export const KIND = 'week';
export const BAR = 0;
const DAY_MS = 86_400_000;
const WEEKDAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const at = ({ year, month, day }) => Date.UTC(year, month - 1, day);
const names = (story) => new Set((story.title.match(/\p{Lu}[\p{L}’']{3,}/gu) ?? []).filter((w) => !['Taylor', 'Swift', 'Knew', 'With'].includes(w)));

/** The same news told by the vault and by the feed: one is enough, and the vault's is the better told. */
const sameNews = (a, b) => [...names(a)].filter((w) => names(b).has(w)).length >= 2;

/** The seven days up to `date`. One candidate, or none when fewer than three stories are worth telling. */
export function candidates({ vault, live }, date) {
  const end = Date.parse(date);
  const fresh = (s) => !s.hold && s.date?.day && at(s.date) <= end && at(s.date) > end - 7 * DAY_MS && s.interest >= BAR;
  const told = oncePerEvent(vault.filter(fresh));
  for (const story of live.filter(fresh).sort((a, b) => b.interest - a.interest)) if (!told.some((other) => sameNews(other, story))) told.push(story);
  const short = told.filter((s) => s.pieces.reduce((sum, p) => sum + readingTime(p), 0) <= 4.6);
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
  const cut = startCut({ id: key, title: 'This week in Taylor', track, look, backdrop: look.bg });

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
    cut.scene('deal', { scene: 'drawn', kind: 'deal', photos: pictured.map((s) => s.photos[0].url), items: pictured.map((s) => s.id), focus: pictured.map((s) => looksAt[s.photos[0].url].focus), every: Number((cut.perBeat / 2).toFixed(3)), ...room });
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
    const label = structure === 'countdown' ? `${order.length - i}` : WEEKDAYS[new Date(at(story.date)).getUTCDay()];
    const photo = story.photos[0];
    const name = `story${i}`;
    const tilt = [-3, 2.5, -2, 3][i % 4];
    if (photo) cut.scene(name, { scene: 'drawn', kind: 'print', item: story.id, photo: photo.url, credit: photo.credit, focus: looksAt[photo.url].focus, ratio: looksAt[photo.url].ratio, label, tilt, ...room });
    else cut.scene(name, { scene: 'drawn', kind: 'leaf', item: story.id, day: story.date.day, name: WEEKDAYS[new Date(at(story.date)).getUTCDay()], label: structure === 'countdown' ? label : null, tilt, ...room });
    tellStory(cut, said(story), cut.at, beats[i]);
    if (photo) posterBeat = cut.at + Math.min(beats[i] - 0.5, 1.6);
    cut.shot(name, beats[i], i === 0 && structure === 'straight-in' ? { kick: 0.02 } : { enter: entrance(i + (structure === 'diary' ? 2 : 0)) });
  }
  const top = stories[0];
  cut.say(...line(question % 2 ? 'biggest' : 'which-one'), { at: cut.at, len: 2, zone: 'high', most: 150 });
  cut.say(...line('site'), { at: cut.at + 2, len: END - 2, zone: { y: 300, height: 150 }, face: 'plain', most: 116, hard: true });
  cut.shot(cut.scene('page', { scene: 'story-page', item: top.id, start: 0, distance: 220, seconds: 3.4, scale: 3 }), END, { in: 0, speed: 0.9, enter: entrance(4), cam: [{ b: 0, ...HELD }, { b: END, ...HELD, y: 1.6 }] });
  return { ...cut.done({ beat: posterBeat }), facts };
}

/** Pieces of one story across its beats, on half beats. */
function tellStory(cut, pieces, start, len) {
  const need = pieces.map(([piece]) => readingTime(piece));
  const total = need.reduce((a, b) => a + b, 0);
  if (total > len * cut.perBeat + 0.5) throw new Error(`a story needs ${total.toFixed(1)} s to read and has ${(len * cut.perBeat).toFixed(1)} s`);
  let from = start;
  pieces.forEach(([piece, source], i) => {
    const until = i === pieces.length - 1 ? start + len : Math.max(from + 1, Math.round((from + (need[i] / total) * len) * 2) / 2);
    cut.say(piece, source, { at: from, len: until - from, most: 150, ...(i === 0 && from === 0 ? { hard: true } : {}) });
    from = until;
  });
}

export function beatsNeeded({ stories }, perBeat, structure) {
  const read = stories.reduce((sum, s) => sum + (s.outlet ? readingTime('x reports') : 0) + s.pieces.reduce((a, p) => a + readingTime(p), 0), 0);
  return (structure === 'straight-in' ? 4 : 8) + Math.ceil(read / perBeat) + stories.length - 1;
}
export { beatsFor };
