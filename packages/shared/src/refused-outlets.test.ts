import { describe, expect, it } from 'vitest';
import { creditsRefusedOutlet, isRefusedArticle, isRefusedOutletName, isRefusedSource, withoutRefusedFacts } from './refused-outlets';

const GOOGLE = 'https://news.google.com/rss/articles/x';

describe('refused outlets', () => {
  it.each(['Page Six', 'pagesix.com', 'PAGE SIX', 'TMZ', 'Daily Mail', 'The Daily Mail', 'Daily Mail Online', 'Us Weekly', 'UsWeekly', 'Us Magazine',
    'Radar Online', 'In Touch Weekly', 'OK! Magazine', 'Hollywood Life', 'www.usmagazine.com', 'Us Weekly on MSN', 'Page Six via Yahoo', 'Daily Mail UK'])('refuses %s by name', (name) => {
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
    ['https://pagesix.com./a', true], ['https://www-tmz-com.cdn.ampproject.org/c/s/www.tmz.com/a', true], ['https://www.google.com/amp/s/pagesix.com/a', true],
    ['https://www-people-com.cdn.ampproject.org/c/s/people.com/tmz.com', false], ['https://www.google.com/amp/s/people.com/a', false],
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

  it.each(['Page Six', 'Yahoo (Page Six)', 'Page Six via Yahoo', 'Page Six / New York Post', 'People, Page Six', 'People and Us Weekly', 'People (citing TMZ)', 'Us Weekly on MSN', 'TMZ report', 'according to Page Six'])('drops a fact credited to "%s"', (attribution) => {
    expect(withoutRefusedFacts([{ claim: 'Taylor wore a blue dress.', attribution }])).toEqual([]);
  });

  it.each(['Yahoo', 'People', 'Taylor Swift on Instagram', 'Good Morning America on ABC', 'Mail & Guardian', 'In Touch', 'official'])('keeps a fact credited to "%s"', (attribution) => {
    expect(withoutRefusedFacts([{ claim: 'Taylor wore a blue dress.', attribution }])).toHaveLength(1);
  });

  it.each([
    'A source told Page Six that Taylor wants a Tony.', 'Her stylist tells Us Weekly the dress was custom.', 'A friend told US Weekly it was a surprise.', 'A friend told People and Page Six about the party.', 'According to TMZ, the dinner ended at midnight.',
    'TMZ reports that Taylor left early.', 'The Daily Mail reported that Taylor left early.', 'Taylor discussed it in a Page Six interview.', 'Taylor said so in an interview with Hollywood Life.', 'A TMZ source said Taylor left early.', 'The party ran late, according to pagesix.com.',
  ])('reads a credit in: %s', (claim) => {
    expect(creditsRefusedOutlet(claim)).toBe(true);
  });

  it.each([
    'Taylor sues the Daily Mail', 'Taylor Swift wins her case against the Daily Mail over leaked photos.', "Taylor's lawyers told the Daily Mail to remove the photos.", 'Taylor sued over a Daily Mail report.', 'The Daily Mail removed the photos.',
    'What people said about Taylor', 'She told people reports of a split were false.', 'Taylor says she keeps in touch with Selena.', 'A source told In Touch that Taylor is happy.', 'She told US magazine Variety about the album.', 'Her Hollywood life says it all.',
  ])('reads no credit in: %s', (claim) => {
    expect(creditsRefusedOutlet(claim)).toBe(false);
  });

  it('drops only the facts a refused outlet is the authority for', () => {
    const facts = [{ id: 'f1', attribution: 'NBC News' }, { id: 'f2', attribution: 'Page Six' }, { id: 'f3' }];
    expect(withoutRefusedFacts(facts).map((fact) => fact.id)).toEqual(['f1', 'f3']);
  });
});
