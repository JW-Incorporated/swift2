import { describe, expect, it } from 'vitest';
import {
  computeVerificationStatus,
  ESTABLISHED_DOMAINS,
  ESTABLISHED_SOURCE_NAMES,
  isEstablishedDomain,
  isEstablishedName,
  isOfficialDomain,
  lookupOutletTier,
  lookupOutletUrl,
  OFFICIAL_DOMAINS,
  OUTLET_TIER_MAP,
  RUMOR_SOURCE_TIERS,
  VAULT_SOURCE_TIER_BY_TYPE,
} from './source-tiers';

describe('computeVerificationStatus', () => {
  it('is single_source for a brand-new story with no corroboration yet', () => {
    expect(computeVerificationStatus([])).toBe('single_source');
  });

  it('is official when any corroborating source is official-tier', () => {
    expect(computeVerificationStatus([{ tier: 'official' }])).toBe('official');
    expect(computeVerificationStatus([{ tier: 'fan' }, { tier: 'official' }])).toBe('official');
  });

  it('is corroborated at 2+ sources regardless of tier (once official is ruled out)', () => {
    expect(computeVerificationStatus([{ tier: 'established' }, { tier: 'fan' }])).toBe(
      'corroborated',
    );
    expect(computeVerificationStatus([{ tier: 'unverified' }, { tier: 'unverified' }])).toBe(
      'corroborated',
    );
  });

  it('single-established-outlet is single_source, not rumor', () => {
    expect(computeVerificationStatus([{ tier: 'established' }])).toBe('single_source');
  });

  it('single fan/unverified outlet is rumor', () => {
    expect(computeVerificationStatus([{ tier: 'fan' }])).toBe('rumor');
    expect(computeVerificationStatus([{ tier: 'unverified' }])).toBe('rumor');
  });

  it('an explicit signal always wins, never auto-computed from corroboration', () => {
    expect(
      computeVerificationStatus([{ tier: 'official' }, { tier: 'official' }], 'debunked'),
    ).toBe('debunked');
    expect(computeVerificationStatus([], 'disputed')).toBe('disputed');
  });
});

describe('lookupOutletTier / OUTLET_TIER_MAP', () => {
  it('resolves a known domain case-insensitively and www.-stripped', () => {
    expect(lookupOutletTier('billboard.com')?.tier).toBe('established');
    expect(lookupOutletTier('WWW.Billboard.com')?.name).toBe('Billboard');
  });

  it('returns undefined for an unlisted domain', () => {
    expect(lookupOutletTier('some-random-blog.example')).toBeUndefined();
  });

  it('falls back to parent domains for subdomains, exact key first', () => {
    expect(lookupOutletTier('ftw.usatoday.com')?.name).toBe('USA Today');
    expect(lookupOutletTier('amp.axios.com')?.name).toBe('Axios');
    expect(lookupOutletTier('m.news.billboard.com')?.name).toBe('Billboard');
    expect(lookupOutletTier('abcnews.go.com')?.name).toBe('ABC News');
    expect(lookupOutletTier('news.bbc.co.uk')?.name).toBe('BBC News');
    expect(lookupOutletTier('news.independent.co.uk')?.name).toBe('The Independent');
  });

  it('never matches a bare public suffix or an unknown host', () => {
    expect(lookupOutletTier('something.co.uk')).toBeUndefined();
    expect(lookupOutletTier('co.uk')).toBeUndefined();
    expect(lookupOutletTier('com')).toBeUndefined();
    expect(lookupOutletTier('news.some-random-blog.example')).toBeUndefined();
    expect(lookupOutletTier('notusatoday.com')).toBeUndefined();
    expect(lookupOutletTier('constructor.com')).toBeUndefined();
  });

  it('lists the clear-case outlets as established, and yahoo stays unlisted', () => {
    for (const domain of ['foxnews.com', 'independent.co.uk', 'the-independent.com', 'irishtimes.com', 'latimes.com', 'wsj.com', 'barrons.com', 'telegraph.co.uk', 'cbc.ca', 'scmp.com', 'upi.com', 'axios.com', 'thewrap.com', 'musicweek.com', 'musicrow.com']) {
      expect(lookupOutletTier(domain)?.tier).toBe('established');
    }
    for (const domain of ['yahoo.com', 'sports.yahoo.com']) {
      expect(lookupOutletTier(domain)).toBeUndefined();
    }
  });

  it('maps an exact outlet name back to its listed site, and never guesses', () => {
    expect(lookupOutletUrl('Billboard')).toBe('https://billboard.com');
    expect(lookupOutletUrl(' the hollywood reporter ')).toBe('https://hollywoodreporter.com');
    expect(lookupOutletUrl('Hollywood Reporter')).toBe('https://hollywoodreporter.com');
    for (const name of ['', 'Billboard Japan', 'People.com', 'TV Insider', 'Google News']) {
      expect(lookupOutletUrl(name)).toBeUndefined();
    }
    for (const entry of Object.values(OUTLET_TIER_MAP)) {
      expect(lookupOutletTier(new URL(lookupOutletUrl(entry.name) ?? '').hostname)?.name).toBe(entry.name);
    }
  });

  it('the map only ever grants the established tier', () => {
    expect(Object.values(OUTLET_TIER_MAP).every((e) => e.tier === 'established')).toBe(true);
  });
});

