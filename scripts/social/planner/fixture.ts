// A small archive to plan from: no network, no content bundle.
import { CLUE_PAIRS } from '../../../supabase/seed/lenses/clue-pairs.mjs';
import { CLUE_PROPS } from './clue-props.mjs';
import { ERA_IDS, piecesOf } from './material.mjs';

const pad = (n: number) => String(n).padStart(2, '0');

export function story(id: string, title: string, date: string, extra: Record<string, unknown> = {}) {
  const [year, month, day] = date.split('-').map(Number);
  const eraId = ERA_IDS.find((era: string) => id.startsWith(`vault-${era}-`)) ?? 'tloas';
  return {
    kind: 'vault', id, slug: id.replace('vault-', ''), eraId, title, lead: '', body: title, category: 'music', date: { year, month, day },
    outlet: null, hold: null, photos: [{ url: `https://example.org/${id}.jpg`, credit: 'A Photographer' }], pieces: piecesOf(title), leadPieces: null, interest: 40, songEras: [], ...extra,
  };
}

export function makeWorld({ live = [] as unknown[] } = {}) {
  const WORDS = ['Alpha', 'Bravo', 'Carol', 'Delta', 'Echo', 'Fable', 'Grove', 'Harbor'];
  const vault = ERA_IDS.flatMap((era: string, e: number) =>
    WORDS.map((word, i) => story(`vault-${era}-${word.toLowerCase()}`, `${word} opens a stadium night with piano`, `${2008 + e}-${pad(1 + ((e * 5 + i) % 12))}-${pad(3 + i * 3)}`)));
  for (const { story: slug } of Object.values(CLUE_PROPS) as { story: string }[])
    if (!vault.some((s) => s.slug === slug)) vault.push(story(`vault-lover-${slug}`, 'Payoff night at last', '2019-04-26', { slug }));
  const clues = CLUE_PAIRS.map((clue: { id: string; confirmed?: boolean }) => ({ ...clue, prop: (CLUE_PROPS as Record<string, unknown>)[clue.id] ?? null, hold: clue.confirmed && (CLUE_PROPS as Record<string, unknown>)[clue.id] ? null : 'a theory' }));
  const sources = [{ name: 'Billboard', url: 'https://www.billboard.com/x' }];
  const iso = ({ year, month, day }: { year: number; month: number; day: number }) => `${year}-${pad(month)}-${pad(day)}`;
  const archive = {
    stories: new Map([...vault, story('vault-1989-1989-wins-album-of-the-year-making-her-the-first-woman-to-wi', '1989 wins Album of the Year', '2016-02-15')].map((s) => [s.id, { id: s.id, eraId: s.eraId, title: s.title, summary: s.lead, body: s.body, date: iso(s.date), confidence: 'official', sources }])),
    clues: new Map(clues.map((clue: { id: string }) => [clue.id, clue])),
    trails: new Map(), dots: new Map(),
  };
  return { material: { vault, live, clues, songs: new Set() }, archive, posts: [], lookFor: async () => ({ width: 1200, height: 900, ratio: 1.333, focus: [0.5, 0.3], close: true }) };
}
