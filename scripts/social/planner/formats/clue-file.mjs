// Clue file: one confirmed clue, shown as the thing itself, then what it meant. 12 to 18 seconds.
import { lookOf } from '../material.mjs';
import { beatsFor, entrance, startCut } from '../cut.mjs';
import { line } from '../lines.mjs';
import { daysApart } from '../words-gate.mjs';

export const KIND = 'clue';

export function candidates({ clues, vault }, date) {
  return clues
    .filter((clue) => !clue.hold)
    .map((clue) => ({ clue, story: vault.find((s) => s.slug === clue.prop.story) }))
    .filter(({ story }) => story && !story.hold)
    .map(({ clue, story }) => ({ kind: KIND, key: clue.id, timing: 'evergreen', date, clue, stories: [story], score: 10, structures: ['thing-first', 'payoff-first', 'case-file'] }));
}

export const OPENINGS = { 'thing-first': 'clue-thing', 'payoff-first': 'era-tile', 'case-file': 'days' };
const CLOSERS = ['did-you-catch', 'would-you', 'what-next'];

export function build({ clue, stories: [story], date, key }, { structure, track, question = 0 }) {
  const [year, month, day] = date.split('-').map(Number);
  const facts = { stories: [story], clue, date: { year, month, day } };
  const [planted, paid] = [lookOf(clue.plant.eraId), lookOf(clue.payoff.eraId)];
  const { picture, opens, where, after } = clue.prop;
  const cut = startCut({ id: key, title: clue.title, track, look: paid, backdrop: paid.bg });
  const source = { story: clue.id, field: 'what' };
  const days = daysApart(clue.plant.date, clue.payoff.date);
  const room = (look) => ({ bg: look.bg, art: look.art, accent: look.accent });
  const opener = line(opens[0], { thing: opens[1] });

  const thing = (name, extra = {}) => cut.scene(name, { scene: 'drawn', ...room(paid), ...picture, ...extra });
  const gap = () => cut.scene('gap', { scene: 'drawn', kind: 'gap', start: clue.plant.dateLabel, end: clue.payoff.dateLabel, days, count: Number(cut.seconds(2.4).toFixed(2)), ...room(paid) });
  const later = days === 1 ? line('one-day-later') : line('n-days-later', { days: String(days) });
  const world = () => cut.scene('world', { scene: 'era-tile', era: clue.payoff.eraId, label: false });
  const decode = () => cut.scene('decode', { scene: 'decode', clue: clue.id, seconds: 2.6, scale: 3.5 });

  const whereBeats = beatsFor(where, cut.perBeat, 4);
  const afterBeats = beatsFor(after, cut.perBeat, 4);
  if (structure === 'thing-first') {
    cut.say(...opener, { at: 0, len: 4, hard: true, most: 165 });
    cut.shot(thing('thing'), 4, { kick: 0.03 });
    cut.tell(where, source, { at: cut.at, len: whereBeats, face: 'plain', most: 130 });
    cut.shot(thing('again', { blur: 40, accent: planted.accent === paid.accent ? paid.accent : planted.accent, label: picture.label, shade: 0.5 }), whereBeats, { enter: entrance(1), cam: [{ b: 0, zoom: 1.35, x: 0.5, y: 0.34 }, { b: whereBeats, zoom: 1.12, x: 0.5, y: 0.34, ease: 'out' }] });
    cut.say(...later, { at: cut.at + 0.5, len: 3.5, most: 170 });
    cut.shot(gap(), 4, { enter: entrance(0) });
  } else if (structure === 'case-file') {
    cut.say(...line('planted', { plantLabel: clue.plant.dateLabel }), { at: 0, len: 2, hard: true, most: 165 });
    cut.say(...later, { at: 2, len: 2, most: 170 });
    cut.shot(gap(), 4, { kick: 0.02 });
    cut.say(...opener, { at: cut.at, len: 4, most: 165 });
    cut.shot(thing('thing'), 4, { enter: entrance(1) });
    cut.tell(where, source, { at: cut.at, len: whereBeats, face: 'plain', most: 130 });
    cut.shot(thing('again', { blur: 40, shade: 0.5 }), whereBeats, { enter: entrance(3), cam: [{ b: 0, zoom: 1.35, x: 0.5, y: 0.34 }, { b: whereBeats, zoom: 1.12, x: 0.5, y: 0.34, ease: 'out' }] });
  } else {
    cut.say(...line('era-world', { era: paid.name }), { at: 0, len: 2, hard: true, most: 180 });
    cut.say(...opener, { at: 2, len: 2, most: 160 });
    cut.shot(world(), 2, { speed: 0, grade: 1.5, kick: 0.04, cam: [{ b: 0, spot: 'tile', zoom: 2 }, { b: 2, spot: 'tile', ease: 'out' }] });
    cut.shot(thing('thing'), 2, { enter: { type: 'punch', len: 0.5, amount: 0.6, flash: 0.5 } });
    cut.tell(where, source, { at: cut.at, len: whereBeats, face: 'plain', most: 130 });
    cut.shot(thing('again', { blur: 40, shade: 0.5 }), whereBeats, { enter: entrance(3), cam: [{ b: 0, zoom: 1.35, x: 0.5, y: 0.34 }, { b: whereBeats, zoom: 1.12, x: 0.5, y: 0.34, ease: 'out' }] });
    cut.say(...later, { at: cut.at + 0.5, len: 3.5, most: 170 });
    cut.shot(gap(), 4, { enter: entrance(0) });
  }
  facts.eras = [paid.name];
  const spare = cut.left() - 5 - afterBeats;
  if (spare < 0) throw new Error(`"${key}" needs ${-spare} more beats`);
  cut.tell(after, source, { at: cut.at, len: afterBeats + spare, most: 150 });
  cut.shot(world(), afterBeats + spare, { speed: 0, grade: 1.45, kick: 0.03, enter: { type: 'punch', len: 0.6, amount: 0.6, flash: 0.8, color: paid.accent }, cam: [{ b: 0, spot: 'tile', zoom: 1.3 }, { b: afterBeats + spare, spot: 'tile', zoom: 1, ease: 'out' }] });
  cut.say(...line(CLOSERS[question % CLOSERS.length]), { at: cut.at, len: 3, zone: 'high', most: 150, scrim: 'up' });
  cut.say(...line('site'), { at: cut.at + 3, len: 2, zone: { y: 300, height: 150 }, face: 'plain', most: 116, hard: true, scrim: 'up' });
  cut.shot(decode(), 5, { sync: { mark: 'reveal', beat: cut.at + 2 }, enter: entrance(3), cam: [{ b: 0, zoom: 1.02, y: 0.4 }, { b: 5, zoom: 1.1, y: 0.4 }] });
  return { ...cut.done({ beat: structure === 'case-file' ? 5.5 : 1.5 }), facts };
}

export const beatsNeeded = ({ clue }, perBeat) => 13 + beatsFor(clue.prop.where, perBeat, 4) + beatsFor(clue.prop.after, perBeat, 4);
