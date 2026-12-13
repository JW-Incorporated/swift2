import { describe, expect, it } from 'vitest';
import { sameRowsExcept, writeLedgerAliases, writeRowFields } from './seed-row-writer.mjs';

describe('the row writer', () => {
  const source = [
    '// header comment, kept',
    'export default {',
    "  eraSlug: 'red',",
    '  items: [',
    '    {',
    '      year: 2012, // a note { with braces }',
    "      title: 'Red arrives',",
    "      video: { title: 'nested title, left alone' },",
    '    },',
    '    {',
    "      slug: 'old',",
    '      title: "It\'s here",',
    '    },',
    '  ],',
    '};',
    '',
  ].join('\n');

  it("adds a field above the row's own title and replaces one in place, touching nothing else", () => {
    const next = writeRowFields(source, [
      { index: 0, fields: { slug: 'red-arrives' } },
      { index: 1, fields: { slug: "it's-new" } },
    ]);
    expect(next).toBe(
      source
        .replace(
          "      title: 'Red arrives',",
          "      slug: 'red-arrives',\n      title: 'Red arrives',",
        )
        .replace("      slug: 'old',", "      slug: 'it\\'s-new',"),
    );
  });

  it('writes two fields into one row in a single edit', () => {
    const out = writeRowFields(source, [
      { index: 0, fields: { slug: 'x', publishedOn: '2026-12-20' } },
    ]);
    expect(out).toBe(
      source.replace(
        "      title: 'Red arrives',",
        "      slug: 'x',\n      publishedOn: '2026-12-20',\n      title: 'Red arrives',",
      ),
    );
  });

  it('refuses a row it cannot find', () => {
    expect(() => writeRowFields(source, [{ index: 5, fields: { slug: 'x' } }])).toThrow(
      /row 5 not found/,
    );
  });

  it('sameRowsExcept sees any other change', () => {
    const before = [{ title: 'a', year: 1 }];
    expect(sameRowsExcept(before, [{ title: 'a', year: 1, slug: 's' }], ['slug'])).toBe(true);
    expect(sameRowsExcept(before, [{ title: 'a', year: 2, slug: 's' }], ['slug'])).toBe(false);
    expect(sameRowsExcept(before, [], ['slug'])).toBe(false);
  });

  it('adds ledger aliases after the ones already there', () => {
    const ledger = "export default {\n  aliases: {\n    'a': 'one',\n  },\n  gone: {},\n};\n";
    expect(writeLedgerAliases(ledger, [{ name: 'b', slug: 'two' }])).toBe(
      "export default {\n  aliases: {\n    'a': 'one',\n    'b': 'two',\n  },\n  gone: {},\n};\n",
    );
    expect(
      writeLedgerAliases(ledger, [
        { name: 'a', slug: 'renamed' },
        { name: 'b', slug: 'two' },
      ]),
    ).toBe(
      "export default {\n  aliases: {\n    'a': 'renamed',\n    'b': 'two',\n  },\n  gone: {},\n};\n",
    );
    expect(() => writeLedgerAliases('export default {};', [])).toThrow(/story ledger/);
  });
});
