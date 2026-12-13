// Site cut: the site itself as the subject, filmed as someone would use it. 12 to 18 seconds.
// Five different videos, each about something else every time: one era, two eras set against each
// other, a search, a theme through the eras, the web of clues.
import { openingAlbum } from '../../studio/stories.mjs';
import { HELD, entrance, fillCut, startCut } from '../cut.mjs';
import { line, THEMES } from '../lines.mjs';
import { ERA_IDS, lookOf } from '../material.mjs';

export const KIND = 'site-cut';
/** Pairs people really argue over. */
const RIVALS = [['reputation', 'lover'], ['folklore', 'evermore'], ['red', '1989'], ['midnights', 'ttpd'], ['fearless', 'speak-now'], ['tloas', 'reputation'], ['1989', 'midnights'], ['debut', 'fearless'], ['folklore', 'red'], ['lover', 'tloas'], ['speak-now', 'red'], ['evermore', 'ttpd']];
/** Searches a fan would type, each with the era whose colours it is filmed in. No lyric, no person but her. */
const QUERIES = [['cardigan', 'folklore'], ['piano', 'ttpd'], ['Grammys', '1989'], ['music video', 'reputation'], ['red carpet', 'midnights'], ['guitar', 'fearless'], ['Nashville', 'debut'], ['friendship bracelet', 'tloas'], ['stadium', 'lover'], ['vault', 'red']];
/** Dots of the Clue Web that came true, tapped one after another (studio/stories.mjs refuses any other). */
const TAPS = [['The Lover house', 'The folklore cabin'], ['Cryptic snake videos', 'Lucky number 13'], ['Last Kiss 1:58 timestamp', 'The Lover house']];
const THEME_STORIES = { 'her looks': /\b(?:gown|dress|corset|suit|bodysuit|jumpsuit|carpet)\b/i, 'the re-recordings': /Taylor[’']s Version/i, 'the Easter eggs': /\b(?:clue|hint|teas\w+|hidden|secret|Easter egg)\b/i };

/** Fine in the archive, wrong beside a drum beat. */
const SOLEMN = /\b(?:protest|leaks?|double standard|masters|feud|death|attack)\b/i;
const good = (s) => !s.hold && !SOLEMN.test(s.title) && s.photos.length && (s.interest >= 14 || (s.category === 'fashion' && s.interest >= 0)) && !['relationship', 'sighting'].includes(s.category);
/** An album named at the head of a title must be the era the story is filed under, or the card looks like a mistake. */
const atHome = (s) => [null, s.eraId].includes(openingAlbum(s.title)) && !s.songEras?.some((era) => era !== s.eraId);
const says = (s, query) => `${s.title} ${s.lead}`.toLowerCase().includes(query.toLowerCase());

export function candidates({ vault }, date) {
  const usable = vault.filter((s) => good(s) && atHome(s)).sort((a, b) => b.interest - a.interest || (a.id < b.id ? -1 : 1));
  const of = (era) => usable.filter((s) => s.eraId === era);
  const make = (structure, subject, stories, extra) => ({ kind: KIND, key: `site-${structure}-${subject}`, timing: 'evergreen', date, stories, pool: stories, score: 0, structures: [structure], ...extra });
  return [
    ...ERA_IDS.map((era) => make('era', era, of(era), { eras: [era], needs: 4 })),
    ...RIVALS.map(([a, b]) => make('versus', `${a}-${b}`, [...of(a), ...of(b)], { eras: [a, b], needs: 4 })),
    ...QUERIES.map(([query, era]) => make('search', query.toLowerCase().replaceAll(' ', '-'), usable.filter((s) => says(s, query)), { eras: [era], query, needs: 3 })),
    ...Object.entries(THEME_STORIES).map(([theme, pattern]) => make('theme', THEMES[theme], usable.filter((s) => pattern.test(s.title) && (THEMES[theme] !== 'fashion' || s.category === 'fashion')), { eras: [], theme, needs: 4, spread: true })),
    ...TAPS.map((taps, i) => make('web', `clues-${i + 1}`, usable.filter((s) => THEME_STORIES['the Easter eggs'].test(s.title)), { eras: ['tloas', 'reputation', 'lover'].slice(i, i + 1), taps, needs: 2, spread: true })),
  ].filter(({ stories, needs }) => stories.length >= needs);
}

/** The stories a cut shows: the best that were not shown lately, and where the eras are the point, one of each. */
export function chooseStories({ pool, needs, spread, eras, structures }, rested) {
  const fresh = pool.filter(rested);
  if (structures[0] === 'versus') return eras.flatMap((era) => fresh.filter((s) => s.eraId === era).slice(0, 2));
  const firsts = spread ? fresh.filter((s, i) => fresh.findIndex((x) => x.eraId === s.eraId) === i) : fresh;
  return firsts.slice(0, needs);
}

export const OPENINGS = { era: 'era-tile', versus: 'strips', search: 'search', theme: 'rail', web: 'constellation' };

const TILE = (zoom, len) => [{ b: 0, spot: 'tile', zoom }, { b: len, spot: 'tile', zoom: 1.04, ease: 'out' }];
const held = (len) => [{ b: 0, ...HELD }, { b: len, ...HELD, y: 1.62 }];

export function build({ stories, date, key, eras, query, theme, taps, structures: [structure] }, { track, question = 0 }) {
  const [year, month, day] = date.split('-').map(Number);
  const home = eras[0] ?? stories[0].eraId;
  const look = lookOf(home);
  const facts = { stories, date: { year, month, day }, eras: eras.map((era) => lookOf(era).name), query, theme };
  const cut = startCut({ id: `${key}-${date}`.toLowerCase(), title: `Site cut: ${key.replaceAll('-', ' ')}`, track, look, backdrop: look.bg, facts });

  const world = (era) => cut.scene(`world-${era}`, { scene: 'era-tile', era, label: false });
  const card = (s, i) => cut.scene(`card-${i}`, { scene: 'story-card', era: s.eraId, item: s.id, seconds: 2.5, drift: 40 });
  const cards = (list, len, from = 0) => list.forEach((s, i) => cut.shot(card(s, i + from), len / list.length, { speed: 1, in: 0.2, kick: 0.02, grade: 1.12, enter: entrance(i + from + 1), cam: [{ b: 0, spot: 'card', fill: 'width', zoom: 1.02 }, { b: len / list.length, spot: 'card', fill: 'width', zoom: 0.97, ease: 'sine' }] }));
  const rail = (name, options) => cut.scene(name, { scene: 'rail-drag', from: 0.06, to: 0.9, seconds: 3.6, ease: 'sine', ...options });
  const open = (s) => cut.scene('open', { scene: 'story-open', era: s.eraId, item: s.id });
  const high = { zone: 'high', face: 'plain', most: 150 };
  const low = { face: 'plain', most: 160, scrim: 'down' };

  /** The end of every site cut: back in the hand, a question, the address. */
  const ending = (scene, frame, options = {}) => ({
    least: 6,
    go(len) {
      cut.say(...line(frame), { at: cut.at, len: len - 3, ...high });
      cut.say(...line('site'), { at: cut.at + len - 3, len: 3, zone: { y: 300, height: 150 }, face: 'plain', most: 116, hard: true });
      cut.shot(scene, len, { in: 0.3, speed: 1.1, enter: { type: 'punch', len: 0.6, amount: 0.4, flash: 0.5, color: look.accent }, cam: held(len), ...options });
    },
  });
  const opening = (story, frame) => ({
    least: 4,
    go(len) {
      cut.say(...line(frame), { at: cut.at + 1.4, len: len - 1.4, ...low });
      cut.shot(open(story), len, { sync: { mark: 'open', beat: cut.at + 1 }, enter: entrance(1), cam: [{ b: 0, zoom: 1.1 }, { b: 1, zoom: 1.2, y: 0.4 }, { b: 1.6, zoom: 1, ease: 'out' }, { b: len, zoom: 1.06, y: 0.2 }] });
    },
  });
  const railShot = (name, options, frame, least = 4) => ({
    least, grow: true,
    go(len) {
      cut.say(...line(frame, frame === 'era-by-era' ? { theme } : {}), { at: cut.at, len, ...high, hard: cut.at === 0 });
      cut.shot(rail(name, options), len, { in: 0.4, speed: [[0, 1.8], [len, 1]], enter: cut.at ? { type: 'drop', len: 0.6 } : { type: 'cut' }, kick: 0.015, cam: held(len) });
    },
  });

  if (structure === 'era') {
    const [era] = eras;
    fillCut(cut, [
      { least: 4, go: (len) => {
        cut.say(...line(question % 2 ? 'her-era' : 'era-world', { era: look.name }), { at: 0, len, hard: true, most: 190 });
        cut.shot(world(era), len, { speed: 0, grade: 1.5, kick: 0.04, cam: TILE(2.8, len) });
      } },
      railShot('rail', { era }, 'scroll-era'),
      { least: 6, grow: true, go: (len) => { cut.say(...line('receipts'), { at: cut.at, len: 2, ...low }); cards(stories.slice(0, 3), len); } },
      opening(stories[3], 'tap-any'),
      ending(cut.scene('wall', { scene: 'era-hero', era, seconds: 4, drift: 160 }), 'your-favorite'),
    ]);
  } else if (structure === 'versus') {
    const [a, b] = eras;
    const names = { era: lookOf(a).name, other: lookOf(b).name };
    const two = [world(a), world(b)];
    const strips = (len, options) => cut.shot([], len, { strips: two, crop: 'tile', speed: 0, grade: 1.5, reveal: 0.25, lead: 0.6, kick: 0.04, ...options });
    const side = (era, list, n) => ({ least: 5, grow: true, go: (len) => {
      cut.say(...line('era-world', { era: lookOf(era).name }), { at: cut.at, len: 2, most: 180, accent: lookOf(era).accent });
      cut.shot(world(era), 2, { speed: 0, grade: 1.5, kick: 0.03, enter: entrance(n), cam: TILE(1.7, 2) });
      cards(list, len - 2, n * 2);
    } });
    fillCut(cut, [
      { least: 4, go: (len) => { cut.say(...line('or', names), { at: 0, len, hard: true, zone: 'middle', most: 180 }); strips(len, { cam: [{ b: 0, zoom: 1.6, x: 0.3 }, { b: len, zoom: 1, x: 0.5, ease: 'out' }] }); } },
      side(a, stories.slice(0, 2), 0),
      side(b, stories.slice(2, 4), 1),
      { least: 5, go: (len) => {
        cut.say(...line('all-changes'), { at: cut.at + 3.1, len: len - 3.1, ...low });
        cut.shot(cut.scene('switch', { scene: 'era-switch', from: a, to: b }), len, { sync: { mark: 'enter', beat: cut.at + 3 }, enter: { type: 'whip', len: 0.5, from: 'right' }, cam: [{ b: 0, ...HELD }, { b: 2.9, ...HELD }, { b: 3.5, zoom: 1.06, y: 0.2, ease: 'out' }, { b: len, zoom: 1.12, y: 0.2 }] });
      } },
      { least: 5, go: (len) => {
        cut.say(...line('pick-side'), { at: cut.at, len: len - 2, zone: 'middle', most: 180 });
        cut.say(...line('site'), { at: cut.at + len - 2, len: 2, zone: 'middle', face: 'plain', most: 116, hard: true });
        strips(len, { dim: { from: 0, to: 0.45 }, enter: { type: 'punch', len: 0.5, amount: 0.5, flash: 0.5 }, cam: [{ b: 0, zoom: 1 }, { b: len, zoom: 1.12, ease: 'sine' }] });
      } },
    ]);
  } else if (structure === 'search') {
    const prints = stories.slice(0, 3);
    fillCut(cut, [
      { least: 6, go: (len) => {
        cut.say(...line('look-up', { query }), { at: 0, len: 3, ...high, hard: true });
        cut.say(...line('receipts'), { at: 3, len: len - 3, ...high });
        cut.shot(cut.scene('search', { scene: 'search', era: home, query, seconds: 1.8 }), len, { sync: { mark: 'results', beat: 2.6 }, kick: 0.02, cam: held(len) });
      } },
      { least: 9, grow: true, go: (len) => cards(prints, len) },
      opening(stories[0], 'tap-any'),
      ending(cut.scene('hero', { scene: 'era-hero', era: home, seconds: 4, drift: 160 }), 'your-word'),
    ]);
  } else if (structure === 'theme') {
    fillCut(cut, [
      railShot('rail', { lens: THEMES[theme] }, 'era-by-era'),
      { least: 12, grow: true, go: (len) => stories.slice(0, 4).forEach((s, i) => {
        const part = len / 4;
        cut.shot(world(s.eraId), part / 3, { speed: 0, grade: 1.5, kick: 0.03, enter: entrance(i), cam: [{ b: 0, spot: 'tile', zoom: 1.2 }, { b: part / 3, spot: 'tile', ease: 'out' }] });
        cards([s], (part * 2) / 3, i);
      }) },
      ending(rail('back', { lens: THEMES[theme], from: 0.9, to: 0.1, seconds: 3.4 }), 'which-wins'),
    ]);
  } else {
    const sky = cut.scene('sky', { scene: 'constellation', taps, gap: 0.6 });
    fillCut(cut, [
      { least: 7, go: (len) => {
        cut.say(...line('every-clue'), { at: 0, len: 3, ...high, scrim: 'up', hard: true });
        cut.say(...line('follow-line'), { at: 3, len: len - 3, ...high, scrim: 'up' });
        cut.shot(sky, len, { sync: { mark: 'tap1', beat: 2 }, kick: 0.02, cam: [{ b: 0, zoom: 2.4, x: 0.75, y: 0.4 }, { b: 2, zoom: 1.75, x: 0.68, y: 0.36, ease: 'out' }, { b: 3.1, zoom: 1.07, x: 0.5, y: 0.6, ease: 'inOut' }, { b: len, zoom: 1.12, x: 0.5, y: 0.62 }] });
      } },
      railShot('rail', { lens: 'easter-eggs' }, 'how-far'),
      { least: 6, grow: true, go: (len) => cards(stories.slice(0, 2), len) },
      ending(rail('back', { lens: 'hidden-clues', from: 0.9, to: 0.1, seconds: 3.4 }), 'get-lost'),
    ]);
  }
  return { ...cut.done({ beat: 1.6 }), facts };
}

const LEAST = { era: 24, versus: 24, search: 25, theme: 22, web: 23 };
export const beatsNeeded = ({ structures: [structure] }) => LEAST[structure];
