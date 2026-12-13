// A small archive to plan from: no network, no content bundle.
import { CLUE_PAIRS } from '../../../supabase/seed/lenses/clue-pairs.mjs';
import { ERA_IDS, piecesOf } from './material.mjs';
import { CLUE_SCRIPTS } from './written/clues.mjs';

const pad = (n: number) => String(n).padStart(2, '0');

export function story(id: string, title: string, date: string, extra: Record<string, unknown> = {}) {
  const [year, month, day] = date.split('-').map(Number);
  const eraId = ERA_IDS.find((era: string) => id.startsWith(`vault-${era}-`)) ?? 'tloas';
  return {
    kind: 'vault', id, slug: id.replace('vault-', ''), eraId, title, lead: '', body: title, category: 'music', date: { year, month, day },
    outlet: null, hold: null, photos: [{ url: `https://example.org/${id}.jpg`, credit: 'A Photographer' }], pieces: piecesOf(title), leadPieces: null, interest: 40, songEras: [], ...extra,
  };
}

const WEB_DOTS = ['The Lover house', 'The folklore cabin', 'Cryptic snake videos', 'Lucky number 13', 'Last Kiss 1:58 timestamp'];

export function makeWorld({ live = [] as unknown[] } = {}) {
  const WORDS = ['Alpha', 'Bravo', 'Carol', 'Delta', 'Echo', 'Fable', 'Grove', 'Harbor'];
  const vault = ERA_IDS.flatMap((era: string, e: number) =>
    WORDS.map((word, i) => story(`vault-${era}-${word.toLowerCase()}`, `${word} opens a stadium night with piano`, `${2008 + e}-${pad(1 + ((e * 5 + i) % 12))}-${pad(3 + i * 3)}`)));
  for (const id of new Set(Object.values(CLUE_SCRIPTS).flatMap(({ stories }) => stories as string[])))
    vault.push(story(id, 'Payoff night at last', '2019-04-26', { photos: [1, 2, 3].map((n) => ({ url: `https://example.org/${id}-${n}.jpg`, credit: 'A Photographer' })) }));
  const clues = CLUE_PAIRS.map((clue: { id: string; confirmed?: boolean }) => ({ ...clue, hold: clue.confirmed ? null : 'a theory' }));
  const sources = [{ name: 'Billboard', url: 'https://www.billboard.com/x' }];
  const iso = ({ year, month, day }: { year: number; month: number; day: number }) => `${year}-${pad(month)}-${pad(day)}`;
  const archive = {
    stories: new Map([...vault, story('vault-1989-1989-wins-album-of-the-year-making-her-the-first-woman-to-wi', '1989 wins Album of the Year', '2016-02-15')].map((s) => [s.id, { id: s.id, eraId: s.eraId, title: s.title, summary: s.lead, body: s.body, date: iso(s.date), confidence: 'official', sources }])),
    clues: new Map(clues.map((clue: { id: string }) => [clue.id, clue])),
    dots: new Map(WEB_DOTS.map((label) => [label, { id: label, label, detail: '', confirmed: true, sources }])),
    trails: new Map(['The Snake', 'The Number 13'].map((trail) => [trail, []])),
  };
  return { material: { vault, live, clues, songs: new Set() }, archive, posts: [], lookFor: async () => ({ width: 1200, height: 900, ratio: 1.333, focus: [0.5, 0.3], close: true }) };
}
