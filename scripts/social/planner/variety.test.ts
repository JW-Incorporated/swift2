// What a follower of many weeks would notice: the same words, the same order, the same era, the wrong topic.
import { describe, expect, it } from 'vitest';
import { CAPTION_FRAMES, SAYS_FANS, SIGNS, aboutOf, asksFor, checkCaption, feelingsFor, signed, writeCaption } from './captions.mjs';
import { FORMATS, MOODS_FOR, composePiece } from './compose.mjs';
import { makeWorld, story } from './fixture';
import { chooseStories } from './formats/site-cut.mjs';
import { cardFault, fitCards, unfitTitles } from '../studio/standing.mjs';
import { LINES, wayOf } from './lines.mjs';
import { memory } from './memory.mjs';
import { makePlan } from './plan.mjs';
import { validateReelItem } from '../lib/reel-item.mjs';
import { queueItem } from './record.mjs';
import { offScreen, refused, refusedLive } from './topics.mjs';
import { newsOrNone } from './world.mjs';

type Loose = ReturnType<typeof JSON.parse>;
const DAY = '2026-12-14';
const VIDEO = { sha256: 'a'.repeat(64), bytes: 1, durationSec: 13, width: 1080, height: 1920 } as Loose;
const piecesOf = ({ slots }: Loose) => slots.flatMap((s: Loose) => s.piece ?? []);
const news = (day: string) => [0, 1, 2].map((n) => story(`vault-tloas-news-${n}`, ['Taylor opens the show with a surprise song', 'Taylor plays the piano at a small theater', 'Gracie Abrams opens her tour with a surprise song'][n], day));
function worldWithNews(day = '2026-12-18') {
  const world = makeWorld();
  for (const own of news(day)) {
    world.material.vault.push(own);
    world.archive.stories.set(own.id, { ...world.archive.stories.values().next().value!, id: own.id, eraId: 'tloas', title: own.title, body: own.title, date: day });
  }
  return world as Loose;
}

describe('every format', () => {
  const { material, archive } = worldWithNews('2026-12-13');
  const all = Object.entries(FORMATS).filter(([kind]) => kind !== 'on-this-day').map(([kind, format]: Loose) => ({ kind, candidates: format.candidates(material, DAY) as Loose[] }));

  it('can be told in three orders at least, and each of them is a sound film in any words', async () => {
    for (const { kind, candidates } of all) {
      const shapes = new Set<string>();
      for (const raw of candidates) {
        const c = kind === 'site-cut' ? { ...raw, stories: raw.structures[0] === 'web' ? raw.stories : chooseStories(raw, () => true) } : raw;
        if (kind === 'site-cut' && c.stories.length < c.needs) continue;
        const looksAt = Object.fromEntries(c.stories.flatMap((s: Loose) => s.photos.map(({ url }: Loose) => [url, { width: 1200, height: 900, ratio: 1.333, focus: [0.5, 0.3], close: true }])));
        for (const structure of c.structures) for (const order of c.orders ?? [undefined]) {
          const faults: string[] = [];
          // A pace can be too fast for a longer line; the plan then takes the next mood. One of them has to do.
          const works = await Promise.any(MOODS_FOR[kind as keyof typeof MOODS_FOR].map((mood: string, i: number) =>
            composePiece(c, { structure, order, mood, key: 0, loop: 0, seed: 5, question: candidates.indexOf(raw) * 7 + i, feeling: 0, ask: 0, sign: 0 }, { looksAt, archive }).catch((err: Error) => { faults.push(err.message); throw err; }))).catch(() => null);
          expect(works, `${c.key} ${structure} ${order}: ${faults.join(' / ')}`).not.toBeNull();
          shapes.add(`${structure} ${order}`);
        }
      }
      expect(shapes.size, kind).toBeGreaterThanOrEqual(3);
    }
    for (const { orders } of all.find(({ kind }) => kind === 'site-cut')!.candidates) expect(new Set(orders).size).toBeGreaterThanOrEqual(3);
  }, 60_000);

  it('has fifteen feelings and fifteen questions at least, each different', () => {
    for (const kind of Object.keys(FORMATS)) expect(new Set(feelingsFor(kind as Loose)).size, kind).toBeGreaterThanOrEqual(15);
    for (const of of [{ kind: 'week' }, { kind: 'clue' }, { kind: 'on-this-day' }, ...['era', 'versus', 'search', 'theme', 'web'].map((s) => ({ kind: 'site-cut', structures: [s] }))]) expect(new Set(asksFor(of as Loose)).size).toBeGreaterThanOrEqual(15);
  });

  it('never sets two eras against each other as a quarrel', () => {
    for (const frame of CAPTION_FRAMES) expect(frame).not.toMatch(/speaking to each other|fight|feud|enem/i);
  });

  it('never counts a number or names anybody in its fixed lines', () => {
    for (const [frame, words] of Object.entries(LINES)) if (!/^(?:years-ago|n-days-later|one-day-later|week-)/.test(frame)) expect(words).not.toMatch(/\b(?:one|first|last|\d+|day|days|week|hours?|minutes?|Taylor)\b/);
  });
});

