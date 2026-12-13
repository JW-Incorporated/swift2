import { describe, expect, it } from 'vitest';
import { coveredByErrors, coveredByOf } from './covered-by.mjs';

const moment = (slug: string, coveredBy?: unknown, index = 0) => ({
  file: 'red.mjs',
  index,
  slug,
  item: coveredBy === undefined ? { title: slug } : { title: slug, coveredBy },
});

describe('coveredBy', () => {
  it('accepts a row covered by a live story that has its own page', () => {
    expect(
      coveredByErrors([moment('the-story'), moment('another-write-up', 'the-story', 1)]),
    ).toEqual([]);
    expect(coveredByOf({ coveredBy: 'the-story' })).toBe('the-story');
    expect(coveredByOf({})).toBeNull();
  });

  it('refuses a slug no story has, so a renamed cover cannot leave a row pointing nowhere', () => {
    const [error] = coveredByErrors([moment('the-story'), moment('another', 'the-old-name', 1)]);
    expect(error).toMatchObject({ at: 'red.mjs[1]' });
    expect(error.message).toMatch(/not the slug of a live story/);
  });

  it('refuses a row that names itself', () => {
    expect(coveredByErrors([moment('the-story', 'the-story')])[0].message).toMatch(/itself/);
  });

  it('refuses a chain: the cover must be the story that has the page', () => {
    const errors = coveredByErrors([moment('a'), moment('b', 'a', 1), moment('c', 'b', 2)]);
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ at: 'red.mjs[2]' });
    expect(errors[0].message).toMatch(/itself covered by "a"/);
  });

  it.each([[''], [42], [null], [['a']]])('refuses a value that is not a slug: %j', (value) => {
    const errors = coveredByErrors([moment('a'), moment('b', value, 1)]);
    expect(errors).toHaveLength(1);
    expect(coveredByOf({ coveredBy: value })).toBeNull();
  });
});
