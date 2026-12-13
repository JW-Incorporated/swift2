// A small archive, groups and pieces for the group-post tests. Never the live archive: a corrected
// story must not turn an unrelated pull request red. The groups are the invented ones of the
// example list, so the tests also prove that the example works.
import { readFileSync } from 'node:fs';

/** The code under test is plain JavaScript, so its tests hand it loose objects. */
export type Loose = ReturnType<typeof JSON.parse>;

export const DAY = '2026-12-16';
export const NOW = Date.parse('2026-12-16T17:00:00Z');

const story = (slug: string, date: object, title: string, body: string, extra: object = {}) => [
  slug,
  { slug, date, title, lead: '', body, hold: null, category: 'music', photo: { url: 'https://example.test/agency.jpg', credit: 'An Agency' }, photoCheck: { state: 'approved', why: 'Her, that night' }, ...extra },
] as const;

export const archive = () =>
  new Map<string, Loose>([
    story('red-hangout', { year: 2012, month: 8, day: 13 }, 'Red announced from her kitchen', 'Red announced from her living room, with more than 70,000 fans watching.'),
    story('midnights-vmas', { year: 2022, month: 8, day: 28 }, 'Midnights announced at the VMAs', 'Midnights came up in the middle of a speech.'),
    story('cruel-summer', { year: 2023, month: 10, day: 23 }, 'Cruel Summer hits No. 1', 'It took Cruel Summer four years to get to No. 1.'),
  ]);

export const exampleList = (): Loose => JSON.parse(readFileSync(new URL('./groups.example.json', import.meta.url), 'utf8'));
/** One group of the example list, by its id. */
export const example = (id: string, extra: object = {}): Loose => ({ ...exampleList().groups.find((one: Loose) => one.id === id), ...extra });
export const group = (extra: object = {}): Loose => example('open-porch', extra);

export const timeline = (extra: object = {}): Loose => ({
  id: 'announcements', type: 'timeline', dates: 'year', why: 'People remember it.',
  facts: [
    { story: 'red-hangout', quote: 'Red announced from her living room' },
    { story: 'midnights-vmas', quote: 'Midnights came up in the middle of a speech' },
  ],
  rows: [
    { story: 'red-hangout', say: 'Red, from her living room' },
    { story: 'midnights-vmas', say: 'Midnights, in the middle of a speech at the VMAs' },
  ],
  wordings: [
    { open: 'Some of the ways she has told everyone:', close: 'Which one was the best?' },
    { open: 'Album news through the years.', close: 'Where were you for your favorite?' },
  ],
  ...extra,
});

export const question = (extra: object = {}): Loose => ({
  id: 'cruel', type: 'question', why: 'No wrong answer.',
  facts: [{ story: 'cruel-summer', quote: 'It took Cruel Summer four years to get to No. 1' }],
  wordings: [
    { open: 'Cruel Summer needed four years to get to No. 1.\n\nWhich album track should be next?' },
    { open: 'Four years for Cruel Summer. There is hope for every deep cut.' },
  ],
  ...extra,
});

export const offered = (day: string, groupId: string, pieceId: string, extra: object = {}): Loose => ({
  event: 'offered', at: `${day}T17:00:00.000Z`, postId: `${day}-${groupId}-${pieceId}`, day, groupId, pieceId, wording: 0, prose: '', namesSite: false, ...extra,
});

export const answer = (event: string, of: Loose, extra: object = {}): Loose => ({ event, at: of.at, postId: of.postId, groupId: of.groupId, ...extra });
