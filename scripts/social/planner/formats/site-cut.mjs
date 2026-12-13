// Site cut: the site itself as the subject, filmed as someone would use it. 12 to 18 seconds.
// Five different videos, each about something else every time: one era, two eras set against each
// other, a search, a theme through the eras, the web of clues.
import { openingAlbum } from '../../studio/stories.mjs';
import { HELD, RUN_UP, entrance, fillCut, startCut } from '../cut.mjs';
import { line, THEMES } from '../lines.mjs';
import { ERA_IDS, lookOf } from '../material.mjs';
import { viewsFor } from '../views.mjs';
import { CLUE_SCRIPTS } from '../written/clues.mjs';

export const KIND = 'site-cut';
/** Pairs people really argue over. */
const RIVALS = [['reputation', 'lover'], ['folklore', 'evermore'], ['red', '1989'], ['fearless', 'speak-now'], ['tloas', 'reputation'], ['1989', 'midnights'], ['debut', 'fearless'], ['folklore', 'red'], ['lover', 'tloas'], ['speak-now', 'red'], ['red', 'lover'],
  ['debut', 'tloas'], ['fearless', '1989'], ['reputation', 'midnights'], ['lover', 'folklore'], ['speak-now', 'evermore'], ['1989', 'reputation'], ['midnights', 'tloas']];
/** Era pages that open on what the studio refuses: in the newest a story that is only reported, in TTPD a look back at a past romance. */
const UNFILMED = ['tloas', 'ttpd'];
/** Not "VMAs": its result list shows a politics story, which the studio refuses. Searches a fan would type, each with the era whose colours it is filmed in. No lyric, no person but her. */
const QUERIES = [['cardigan', 'folklore'], ['piano', 'evermore'], ['Grammys', '1989'], ['music video', 'reputation'], ['red carpet', 'midnights'], ['guitar', 'fearless'], ['Nashville', 'debut'], ['friendship bracelet', 'tloas'], ['stadium', 'lover'], ['vault', 'red'],
  ['AMAs', '1989'], ['boots', 'fearless'], ['gown', 'speak-now'], ['sequined', 'midnights'], ['country', 'debut'], ['film', 'tloas'], ['surprise', 'folklore'], ['opening night', 'lover'], ['record', 'red']];
