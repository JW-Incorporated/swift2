// The proofs the planner added to the studio's claims (studio/claims.mjs): an anniversary, a week, and what a clue says.
import { describe, expect, it } from 'vitest';
import { claimFindings } from '../studio/claims.mjs';
import { claimsFor } from './claims.mjs';
import { refused } from './world.mjs';

const sources = [{ name: 'Billboard', url: 'https://www.billboard.com/x' }];
const story = (id: string, date: string) => [id, { id, eraId: 'debut', title: 'Our Song becomes her first No. 1', summary: '', body: '', date, confidence: 'official', sources }] as const;
const clue = { id: 'clue-x', title: 'Eighteen', confirmed: true, plant: { what: 'an elevator button marked 18', date: '2014-08-04' }, payoff: { what: 'she announced it', date: '2014-08-18' } };
const archive = { stories: new Map([story('vault-debut-a', '2007-12-22'), story('vault-debut-b', '2026-12-18'), story('vault-debut-c', '2026-11-01')]), clues: new Map([['clue-x', clue]]) };
const find = (line: string, claims: unknown[], items: string[] = []) =>
  claimFindings({ scenes: Object.fromEntries(items.map((item) => [item, { item }])), text: [{ lines: [line], claims }] }, archive);

describe('what stands behind a date or number in our own lines', () => {
  it('an anniversary holds on its day and year only', () => {
    const says = '19 years ago today';
    const on = (day: string, text = says) => find(text, [{ says: text, story: 'vault-debut-a', on: day }]);
    expect(on('2026-12-22')).toEqual([]);
    expect(on('2026-12-23').join()).toMatch(/is dated 2007-12-22/);
    expect(on('2025-12-22').join()).toMatch(/is 18 years before/);
    expect(on('2026-12-22', '18 years ago today').join()).toMatch(/is 19 years before/);
  });

  it('"this week" needs every story shown to be from those seven days', () => {
    const says = [{ says: 'week', weekTo: '2026-12-20' }];
    expect(find('this week in Taylor', says, ['vault-debut-b'])).toEqual([]);
    expect(find('this week in Taylor', says, ['vault-debut-b', 'vault-debut-c']).join()).toMatch(/vault-debut-c is not from that week/);
    expect(find('this week in Taylor', says).join()).toMatch(/shows no story/);
    const until = (day: string) => find(`the week to ${day}`, [{ says: `week to ${day}`, weekTo: '2026-12-20' }], ['vault-debut-b']);
    expect(until('December 20')).toEqual([]);
    expect(until('December 19').join()).toMatch(/does not say week, or the week to 2026-12-20/);
  });

  it('the days between a clue and its payoff are counted, and its figures are its own', () => {
    expect(find('14 days later', [{ says: '14 days', clue: 'clue-x', at: 'gap' }])).toEqual([]);
    expect(find('13 days later', [{ says: '13 days', clue: 'clue-x', at: 'gap' }]).join()).toMatch(/ran 14 days/);
    expect(find('a button marked 18', [{ says: '18', clue: 'clue-x', at: 'words' }])).toEqual([]);
    expect(find('a button marked 19', [{ says: '19', clue: 'clue-x', at: 'words' }]).join()).toMatch(/does not say that/);
  });

  it('every figure of a headline is bound to that story', () => {
    const claims = claimsFor('her first No. 1', { story: 'vault-debut-a', field: 'title' }, { stories: [] });
    expect(claims.length).toBeGreaterThan(0);
    expect(find('her first No. 1', claims)).toEqual([]);
    expect(find('her first No. 1', [])).not.toEqual([]);
  });
});

describe('stories the studio would refuse', () => {
  const record = (extra = {}) => ({ title: 'A lace gown blooms', summary: '', body: '', confidence: 'official', sources, ...extra });

  it('are held back before a plan can build on them', () => {
    expect(refused(record())).toBeNull();
    expect(refused(record({ title: 'A rumored lace gown' }))).toMatch(/rumored/);
    expect(refused(record({ body: 'She wore it to the Chiefs game.' }))).toMatch(/touches/);
    expect(refused(record({ title: 'A feud ends in a duet' }))).toMatch(/old quarrel/);
    expect(refused(record({ body: 'Kanye West took the microphone.' }))).toMatch(/old quarrel/);
    expect(refused(undefined)).toBeTruthy();
  });

  it('a page that may not be filmed still leaves the story fit to be named', () => {
    const inside = record({ body: 'It was reportedly sewn overnight.' });
    expect(refused(inside)).toBeNull();
    expect(refused(inside, { page: true })).toMatch(/reportedly/);
  });
});