describe('the plan over weeks', () => {
  it('says neighbouring site cuts in other words, and never films an era twice in nine days', async () => {
    const pieces = piecesOf(await makePlan({ from: DAY, today: DAY, days: 42, world: makeWorld() })).map((p: Loose) => p.entry);
    const cuts = pieces.filter((e: Loose) => e.kind === 'site-cut');
    expect(cuts.length).toBeGreaterThan(5);
    cuts.slice(1).forEach((e: Loose, i: number) => {
      expect(['enter', 'proof', 'open', 'word', 'side', 'change'].filter((pool) => wayOf(pool as Loose, e.question) === wayOf(pool as Loose, cuts[i].question)).length).toBeLessThanOrEqual(2);
      for (const other of cuts.slice(0, i + 1)) if (Math.abs(Date.parse(e.date) - Date.parse(other.date)) < 9 * 86_400_000) expect(e.eras.filter((era: string) => other.eras.includes(era))).toEqual([]);
    });
    for (const e of pieces.filter((p: Loose) => p.kind === 'clue')) for (const other of pieces) if (other !== e && other.kind === 'clue' && Math.abs(Date.parse(e.date) - Date.parse(other.date)) < 27 * 86_400_000) expect(other.stories.filter((id: string) => e.stories.includes(id))).toEqual([]);
  }, 30_000);

  it('never tells two neighbouring site cuts the same way, nor describes a search in the words of the last one', async () => {
    const cuts = piecesOf(await makePlan({ from: DAY, today: DAY, days: 56, world: makeWorld() })).map((p: Loose) => p.entry).filter((e: Loose) => e.kind === 'site-cut');
    const last = new Map<string, number>();
    cuts.forEach((e: Loose, i: number) => {
      if (i) expect(e.structure, e.id).not.toBe(cuts[i - 1].structure);
      const about = aboutOf(e.structure, e.question);
      expect(about, e.id).not.toBe(last.get(e.structure));
      last.set(e.structure, about);
    });
  }, 30_000);

  it('lets an era rest that a site cut was just about', () => {
    const past = memory([{ id: 'site-versus-tloas-1989-2026-12-10', date: '2026-12-10', kind: 'site-cut', eras: ['tloas', '1989'], stories: [] }], DAY);
    expect(past.erasRested(['1989', 'midnights'])).toBe(false);
    expect(past.erasRested(['red', 'midnights'])).toBe(true);
  });
});

