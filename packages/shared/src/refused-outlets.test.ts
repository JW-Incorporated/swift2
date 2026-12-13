import { describe, expect, it } from 'vitest';
import { isRefusedArticle, isRefusedOutletName, isRefusedSource, withoutRefusedFacts } from './refused-outlets';

const GOOGLE = 'https://news.google.com/rss/articles/x';

describe('refused outlets', () => {
  it.each(['Page Six', 'pagesix.com', 'PAGE SIX', 'TMZ', 'Daily Mail', 'The Daily Mail', 'Daily Mail Online', 'Us Weekly', 'UsWeekly', 'Us Magazine',
    'Radar Online', 'In Touch Weekly', 'OK! Magazine', 'Hollywood Life', 'www.usmagazine.com'])('refuses %s by name', (name) => {
    expect(isRefusedSource({ name, url: GOOGLE })).toBe(true);
    expect(isRefusedSource({ outletName: name, url: GOOGLE })).toBe(true);
  });

  // Ordinary words, outlets that are only unverified, and longer names that contain a refused one.
  it.each(['People', 'In Touch', 'In Touch Ministries', 'OK!', 'OK', 'US', 'Us', 'Daily Mail and Guardian', 'Mail & Guardian', 'Yahoo', 'Yahoo Sports', 'AOL.com', 'E! News',
    'InStyle', 'Cosmopolitan', 'New York Post', 'The Mirror', 'Deuxmoi', 'Billboard', 'Elle', '', 'unknown'])('does not refuse "%s" by name', (name) => {
    expect(isRefusedOutletName(name)).toBe(false);
  });

  it.each([
    ['https://pagesix.com/a', true], ['https://www.tmz.com/a', true], ['https://amp.usmagazine.com/a', true], ['https://www.dailymail.co.uk/a', true],
    ['https://notpagesix.com/a', false], ['https://pagesix.com.example.org/a', false], ['https://www.yahoo.com/page-six-taylor', false], ['not a url', false],
  ])('reads the host of %s', (url, refused) => {
    expect(isRefusedSource({ name: '', url })).toBe(refused);
  });

  it('keeps a syndicated story with the outlet that carries it', () => {
    expect(isRefusedSource({ name: 'Yahoo', url: 'https://www.yahoo.com/entertainment/a' })).toBe(false);
  });

  it.each([
    ['Taylor wows at gala - Page Six', true], ['Taylor - and Travis - at dinner - TMZ', true], ['Taylor at dinner | Us Weekly', true],
    ['Taylor tells Page Six she is fine - Billboard', false], ['Page Six report disputed - The Guardian', false], ['What people said about Taylor', false], ['Staying in touch - People', false],
  ])('reads the publisher Google News puts at the end: %s', (title, refused) => {
    expect(isRefusedArticle({ title, url: GOOGLE })).toBe(refused);
  });

  it('drops only the facts a refused outlet is the authority for', () => {
    const facts = [{ id: 'f1', attribution: 'NBC News' }, { id: 'f2', attribution: 'Page Six' }, { id: 'f3' }];
    expect(withoutRefusedFacts(facts).map((fact) => fact.id)).toEqual(['f1', 'f3']);
  });
});
