// Sound daily stories of all three kinds, for the story test suites.
import { archive as base } from './carousel-test-item.ts';
import { buildStory } from '../story/build.mjs';

export const STILL = Buffer.from('the still');
/** vault-c happened on March 13, 2013. */
export const archive = base;
export const AT = '2027-03-13T17:00:00.000Z';
export const POST = 'launch-x-ig.json';
export const posted = (over: object = {}) => ({
  records: new Map<string, Record<string, unknown>>([
    [POST, { platform: 'instagram', mediaKind: 'photo', postedAt: '2027-03-12T20:00:00Z', body: 'my showgirl is on the list!! eight albums and she is one 🥹\n\nmore on longlivets.com', sources: ['vault-b'] }],
    ['older-ig.json', { platform: 'instagram', mediaKind: 'photo', postedAt: '2027-03-11T18:00:00Z', body: 'older', sources: [] }],
    ['x.json', { platform: 'x', mediaKind: 'photo', postedAt: '2027-03-13T01:00:00Z', body: 'on x' }],
  ]),
  handled: {} as Record<string, string>,
  ...over,
});
export const critique = { v: 1, scores: { onStrategy: 4, onVoice: 4, specific: 4, mediaEarnsItsPlace: 4, notEmbarrassed: 4 }, total: 20, rationale: 'one day, one still', rulesChecked: ['L001'], revision: 1 };
export const BRIEF = {
  day: { kind: 'day', scheduledAt: AT, story: 'vault-c', note: true, critique },
  nudge: { kind: 'nudge', scheduledAt: AT, title: 'my showgirl is on the list!!', critique },
  pick: { kind: 'pick', scheduledAt: AT, eras: ['folklore', 'evermore'], title: 'One has to win', critique },
};
export type Story = Record<string, unknown> & { pieceId: string; scheduledAt: string; targets: string[]; media: string[]; altText: string[]; body: string; sources: string[]; slides: Record<string, unknown>[] };
export const story = async (kind: keyof typeof BRIEF = 'day', over: object = {}, options: object = {}) =>
  (await buildStory({ ...BRIEF[kind], ...over }, { archive: archive(), posted: posted(), render: async () => [STILL], ...options } as never)).item as unknown as Story;
