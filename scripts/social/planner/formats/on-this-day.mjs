// On this day: one story from the archive, on its own date. 10 to 16 seconds.
// Four ways to tell it, each with its own first second; which ones a story can carry depends on
// whether it has a picture and a summary short enough to read.
import { lookOf, oncePerEvent } from '../material.mjs';
import { HELD, beatsFor, entrance, fillCut, startCut } from '../cut.mjs';
import { line } from '../lines.mjs';
import { dayLabel } from '../words.mjs';

export const KIND = 'on-this-day';
/** Below this a story is an errand or a footnote, and the day goes without. */
export const BAR = 20;

/** Stories whose calendar day is `date` and that are at least two years old, best first. */
export function candidates({ vault }, date) {
  const [year, month, day] = date.split('-').map(Number);
  const same = vault.filter((s) => !s.hold && !s.pageHold && s.date?.day === day && s.date.month === month && year - s.date.year >= 2 && s.interest >= BAR);
  return oncePerEvent(same).map((story) => ({
    kind: KIND, key: `${KIND}-${story.slug}`, timing: 'dated', date, stories: [story], score: story.interest + ((year - story.date.year) % 5 === 0 ? 15 : 0),
    structures: story.photos.length ? ['rewind', 'close-up', 'era-dive'] : ['rewind', 'era-dive'],
  }));
}

export const OPENINGS = { rewind: 'years', 'close-up': 'photo-close', 'era-dive': 'era-tile' };
const QUESTIONS = ['were-you-there', 'who-remembers', 'how-old', 'feels-like', 'first-listen'];

export function build({ stories: [story], date, key }, { structure, track, question = 0 }, looksAt) {
  const look = lookOf(story.eraId);
  const [year] = date.split('-').map(Number);
  const photo = story.photos[0];
  const facts = { stories: [story], date: { year, month: story.date.month, day: story.date.day }, eras: [look.name] };
  const room = { bg: look.bg, art: look.art, accent: look.accent };
  const seen = photo ? looksAt[photo.url] : null;
  const close1 = seen?.close;
  const cut = startCut({ id: `${key}-${year}`.slice(0, 80).replace(/-+$/, ''), title: story.title, track, look, backdrop: look.bg, facts });
  const years = line('years-ago', { years: String(year - story.date.year) });
  const stamp = line('the-date', { day: dayLabel(story.date), year: String(story.date.year) });
  const title = { story: story.id, field: 'title' };

  const page = () => cut.scene('page', { scene: 'story-page', era: story.eraId, item: story.id, start: 0, distance: 260, seconds: 4, scale: 3 });
  const print = (tilt, name = 'print') => cut.scene(name, { scene: 'drawn', kind: 'print', era: story.eraId, item: story.id, photo: photo.url, credit: photo.credit, focus: seen.focus, ratio: seen.ratio, label: String(story.date.year), tilt, ...room });
  const close = (from, to) => cut.scene('close', { scene: 'drawn', kind: 'close', era: story.eraId, item: story.id, photo: photo.url, focus: seen.focus, from, to, ...room });
  const card = () => cut.scene('card', { scene: 'story-card', era: story.eraId, item: story.id, seconds: 4, drift: 60 });

  const opening = {
    rewind() {
      cut.scene('years', { scene: 'drawn', kind: 'years', from: year, to: story.date.year, day: dayLabel(story.date), land: Number((cut.seconds(2)).toFixed(2)), ...room });
      cut.say(...years, { at: 0, len: 4, hard: true, most: 150 });
      cut.shot('years', 4, { kick: 0.02 });
    },
    'close-up'() {
      close(1.7, 1.04);
      cut.say(...years, { at: 0, len: 4, hard: true, most: 160 });
      cut.shot('close', 4, { kick: 0.02 });
    },
    'era-dive'() {
      cut.scene('tile', { scene: 'era-tile', era: story.eraId, label: false });
      cut.say(...line('back-to', { year: String(story.date.year) }), { at: 0, len: 2, hard: true, most: 200 });
      cut.say(...years, { at: 2, len: 2, most: 150 });
      cut.shot('tile', 4, { speed: 0, grade: 1.5, kick: 0.04, cam: [{ b: 0, spot: 'tile', zoom: 2.6 }, { b: 1.6, spot: 'tile', zoom: 1.05, ease: 'out' }, { b: 4, spot: 'tile' }] });
    },
  }[structure];
  const shown = (scene, enter, len) => cut.shot(scene, len, scene === 'card' ? { speed: 0.6, grade: 1.12, enter, cam: [{ b: 0, spot: 'card', fill: 'width' }, { b: len, spot: 'card', fill: 'width', zoom: 1.05, ease: 'sine' }] } : { enter });
  const near = () => (close1 && structure !== 'close-up' ? close(1.02, 1.2) : photo ? print(-2, 'print-again') : card());
  let posterBeat = 1;
  const told = story.leadPieces
    ? [{ least: beatsFor(story.leadPieces, cut.perBeat, 4), grow: true, go: (len) => {
      cut.tell(story.leadPieces, { story: story.id, field: 'lead' }, { at: cut.at, len, face: 'plain', most: 120 });
      shown(near(), entrance(2), len);
    } }]
    : [
      { least: 3, grow: true, go: (len) => { cut.say(...stamp, { at: cut.at, len, most: 150 }); shown(near(), entrance(2), len); } },
      ...(structure === 'era-dive' ? [] : [{ least: 3, grow: true, go: (len) => {
        cut.say(...line('her-era', { era: look.name }), { at: cut.at, len, most: 170 });
        cut.shot(cut.scene('world', { scene: 'era-tile', era: story.eraId, label: false }), len, { speed: 0, grade: 1.5, kick: 0.03, enter: entrance(4), cam: [{ b: 0, spot: 'tile', zoom: 1.6 }, { b: len, spot: 'tile', zoom: 1.03, ease: 'out' }] });
      } }]),
    ];
  fillCut(cut, [
    { least: 4, go: opening },
    { least: beatsFor(story.pieces, cut.perBeat, 4), grow: true, go: (len) => {
      cut.tell(story.pieces, title, { at: cut.at, len });
      shown(photo ? print(structure === 'rewind' ? -3 : 2.5) : card(), entrance(structure === 'close-up' ? 3 : 1), len);
      posterBeat = cut.at - 0.6;
    } },
    ...told,
    { least: 6, go: (len) => {
      cut.say(...line(QUESTIONS[question % QUESTIONS.length]), { at: cut.at, len: len - 3, zone: 'high', most: 150 });
      cut.say(...line('site'), { at: cut.at + len - 3, len: 3, zone: { y: 300, height: 150 }, face: 'plain', most: 116, hard: true });
      cut.shot(page(), len, { in: 0, speed: 0.9, enter: entrance(0), cam: [{ b: 0, ...HELD }, { b: len, ...HELD, y: 1.62 }] });
    } },
  ]);
  return { ...cut.done({ beat: posterBeat }), facts };
}

/** Beats this story needs: the opening, the headline, the summary if it has a short one, the end. */
export function beatsNeeded({ stories: [story] }, perBeat) {
  const lead = story.leadPieces ? beatsFor(story.leadPieces, perBeat, 4) : 6;
  return 4 + beatsFor(story.pieces, perBeat, 4) + lead + 6;
}