describe('a round-up', () => {
  const SUNDAY = '2026-12-20';
  const weekOn = async (today: string, extra = {}) => (await makePlan({ from: today, today, days: 1, world: worldWithNews(), ...extra })).slots.find((s: Loose) => s.kind === 'week') as Loose;

  it('may still go out for four days, and no longer', async () => {
    const { piece } = await weekOn(SUNDAY);
    const item: Loose = queueItem(piece, VIDEO);
    // The judge refuses words it can read in the frames and not in this list.
    expect(item.onScreenText).toEqual(expect.arrayContaining(['Taylor plays the piano at a small theater', 'December 18', 'made by fans']));
    // "news" would end after 48 hours on the posting side, whatever the date says.
    expect(item).toMatchObject({ timing: 'dated', scheduledAt: '2026-12-20T17:00:00Z', expiresAt: '2026-12-24T04:00:00Z' });
  });

  it('tells the judge what the pictures print, a credit too, and the posting side takes it', async () => {
    const { piece } = await weekOn(SUNDAY);
    const scenes = { ...piece.reel.scenes, p: { scene: 'drawn', kind: 'print', credit: 'A Photographer (Getty)' }, c: { scene: 'drawn', kind: 'close' }, g: { scene: 'drawn', kind: 'gap', start: 'April 13', end: 'April 26' } };
    const shots = [...piece.reel.shots, ...['p', 'c', 'g'].map((scene, i) => ({ scene, at: 90 + i, len: 1 }))];
    const item: Loose = queueItem({ ...piece, reel: { ...piece.reel, scenes, shots } }, VIDEO);
    expect(item.onScreenText.slice(-3)).toEqual(['A Photographer (Getty)', 'April 13', 'April 26']);
    expect(validateReelItem(item, { file: `${item.reelId}.json` })).toEqual([]);
  });

  it('comes on Monday when Sunday brought none, once, and not on Tuesday', async () => {
    expect((await weekOn('2026-12-21')).piece.reel.id).toBe('week-2026-12-21');
    const sunday = (await weekOn(SUNDAY)).piece.entry;
    expect(await weekOn('2026-12-21', { earlier: [sunday] })).toBeUndefined();
    expect(await weekOn('2026-12-22')).toBeUndefined();
  });

  it('is all that a dead feed costs', async () => {
    const said: string[] = [];
    expect(await newsOrNone(async () => { throw new Error('the live feed answered 503'); }, (line: string) => said.push(line))).toEqual({ live: null });
    expect(said.join()).toMatch(/503/);
    const world = { ...worldWithNews(), news: false };
    const { slots } = await makePlan({ from: SUNDAY, today: SUNDAY, days: 7, world });
    expect(slots.find((s: Loose) => s.kind === 'week')).toMatchObject({ date: SUNDAY, waiting: true });
    expect(piecesOf({ slots }).length).toBeGreaterThan(1);
  });
});

describe('who made it', () => {
  it('stands in every caption, in five words at most and in several ways', async () => {
    const script = { told: 'she wrote it for a school show, and it was a hit.' };
    const facts = { stories: [story('vault-debut-x', 'Our Song', '2007-12-22')], date: { year: 2026, month: 12, day: 22 }, script, eras: ['Debut'] } as Loose;
    const labels = new Set<string>();
    for (let sign = 0; sign < SIGNS; sign++) {
      const { label } = signed(sign);
      labels.add(label);
      expect(label).toMatch(SAYS_FANS);
      const count = label.replace(/[^\p{L}\s-]/gu, '').trim().split(/\s+/).length;
      expect(count >= 2 && count <= 5, label).toBe(true);
      expect(writeCaption({ candidate: { kind: 'on-this-day', structures: ['script'] }, feeling: 0, ask: 0, sign, facts } as Loose).body).toContain(label);
    }
    expect(labels.size).toBeGreaterThanOrEqual(6);
    const caption = writeCaption({ candidate: { kind: 'on-this-day', structures: ['script'] }, feeling: 0, ask: 0, sign: 1, facts } as Loose);
    const parts = caption.parts.filter(({ text }: { text: string }) => !SAYS_FANS.test(text));
    expect((await checkCaption({ parts, body: parts.map(({ text }: { text: string }) => text).join('\n\n') }, facts)).join()).toMatch(/does not say that fans made this/);
  });

  it('stands next to the address at the end of every film', async () => {
    const pieces = piecesOf(await makePlan({ from: DAY, today: DAY, days: 14, world: makeWorld() }));
    expect(pieces.length).toBeGreaterThan(4);
    for (const { reel } of pieces) {
      const site = reel.text.find((t: Loose) => t.lines.join(' ').replaceAll('*', '') === 'longlivets.com');
      const fans = reel.text.find((t: Loose) => t.lines.join(' ').replaceAll('*', '') === 'made by fans');
      expect(fans).toMatchObject({ at: site.at, len: site.len });
      expect(fans.y).toBeGreaterThanOrEqual(site.y + site.size);
      expect(fans.y).toBeLessThan(site.y + 200);
    }
  });
});