/** Runs through the Clue Web: dots that came true to tap (studio/stories.mjs refuses any other), then two confirmed clues to open. */
const WEBS = [
  { taps: ['The Lover house', 'The folklore cabin'], open: ['clue-orange-door-showgirl', 'clue-lover-426-countdown'], trail: 'The Snake' },
  { taps: ['Cryptic snake videos', 'Lucky number 13'], open: ['clue-iheartradio-butterfly-stilettos', 'clue-1989-elevator-eighteen'], trail: 'The Number 13' },
  { taps: ['Last Kiss 1:58 timestamp', 'The Lover house'], open: ['clue-showgirl-1212-countdown', 'clue-fearless-april-ninth'], trail: 'The Snake' },
];
const THEME_STORIES = { 'her looks': /\b(?:gown|dress|corset|suit|bodysuit|jumpsuit|carpet)\b/i, 'the re-recordings': /Taylor[’']s Version/i };

/** Fine in the archive, wrong beside a drum beat. */
const SOLEMN = /\b(?:protest|leaks?|double standard|masters|feud|death|attack|loses|lost|zero wins|shut out)\b/i;
const good = (s) => !s.hold && !s.pageHold && !s.folded && !SOLEMN.test(s.title) && s.photos.length && (s.interest >= 14 || (s.category === 'fashion' && s.interest >= 0)) && !['relationship', 'sighting'].includes(s.category);
/** An album named at the head of a title must be the era the story is filed under, or the card looks like a mistake. */
const atHome = (s) => [null, s.eraId].includes(openingAlbum(s.title)) && !s.songEras?.some((era) => era !== s.eraId);
const says = (s, query) => `${s.title} ${s.lead}`.toLowerCase().includes(query.toLowerCase());

export function candidates({ vault, clues }, date) {
  const usable = vault.filter((s) => good(s) && atHome(s)).sort((a, b) => b.interest - a.interest || (a.id < b.id ? -1 : 1));
  const of = (era) => usable.filter((s) => s.eraId === era);
  const make = (structure, subject, stories, extra) => ({ kind: KIND, key: `site-${structure}-${subject}`, timing: 'evergreen', date, stories, pool: stories, score: 0, structures: [structure], ...extra });
  return [
    ...ERA_IDS.filter((era) => !UNFILMED.includes(era)).map((era) => make('era', era, of(era), { eras: [era], needs: 4 })),
    ...RIVALS.map(([a, b]) => make('versus', `${a}-${b}`, [...of(a), ...of(b)], { eras: [a, b], needs: 4 })),
    ...QUERIES.map(([query, era]) => make('search', query.toLowerCase().replaceAll(' ', '-'), usable.filter((s) => says(s, query)), { eras: [era], query, needs: 3 })),
    ...Object.entries(THEME_STORIES).map(([theme, pattern]) => make('theme', THEMES[theme], usable.filter((s) => pattern.test(s.title) && (THEMES[theme] !== 'fashion' || s.category === 'fashion')), { eras: [], theme, needs: 4, spread: true })),
    ...WEBS.map((web, i) => {
      const opened = web.open.map((id) => clues.find((clue) => clue.id === id && !clue.hold)).filter(Boolean);
      const stories = [...new Set(opened.flatMap(({ id }) => CLUE_SCRIPTS[id]?.stories ?? []).map((id) => vault.find((s) => s.id === id && !s.hold)).filter(Boolean))];
      return make('web', `clues-${i + 1}`, opened.length === 2 ? stories : [], { eras: [], web, opened, needs: 2 });
    }),
  ].filter(({ stories, needs }) => stories.length >= needs);
}

/** A look she wore is always a picture of her, where a tour or a record may be a stage or a sleeve: it opens. */
const herFirst = (list) => {
  const look = list.find((s) => s.category === 'fashion');
  return look ? [look, ...list.filter((s) => s !== look)] : list;
};
/** More stories than are shown: some photos will not load. */
const SPARE = 4;
/** The stories a cut shows: the best that were not shown lately, and where the eras are the point, one of each. */
export function chooseStories({ pool, needs, spread, eras, structures }, rested) {
  // Two stories of one evening share their pictures.
  const sameDay = (a, b) => a.eraId === b.eraId && a.date.day && ['year', 'month', 'day'].every((part) => a.date[part] === b.date[part]);
  const fresh = pool.filter(rested).filter((s, i, list) => list.findIndex((other) => sameDay(other, s)) === i || !s.date.day);
  if (structures[0] === 'versus') return eras.flatMap((era) => herFirst(fresh.filter((s) => s.eraId === era)).slice(0, SPARE));
  if (structures[0] === 'era') return herFirst(fresh).slice(0, needs + SPARE);
  const firsts = spread ? fresh.filter((s, i) => fresh.findIndex((x) => x.eraId === s.eraId) === i) : fresh;
  return firsts.slice(0, needs + SPARE);
}

/** Ways to say the same thing, so two site cuts in a row do not share their words. */
const WAYS = {
  proof: ['receipts', 'dates-sources', 'keeps-going'],
  open: ['tap-any', 'full-story', 'step-inside'],
  word: ['your-word', 'you-type', 'try-yours'],
  era: ['your-favorite', 'your-era', 'miss-most'],
};

export const OPENINGS = { era: 'era-tile', versus: 'strips', search: 'search', theme: 'rail', web: 'constellation' };

const TILE = (zoom, len) => [{ b: 0, spot: 'tile', zoom }, { b: len, spot: 'tile', zoom: 1.06, ease: 'out' }];
const held = (len) => [{ b: 0, ...HELD }, { b: len, ...HELD, y: 1.62 }];

export function build({ stories, date, key, eras, query, theme, web, opened, structures: [structure] }, { track, question = 0 }, looksAt = {}) {
  const [year, month, day] = date.split('-').map(Number);
  const home = eras[0] ?? stories[0].eraId;
  const look = lookOf(home);
  const facts = { stories, date: { year, month, day }, eras: eras.map((era) => lookOf(era).name), query, theme };
  const cut = startCut({ id: `${key}-${date}`.toLowerCase(), title: `Site cut: ${key.replaceAll('-', ' ')}`, track, look, backdrop: look.bg, facts });

  const world = (era) => cut.scene(`world-${era}`, { scene: 'era-tile', era, label: false });
  const card = (s, i, len) => cut.scene(`card-${i}`, { scene: 'story-card', era: s.eraId, item: s.id, seconds: cut.film(len + 0.5), drift: 40 });
  const view = (s, ...how) => viewsFor(cut, { look: lookOf(s.eraId), looksAt, story: s })(...how);
  const cardShot = (s, len, enter) => cut.shot(card(s, Object.keys(cut.reel.scenes).length, len), len, { speed: 1, in: 0.2, kick: 0.02, grade: 1.12, enter, cam: [{ b: 0, spot: 'card', fill: 'width', zoom: 1.04 }, { b: len, spot: 'card', fill: 'width', zoom: 0.96, ease: 'sine' }] });
  /** The photo edge to edge, then the card that says what it is: never card after card. */
  const looks = (list, len, n = 0) => {
    const steps = list.flatMap((s) => [[s, 'photo'], [s, 'card']]);
    const count = Math.min(steps.length, len, Math.max(2, Math.round(cut.seconds(len) / 1.2)));
    const base = Math.floor(len / count);
    steps.slice(0, count).forEach(([s, how], i) => {
      const part = base + (i >= count - (len - base * count) ? 1 : 0);
      const enter = entrance(n + i);
      if (how === 'card') cardShot(s, part, enter);
      else view(s, 'close', part, enter, i % 4 ? { from: 1.15, to: 1.6 } : { from: 1.7, to: 1.15 });
    });
  };
  const rail = (name, options) => cut.scene(name, { scene: 'rail-drag', from: 0.06, to: 0.9, seconds: 3.6, ease: 'sine', ...options });
  const open = (s) => cut.scene('open', { scene: 'story-open', era: s.eraId, item: s.id });
  const way = (what, step = 1) => WAYS[what][Math.floor(question / step) % WAYS[what].length];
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
      cut.shot(open(story), len, { sync: { mark: 'open', beat: cut.at + cut.after(RUN_UP.open) }, enter: entrance(1), cam: [{ b: 0, zoom: 1.1 }, { b: 1, zoom: 1.2, y: 0.4 }, { b: 1.6, zoom: 1, ease: 'out' }, { b: len, zoom: 1.06, y: 0.2 }] });
    },
  });
  const railShot = (name, options, frame, least = 4) => ({
    least, grow: true,
    go(len) {
      cut.say(...line(frame, frame === 'era-by-era' ? { theme } : {}), { at: cut.at, len, ...high, hard: cut.at === 0 });
      cut.shot(rail(name, { seconds: Math.max(3, cut.film(len, 1.45)), ...options }), len, { in: 0.4, speed: [[0, 1.8], [len, 1]], enter: cut.at ? { type: 'drop', len: 0.6 } : { type: 'cut' }, kick: 0.015, cam: held(len) });
    },
  });

  if (structure === 'era') {
    const [era] = eras;
    fillCut(cut, [
      { least: 5, go: (len) => {
        cut.say(...line('era-world', { era: look.name }), { at: 0, len, hard: true, most: 190 });
        // Her face first, then the world behind it.
        view(stories[0], 'close', len - 2, { type: 'cut' }, { from: 1.7, to: 1.2 });
        cut.shot(world(era), 2, { speed: 0, grade: 1.5, kick: 0.04, enter: entrance(1), cam: TILE(1.9, 2) });
      } },
      // Not the era's time rail: it runs on into the newest era, where some stories are only reported.
      { least: 4, go: (len) => {
        cut.say(...line('her-era', { era: look.name }), { at: cut.at, len, ...high });
        cut.shot(cut.scene('hero', { scene: 'era-hero', era, seconds: cut.film(len), drift: 420 }), len, { in: 0.2, enter: entrance(5), cam: held(len) });
      } },
      { least: 6, grow: true, go: (len) => { cut.say(...line(way('proof')), { at: cut.at, len: 2, ...low }); looks(stories.slice(1), len, question); } },
      opening(stories[0], way('open', 3)),
      ending(cut.scene('wall', { scene: 'era-hero', era, seconds: cut.film(7, 1.1), drift: 160 }), way('era', 9)),
    ]);
  } else if (structure === 'versus') {
    const [a, b] = eras;
    const names = { era: lookOf(a).name, other: lookOf(b).name };
    const two = [world(a), world(b)];
    const strips = (len, scenes, options) => cut.shot([], len, { strips: scenes, speed: 0, reveal: 0.25, lead: 0.6, kick: 0.04, ...options });
    const face = (s) => cut.scene(`face-${s.eraId}`, { scene: 'drawn', kind: 'close', item: s.id, era: s.eraId, photo: s.photos[0].url, focus: looksAt[s.photos[0].url].focus, from: 1.5, to: 1.25, bg: look.bg, art: look.art, accent: look.accent });
    const [ofA, ofB] = [a, b].map((era) => stories.filter((s) => s.eraId === era));
    const [left, right] = ['left', 'right'].map((from) => ({ type: 'whip', len: 0.45, from }));
    const name = (era, len) => cut.say(...line('era-world', { era: lookOf(era).name }), { at: cut.at, len, most: 190, accent: lookOf(era).accent });
    /** Blow for blow: each era answers the other, from its own side. */
    const duel = { least: 12, grow: true, go: (len) => {
      const part = Math.floor(len / 6);
      const rest = len - part * 6;
      name(a, part); view(ofA[1], 'close', part, left, { from: 1.7, to: 1.15 });
      name(b, part); view(ofB[1], 'close', part, right, { from: 1.7, to: 1.15 });
      cardShot(ofA[1], part + (rest > 0), left);
      cardShot(ofB[1], part + (rest > 1), right);
      view(ofA[0], 'close', part + (rest > 2), left, { from: 1.05, to: 1.5 });
      view(ofB[0], 'close', part + (rest > 3) + Math.max(0, rest - 4), right, { from: 1.05, to: 1.5 });
    } };
    /** One whole case, then the other. */
    const side = (era, own, n) => ({ least: 6, grow: true, go: (len) => {
      name(era, 2);
      cut.shot(world(era), 2, { speed: 0, grade: 1.5, kick: 0.03, enter: entrance(n), cam: TILE(1.7, 2) });
      looks([own[1], own[0]], len - 2, n);
    } });
    fillCut(cut, [
      { least: 4, go: (len) => { cut.say(...line('or', names), { at: 0, len, hard: true, most: 180 }); strips(len, [face(ofA[0]), face(ofB[0])], { cam: [{ b: 0, zoom: 1.5, x: 0.25 }, { b: len, zoom: 1, x: 0.5, ease: 'out' }] }); } },
      ...(question % 2 ? [side(a, ofA, 0), side(b, ofB, 1)] : [duel]),
      { least: 5, go: (len) => {
        // The newest eras are at the top of the menu; for the others it scrolls first.
        const near = ERA_IDS.length - 1 - ERA_IDS.indexOf(b) < 4;
        const enter = Math.min(3, cut.after(near ? RUN_UP.enterNear : RUN_UP.enter));
        cut.say(...line('all-changes'), { at: cut.at + enter + 0.1, len: len - enter - 0.1, ...low });
        cut.shot(cut.scene('switch', { scene: 'era-switch', from: a, to: b, seconds: Math.max(1.6, cut.film(len - enter)) }), len, { sync: { mark: 'enter', beat: cut.at + enter }, enter: { type: 'whip', len: 0.5, from: 'right' }, cam: [{ b: 0, ...HELD }, { b: enter - 0.1, ...HELD }, { b: enter + 0.5, zoom: 1.06, y: 0.2, ease: 'out' }, { b: len, zoom: 1.12, y: 0.2 }] });
      } },
      { least: 5, go: (len) => {
        cut.say(...line('pick-side'), { at: cut.at, len: len - 2, zone: 'middle', most: 180 });
        cut.say(...line('site'), { at: cut.at + len - 2, len: 2, zone: 'middle', face: 'plain', most: 116, hard: true });
        strips(len, two, { crop: 'tile', grade: 1.5, dim: { from: 0, to: 0.45 }, enter: { type: 'punch', len: 0.5, amount: 0.5, flash: 0.5 }, cam: [{ b: 0, zoom: 1 }, { b: len, zoom: 1.12, ease: 'sine' }] });
      } },
    ]);
  } else if (structure === 'search') {
    fillCut(cut, [
      { least: 5, go: (len) => {
        // The answer comes when the last letter is typed; how many beats that takes hangs on the tempo.
        const typed = Math.max(2, Math.min(len - 2, cut.after(0.85 + query.length * 0.07)));
        cut.say(...line('look-up', { query }), { at: 0, len, ...high, hard: true });
        cut.shot(cut.scene('search', { scene: 'search', era: home, query, seconds: cut.film(len - typed + 0.5) }), len, { sync: { mark: 'results', beat: typed }, kick: 0.02, cam: held(len) });
      } },
      // What it found comes raining down, then a closer look.
      { least: 4, go: (len) => {
        cut.say(...line(way('proof')), { at: cut.at, len, face: 'plain', most: 160 });
        const shots = stories.map((s) => s.photos[0].url);
        cut.shot(cut.scene('found', { scene: 'drawn', kind: 'deal', photos: shots, focus: shots.map((url) => looksAt[url].focus), every: Number((cut.seconds(len) / (shots.length + 1)).toFixed(3)), bg: look.bg, art: look.art, accent: look.accent }), len, { kick: 0.03, enter: entrance(0) });
      } },
      { least: 6, grow: true, go: (len) => looks(stories.slice(1), len, question + 1) },
      opening(stories[0], way('open', 3)),
      ending(cut.scene('hero', { scene: 'era-hero', era: home, seconds: cut.film(7, 1.1), drift: 160 }), way('word', 9)),
    ]);
  } else if (structure === 'theme') {
    fillCut(cut, [
      railShot('rail', { lens: THEMES[theme] }, 'era-by-era'),
      { least: 12, grow: true, go: (len) => looks(stories.slice(0, 4), len, question) },
      ending(rail('back', { lens: THEMES[theme], from: 0.9, to: 0.1, seconds: 3.6 }), 'which-wins'),
    ]);
  } else {
    const tap = cut.after(RUN_UP.tap1);
    const decode = (clue, i, frame) => ({
      least: 5, grow: true,
      go(len) {
        const reveal = cut.after(RUN_UP.decode);
        cut.say(...line(frame), { at: cut.at, len, ...high, scrim: 'up' });
        cut.shot(cut.scene(`decode-${i}`, { scene: 'decode', era: clue.payoff.eraId, clue: clue.id, seconds: cut.film(len), scale: 3.5 }), len, { sync: { mark: 'reveal', beat: cut.at + reveal }, enter: entrance(i * 3), cam: [{ b: 0, zoom: 1.02, y: 0.4 }, { b: reveal, zoom: 1.03, y: 0.4 }, { b: reveal + 0.5, zoom: 1.08, y: 0.4, ease: 'out' }, { b: len, zoom: 1.12, y: 0.4 }] });
      },
    });
    fillCut(cut, [
      { least: 6, grow: true, go: (len) => {
        cut.say(...line('every-clue'), { at: 0, len: 3, ...high, scrim: 'up', hard: true });
        cut.say(...line('follow-line'), { at: 3, len: len - 3, ...high, scrim: 'up' });
        cut.shot(cut.scene('sky', { scene: 'constellation', taps: web.taps, gap: 0.6, seconds: cut.film(len) }), len, { sync: { mark: 'tap1', beat: tap }, kick: 0.02, cam: [{ b: 0, zoom: 2.4, x: 0.75, y: 0.4 }, { b: tap, zoom: 1.75, x: 0.68, y: 0.36, ease: 'out' }, { b: tap + 1.2, zoom: 1.07, x: 0.5, y: 0.6, ease: 'inOut' }, { b: len, zoom: 1.12, x: 0.5, y: 0.62 }] });
      } },
      decode(opened[0], 1, 'she-plants'),
      decode(opened[1], 2, 'you-decode'),
      ending(cut.scene('trail', { scene: 'trail', trail: web.trail, distance: 620, seconds: cut.film(6, 1.1) }), 'get-lost'),
    ]);
  }
  // Only what is really on screen counts as a source, and as used.
  const shown = new Set(Object.values(cut.reel.scenes).map(({ item }) => item));
  if (structure !== 'web') facts.stories = stories.filter(({ id }) => shown.has(id));
  return { ...cut.done({ beat: 1.6 }), facts };
}

const LEAST = { era: 25, versus: 26, search: 25, theme: 22, web: 22 };
export const beatsNeeded = ({ structures: [structure] }) => LEAST[structure];
