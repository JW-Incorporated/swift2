import { describe, expect, it } from 'vitest';
// @ts-expect-error -- plain .mjs module, no type declarations
import { namedMoments } from './seed-moments.mjs';
// @ts-expect-error -- plain .mjs module, no type declarations
import { byEraThenStory, eraFileGrowth, eraOfFile, filesOfEra, isEraFile, storyFileErrors } from './story-files.mjs';

const ERA = 'the-life-of-a-showgirl';
const STORY = `${ERA}.2026-12-22-oscar-shortlist.mjs`;
const row = (title: string, extra: Record<string, unknown> = {}) => ({ title, year: 2026, month: 12, day: 22, ...extra });
const file = (name: string, items: unknown[], eraSlug = ERA) => ({ file: name, eraSlug, eraId: 'tloas', items });
const tree = (...files: ReturnType<typeof file>[]) => ({ files, moments: namedMoments(files) });

describe('file names', () => {
  it('reads the era from an era file and from a story file', () => {
    expect(eraOfFile(`${ERA}.mjs`)).toBe(ERA);
    expect(eraOfFile(`supabase/seed/content/${STORY}`)).toBe(ERA);
    expect(eraOfFile('_example.mjs')).toBeNull();
    expect(isEraFile(`${ERA}.mjs`)).toBe(true);
    expect(isEraFile(STORY)).toBe(false);
  });

  it('lists an era file before its story files, whatever order the folder gives', () => {
    const names = ['red.mjs', `${ERA}.2026-12-23-b.mjs`, STORY, `${ERA}.mjs`, '_example.mjs', 'red.2026-12-22-a.mjs'];
    expect(filesOfEra('x', ERA, () => names)).toEqual([`${ERA}.mjs`, STORY, `${ERA}.2026-12-23-b.mjs`]);
    expect([...names].filter((n) => !n.startsWith('_')).sort(byEraThenStory)).toEqual(['red.mjs', 'red.2026-12-22-a.mjs', `${ERA}.mjs`, STORY, `${ERA}.2026-12-23-b.mjs`]);
  });
});

describe('storyFileErrors', () => {
  it('accepts a story file beside its era file', () => {
    expect(storyFileErrors(tree(file(`${ERA}.mjs`, [row('An older story')]), file(STORY, [row('The Oscar shortlist')])))).toEqual([]);
  });

  it('refuses a name that does not follow the rule', () => {
    for (const bad of [`${ERA}.oscar.mjs`, `${ERA}.2026-12-22.mjs`, `${ERA}.2026-12-22-Oscar_Shortlist.mjs`]) {
      expect(storyFileErrors(tree(file(bad, [row('A story')])))[0].message).toMatch(/is named <era>\.<YYYY-MM-DD>-<name>\.mjs/);
    }
  });

  it('refuses a story file that says another era than its name', () => {
    const [error] = storyFileErrors(tree(file(STORY, [row('A story')], 'red')));
    expect(error.message).toContain(`the file name says era "${ERA}" but the file says eraSlug "red"`);
    expect(storyFileErrors(tree(file(STORY, [row('A story', { eraSlug: 'red' })])))[0].message).toMatch(/holds one era/);
  });

  it('refuses a story whose id another file of the era already has', () => {
    const [error] = storyFileErrors(tree(file(`${ERA}.mjs`, [row('The Oscar shortlist')]), file(STORY, [row('The Oscar shortlist')])));
    expect(error.at).toBe(`${STORY}[0]`);
    expect(error.message).toContain(`${ERA}.mjs[0] already has`);
  });

  it('leaves the same title in two eras alone, and a repeat inside one file to the older rules', () => {
    expect(storyFileErrors(tree(file('red.mjs', [row('Same title')], 'red'), file(STORY, [row('Same title')])))).toEqual([]);
    expect(storyFileErrors(tree(file(`${ERA}.mjs`, [row('Twice'), row('Twice')])))).toEqual([]);
  });
});

describe('eraFileGrowth', () => {
  const base = tree(file(`${ERA}.mjs`, [row('One'), row('Two')]));

  it('refuses a new row in an era file and says where it goes', () => {
    const [error] = eraFileGrowth(base, tree(file(`${ERA}.mjs`, [row('One'), row('Two'), row('Three')])));
    expect(error.message).toContain(`${ERA}.mjs has 1 more row(s) than the base`);
    expect(error.message).toContain(`supabase/seed/content/${ERA}.<YYYY-MM-DD>-<name>.mjs`);
  });

  it('allows the same story as a story file', () => {
    expect(eraFileGrowth(base, tree(file(`${ERA}.mjs`, [row('One'), row('Two')]), file(STORY, [row('Three')])))).toEqual([]);
  });

  it('allows changed and removed rows, a new era, and a story file that grows', () => {
    expect(eraFileGrowth(base, tree(file(`${ERA}.mjs`, [row('One, reworded')])))).toEqual([]);
    expect(eraFileGrowth(base, tree(file(`${ERA}.mjs`, [row('One'), row('Two')]), file('new-era.mjs', [row('First')], 'new-era')))).toEqual([]);
    const withStory = tree(file(`${ERA}.mjs`, [row('One'), row('Two')]), file(STORY, [row('Three')]));
    expect(eraFileGrowth(withStory, tree(file(`${ERA}.mjs`, [row('One'), row('Two')]), file(STORY, [row('Three'), row('Four')])))).toEqual([]);
  });
});