describe('what a reel leaves alone', () => {
  const sources = [{ name: 'Billboard', url: 'https://www.billboard.com/x' }];
  const asVault = (title: string, summary = '') => refused({ id: 'x', title, summary, body: '', confidence: 'official', sources });
  const asLive = (title: string, lead = '') => refusedLive({ title, lead, body: '' }, sources);
  const no: [string, string?][] = [
    ['no body, no crime, a murder ballad with HAIM'], ['Taylor visits a hospital in Kansas City'], ['marjorie, sung back by her grandmother’s own voice'], ['A song for her late grandfather'], ['"Mean" answers a critic'],
    ['Red: heartbreak in every genre'], ['Taylor ends silence on private jet emissions'], ['Grammys night: six nominations, zero wins'], ['Showgirl comes in second to Olivia Rodrigo'], ['A verse cut from the album'], ['Ticket prices spark anger among fans'], ['A feud ends in a duet'], ['A new song', 'It followed the lawsuit with her old label.'],
  ];
  it.each(no)('%s %s', (title, lead) => {
    expect(asVault(title, lead)).toBeTruthy();
    expect(asLive(title, lead)).toBeTruthy();
  });
  it.each(['Taylor goes 0-for-6 at the Grammys', 'Six nominations, zero wins', 'A snub for Showgirl', 'Taylor loses Album of the Year', 'Taylor shut out at the VMAs'])('%s', (title) => {
    expect(asVault(title)).toBeTruthy();
    expect(asLive(title)).toBeTruthy();
  });
  it.each(['Taylor shares a health update', 'A hospital visit in Kansas City', 'Taylor honors the late Liam Payne', 'A song for her late friend', 'Taylor pays tribute to a fan', 'A memorial in London', 'Taylor and Karlie Kloss reunite', 'Taylor reunites with an ex', 'Taylor cuts ties with her label', 'illicit affairs, and the bridge that ate the song'])('%s', (title) => {
    expect(asVault(title)).toBeTruthy();
    expect(asLive(title)).toBeTruthy();
    expect(offScreen({ title, summary: '' } as Loose)).toBeTruthy();
  });
  it.each([['Taylor visits The Late Show'], ['The latest late-night cameo'], ['By late October, folklore had sold a million'], ['A blue floral gown, and a surprise Beyoncé reunion'], ['Miss Americana & the Heartbreak Prince opens the show'], ['Christmas Tree Farm, with a video cut from real home movies'], ['The Eras Tour opens in Glendale']])('and what it does not: %s', (title) => {
    expect(asVault(title)).toBeNull();
    expect(asLive(title)).toBeNull();
  });
  it('takes such a story off the page too, from a search list and from an era', () => {
    const record = (id: string, title: string) => [id, { id, title, summary: '', body: '', confidence: 'official', sources }] as const;
    const archive: Loose = { stories: new Map([record('vault-a', 'no body, no crime, a murder ballad with HAIM'), record('vault-b', 'The Eras Tour opens in Glendale')]), looks: new Map(), dots: new Map(), theories: [] };
    expect(fitCards(archive)).toEqual(['vault-a', 'vault-b']);
    const ours = { ...archive, closed: offScreen };
    expect(fitCards(ours)).toEqual(['vault-b']);
    expect([...unfitTitles(ours).keys()]).toEqual(['no body, no crime, a murder ballad with HAIM']);
    expect(cardFault('vault-a', ours)).toMatch(/murder/);
  });
  it('holds a live item to it before any piece is made of it', () => {
    expect(asLive('A quiet week', 'Kanye West was asked about it.')).toMatch(/old quarrel/);
    expect(refusedLive({ title: 'A quiet week', lead: '', body: '' }, [{ name: 'CNN', url: 'https://www.cnn.com/politics/x' }])).toMatch(/politics/);
  });
});

it('keeps every caption line free of a frame nobody checks', () => expect(new Set(CAPTION_FRAMES).size).toBe(CAPTION_FRAMES.length));
