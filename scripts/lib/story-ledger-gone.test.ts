// Two ways the ledger could hurt a live story with every other rule satisfied:
// `gone` used to drop one of its names (the link would die), and an alias used
// to fold a story with stored keys into another (the keys would change hands).
import { describe, expect, it } from 'vitest';
import { namedMoments } from './seed-moments.mjs';
import { storyHistoryErrors, storyNameErrors } from './story-ledger-rules.mjs';

type Row = { title: string; slug?: string };
type Gone = Record<string, { on: string; reason: string; era?: string }>;

function tree(rows: Row[], aliases: Record<string, string> = {}, gone: Gone = {}) {
  const files = [{ file: 'red.mjs', eraSlug: 'red', eraId: 'red', items: rows }];
  const reserved = [...Object.keys(aliases), ...Object.keys(gone)];
  return {
    files,
    ledger: { aliases, gone },
    videoSlugs: [],
    hasLedger: true,
    moments: namedMoments(files, reserved),
  };
}
const on = { on: '2026-12-13', reason: 'tidying' };
const BASE = [
  { slug: 'red-arrives', title: 'Red arrives' },
  { slug: 'the-scarf', title: 'The scarf' },
];
const messages = (errors: { name: string; message: string }[]) =>
  errors.map((e) => `${e.name}: ${e.message}`).join('\n');

describe('a `gone` entry', () => {
  it('may name the era its 410 page links back to, and only a real one', () => {
    const gone = (era: string) => tree([BASE[0]], {}, { 'the-scarf': { ...on, era } });
    expect(storyNameErrors(gone('red'))).toEqual([]);
    expect(storyNameErrors(tree([BASE[0]], {}, { 'the-scarf': on }))).toEqual([]);
    expect(storyNameErrors(gone('crimson')).map((e) => e.message)).toEqual([
      'era "crimson" is not an era id',
    ]);
  });

  it('cannot drop the old id of a story whose slug still opens it', () => {
    const head = tree(
      [BASE[0], { slug: 'the-scarf', title: 'The scarf, retold' }],
      {},
      {
        'vault-red-the-scarf': on,
      },
    );
    expect(storyNameErrors(head)).toEqual([]);
    const errors = storyHistoryErrors(tree(BASE), head);
    expect(errors.map((e) => e.name)).toEqual(['vault-red-the-scarf']);
    expect(messages(errors)).toContain('its story is still live ("the-scarf" opens "the-scarf")');
    // The repair the message names passes.
    const fixed = tree(head.files[0].items, { 'vault-red-the-scarf': 'the-scarf' });
    expect(storyHistoryErrors(tree(BASE), fixed)).toEqual([]);
  });

  it('cannot drop the old slug of a story whose id still opens it', () => {
    const head = tree(
      [BASE[0], { slug: 'the-red-scarf', title: 'The scarf' }],
      {},
      {
        'the-scarf': on,
      },
    );
    expect(storyNameErrors(head)).toEqual([]);
    const errors = storyHistoryErrors(tree(BASE), head);
    expect(errors.map((e) => e.name)).toEqual(['the-scarf']);
    expect(messages(errors)).toContain('"vault-red-the-scarf" opens "the-red-scarf"');
  });

  it('cannot drop an older alias of a live story, or one name of a story folded into another', () => {
    const base = tree(BASE, { 'the-old-scarf': 'the-scarf' });
    const dropped = tree(BASE, {}, { 'the-old-scarf': on });
    expect(storyHistoryErrors(base, dropped).map((e) => e.name)).toEqual(['the-old-scarf']);

    const half = tree([BASE[0]], { 'the-scarf': 'red-arrives' }, { 'vault-red-the-scarf': on });
    expect(storyHistoryErrors(tree(BASE), half).map((e) => e.name)).toEqual([
      'vault-red-the-scarf',
    ]);
  });

  it('still withdraws a story when every one of its names goes', () => {
    const base = tree(BASE, { 'the-old-scarf': 'the-scarf' });
    const head = tree(
      [BASE[0]],
      {},
      {
        'the-scarf': on,
        'vault-red-the-scarf': on,
        'the-old-scarf': on,
      },
    );
    expect(storyHistoryErrors(base, head)).toEqual([]);
    // And the change after that one is not held to it again.
    expect(storyHistoryErrors(head, head)).toEqual([]);
  });
});

describe('a `gone` entry for an id the ledger already holds as an alias', () => {
  it('is reported once', () => {
    const base = tree(BASE, { 'vault-red-the-scarf': 'the-scarf' });
    const head = tree(
      [BASE[0], { slug: 'the-scarf', title: 'The scarf, retold' }],
      {},
      {
        'vault-red-the-scarf': on,
      },
    );
    expect(storyHistoryErrors(base, head).map((e) => e.name)).toEqual(['vault-red-the-scarf']);
  });
});

describe('folding a story whose keys other systems hold into another', () => {
  const storedKeys = (slug: string, aliases: Record<string, string>) =>
    slug === 'the-scarf' || aliases['the-scarf'] === slug ? ['frozen'] : undefined;
  const folded = tree([BASE[0]], {
    'the-scarf': 'red-arrives',
    'vault-red-the-scarf': 'red-arrives',
  });

  it('is refused: the surviving story would be read as the other one', () => {
    const errors = storyHistoryErrors(tree(BASE), folded, { storedKeys });
    expect(errors.map((e) => e.name)).toEqual(['the-scarf']);
    expect(messages(errors)).toContain('a story that already existed');
  });

  it('is refused for a story that was renamed first, too', () => {
    const base = tree([BASE[0], { slug: 'the-red-scarf', title: 'The scarf' }], {
      'the-scarf': 'the-red-scarf',
    });
    const head = tree([BASE[0]], {
      'the-scarf': 'red-arrives',
      'the-red-scarf': 'red-arrives',
      'vault-red-the-scarf': 'red-arrives',
    });
    expect(storyHistoryErrors(base, head, { storedKeys }).map((e) => e.name)).toEqual([
      'the-red-scarf',
    ]);
  });

  it('is not what a rename is: the new slug did not exist before', () => {
    const renamed = tree([BASE[0], { slug: 'the-red-scarf', title: 'The scarf' }], {
      'the-scarf': 'the-red-scarf',
    });
    expect(storyHistoryErrors(tree(BASE), renamed, { storedKeys })).toEqual([]);
  });

  it('is allowed for a story nobody holds keys for', () => {
    expect(storyHistoryErrors(tree(BASE), folded, { storedKeys: () => undefined })).toEqual([]);
  });
});