describe('reputable-source allowlist (official/established domains + names)', () => {
  it('label and press domains require a Taylor Swift path marker', () => {
    expect(isOfficialDomain('https://www.taylorswift.com/news')).toBe(true);
    expect(isOfficialDomain('https://store.taylorswift.com/products/vinyl')).toBe(true);
    expect(isOfficialDomain('https://www.republicrecords.com/collections/ariana-grande')).toBe(
      false,
    );
    expect(isOfficialDomain('https://www.universalmusic.com/drake-announces-tour')).toBe(false);
    expect(isOfficialDomain('https://www.republicrecords.com/artists/TAYLOR-SWIFT')).toBe(true);
    expect(isOfficialDomain('https://umusic.com/taylorswift')).toBe(true);
    expect(isOfficialDomain('https://people.com/article')).toBe(false);
  });

  it('requires Taylor\'s exact channel id for YouTube URLs', () => {
    expect(
      isOfficialDomain(
        'https://www.youtube.com/feeds/videos.xml?channel_id=UCqECaJ8Gagnn7YCbPEzWH6g',
      ),
    ).toBe(true);
    expect(
      isOfficialDomain('https://www.youtube.com/channel/UCqECaJ8Gagnn7YCbPEzWH6g'),
    ).toBe(true);
    expect(isOfficialDomain('https://www.youtube.com/watch?v=UCqECaJ8Gagnn7YCbPEzWH6g')).toBe(
      false,
    );
    expect(isOfficialDomain('https://www.youtube.com/channel/not-taylor')).toBe(false);
  });

  it('requires Taylor\'s attraction id for Ticketmaster URLs', () => {
    expect(
      isOfficialDomain('https://www.ticketmaster.com/taylor-swift-tickets/artist/1094215'),
    ).toBe(true);
    expect(
      isOfficialDomain('https://app.ticketmaster.com/discovery/v2/attractions/K8vZ9175dV7.json'),
    ).toBe(true);
    expect(isOfficialDomain('https://www.ticketmaster.com/')).toBe(false);
    expect(
      isOfficialDomain('https://www.ticketmaster.com/someone-else-tickets/artist/12345'),
    ).toBe(false);
    expect(isOfficialDomain('https://www.ticketmaster.com/venue/1094215')).toBe(false);
    expect(isOfficialDomain('https://www.ticketmaster.com/?eventId=1094215')).toBe(false);
    expect(isOfficialDomain('https://ticketmaster.com.evil.example/artist/1094215')).toBe(false);
    expect(isOfficialDomain('https://evil-ticketmaster.com/artist/1094215')).toBe(false);
    expect(isOfficialDomain('https://evil.example/artist/1094215')).toBe(false);
  });

  it('established tier is earned by a listed domain', () => {
    expect(isEstablishedDomain('https://www.billboard.com/x')).toBe(true);
    expect(isEstablishedDomain('https://reuters-daily.co/x')).toBe(false);
  });

  it('established tier is earned by a listed outlet name', () => {
    expect(isEstablishedName('Billboard')).toBe(true);
    expect(isEstablishedName('some rando blog')).toBe(false);
  });

  it('OFFICIAL_DOMAINS and ESTABLISHED_DOMAINS/NAMES are non-empty', () => {
    expect(OFFICIAL_DOMAINS.size).toBeGreaterThan(0);
    expect(ESTABLISHED_DOMAINS.size).toBeGreaterThan(0);
    expect(ESTABLISHED_SOURCE_NAMES.length).toBeGreaterThan(0);
  });

  it('worker tier map treats every established domain as established', () => {
    for (const domain of ESTABLISHED_DOMAINS) {
      expect(lookupOutletTier(domain)?.tier).toBe('established');
    }
    for (const domain of ['forbes.com', 'nbcnews.com', 'cbsnews.com', 'today.com', 'apnews.com', 'reuters.com', 'usatoday.com', 'snopes.com']) {
      expect(lookupOutletTier(`www.${domain}`)?.tier).toBe('established');
    }
  });

  it('adds the mainstream desks and never the gossip or shopping outlets', () => {
    for (const domain of ['abcnews.go.com', 'abcnews.com', 'bostonglobe.com', 'boston.com', 'washingtonpost.com', 'pollstar.com', 'cnn.com']) {
      expect(lookupOutletTier(domain)?.tier).toBe('established');
      expect(ESTABLISHED_DOMAINS.has(domain)).toBe(true);
    }
    for (const domain of ['yahoo.com', 'eonline.com', 'instyle.com', 'pagesix.com', 'cosmopolitan.com', 'tmz.com', 'dailymail.co.uk']) {
      expect(lookupOutletTier(domain)).toBeUndefined();
      expect(ESTABLISHED_DOMAINS.has(domain)).toBe(false);
    }
  });

  it('adds the six mainstream magazines (#7361)', () => {
    for (const domain of ['ew.com', 'vulture.com', 'thecut.com', 'newsweek.com', 'allure.com', 'glamour.com']) {
      expect(lookupOutletTier(domain)?.tier).toBe('established');
      expect(ESTABLISHED_DOMAINS.has(domain)).toBe(true);
    }
  });
});

describe('VAULT_SOURCE_TIER_BY_TYPE', () => {
  it('maps official/interview to official tier', () => {
    expect(VAULT_SOURCE_TIER_BY_TYPE.official).toBe('official');
    expect(VAULT_SOURCE_TIER_BY_TYPE.interview).toBe('official');
  });

  it('maps fan_forum/social to fan tier', () => {
    expect(VAULT_SOURCE_TIER_BY_TYPE.fan_forum).toBe('fan');
    expect(VAULT_SOURCE_TIER_BY_TYPE.social).toBe('fan');
  });
});

describe('RUMOR_SOURCE_TIERS', () => {
  it('is the 4-value RumorSourceTier vocabulary', () => {
    expect(RUMOR_SOURCE_TIERS).toEqual(['official', 'established', 'tabloid', 'social']);
  });
});
