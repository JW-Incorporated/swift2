import { describe, expect, it } from 'vitest';
import { isRefusedUrl, creditsRefusedOutlet, isRefusedArticle, isRefusedImageUrl, isRefusedOutletName, isRefusedSource, withoutRefusedFacts, withoutRefusedImage } from './refused-outlets';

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

  // A copy kept by an archive or a cache is still the refused page; so is a link written without its scheme, and Page Six under the Post's own address.
  it.each([
    ['https://web.archive.org/web/20260704120000/https://www.tmz.com/2026/07/04/a/', true], ['https://web.archive.org/web/2026*/pagesix.com*', true], ['http://archive.org/wayback/https:/www.usmagazine.com/a', true],
    ['https://archive.ph/2026.07.04-120000/https://pagesix.com/2026/07/04/a/', true], ['https://archive.today/newest/https://www.dailymail.co.uk/tvshowbiz/a.html', true], ['https://archive.is/https%3A%2F%2Fwww.tmz.com%2Fa', true],
    ['https://webcache.googleusercontent.com/search?q=cache:https://hollywoodlife.com/2026/a/', true], ['https://12ft.io/https://www.usmagazine.com/a', true], ['https://web.archive.org/web/2026/https://nypost.com/pagesix/a/', true],
    ['https://web.archive.org/web/20260704120000/https://people.com/a-8701057', false], ['https://archive.ph/AbCdE', false], ['https://archive.org/details/taylor-swift-1989', false], ['https://web.archive.org/web/2026/https://notpagesix.com/a', false],
    ['www.tmz.com/2026/07/04/a/', true], ['tmz.com/a', true], ['//pagesix.com/a', true], ['HTTP://WWW.TMZ.COM/a', true], ['people.com/a', false], ['www.yahoo.com/tmz.com/a', false], ['', false],
    ['https://nypost.com/pagesix/', true], ['https://nypost.com/pagesix', true], ['https://www.nypost.com/PageSix/2026/a/', true], ['nypost.com/pagesix/a', true],
    ['https://nypost.com/2026/07/04/entertainment/a/', false], ['https://nypost.com/pagesix-in-the-news/', false], ['https://example.com/pagesix/a', false], ['https://www.mailonsunday.co.uk/a', true],
  ])('reads a copy, a bare link or a section in %s', (url, refused) => {
    expect(isRefusedSource({ name: '', url })).toBe(refused);
  });

  it.each(['Mail on Sunday', 'The Mail on Sunday'])('refuses %s, the Daily Mail on its seventh day', (name) => {
    expect(isRefusedOutletName(name)).toBe(true);
    expect(creditsRefusedOutlet(`She said so in an interview with the ${name.replace(/^The /, '')}.`)).toBe(true);
  });

  // "Radar" alone is not listed: it would take "Under the Radar", a music magazine, with it.
  it.each(['Radar', 'Under the Radar', 'Mail', 'Sunday Mail'])('does not refuse "%s"', (name) => {
    expect(isRefusedOutletName(name)).toBe(false);
    expect(creditsRefusedOutlet(`She told ${name} about the album.`)).toBe(false);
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

  it.each([
    'A rep confirmed to Page Six that Taylor Swift will present at the Grammys.',
    'A friend revealed to Page Six that the dress was custom.',
    'Her stylist shared with Us Weekly that the dress was custom.',
    'TMZ obtained the guest list.',
    'TMZ broke the news of the dinner.',
    'TMZ published photos of the dinner.',
    'TMZ has learned that Taylor left early.',
    'Page Six noted the plaid outfit.',
    'Page Six spotted Taylor at the dinner.',
    'A Page Six report said Taylor left early.',
    "Page Six's report says Taylor left early.",
    'A friend told People, TMZ and E! News about the party.',
    'PAGE SIX reported that Taylor left early.',
    'PageSix.com reported that Taylor left early.',
    'Taylor left early, DailyMail.com reported.',
    'A source denied to Page Six that Taylor is engaged.',
    'TMZ obtained the court documents.',
    'A lawyer for Swift told TMZ the suit has no merit.',
    'A neighbor told the Daily Mail the case is over.',
    'A judge told TMZ the hearing was moved.',
    "Page Six was first with Swift's Rhode Island guest list.",
    'Photos on TMZ show Swift leaving Electric Lady Studios.',
    'Swift was seen at Nobu on Friday, Us Weekly says.',
    "In Touch Weekly's insider says the couple is house hunting.",
    'An insider dished to Radar Online about the wedding.',
    'Per the Daily Mail, Kelce flew to Nashville on Sunday.',
    'Speaking with Hollywood Life, a friend praised Swift.',
    'The couple is engaged (via TMZ).',
    'TMZ has video of Swift arriving at Arrowhead.',
    'OK! Magazine quoted a pal as saying Swift is overjoyed.',
    "Swift's brother gave an interview to Us Weekly.",
    'Court papers reviewed by TMZ show the stalker was arrested.',
    'A lawyer for the stalker spoke to Page Six.',
    'Swift denies the split, sources close to her tell Us Weekly.',
    'A judge granted Swift the restraining order, TMZ was first to report.',
    'Legal documents seen by the Daily Mail list Swift as the buyer.',
    "Swift's attorney said in a statement to TMZ that the claim is false.",
    'Exclusive from Page Six: Swift books the Plaza.',
    'In an exclusive for Us Weekly, her stylist explained the dress.',
    'Footage published by MailOnline shows Swift at the airport.',
    "US Weekly's cover story claims Swift is planning a June wedding.",
    'TMZ: Swift and Kelce got a marriage licence.',
    'Swift settled with a former landlord, according to RadarOnline.com.',
    'The trial date was moved, Page Six understands.',
    'A rep denied the pregnancy rumor to the Daily Mail.',
    'TMZ cameras caught Swift outside the studio.',
    'Per tmz.com, the tour bus was delayed.',
    'HollywoodLife was told the album is finished.',
    'Dailymail.co.uk has photos of the new house.',
    'Sources told Page Six that Swift is suing her former manager.',
    'TMZ court documents show Swift bought the house next door.',
    "TMZ accused Swift's team of hiding the guest list.",
    "Swift's accuser sat down with the Daily Mail.",
    'Court filings first surfaced on TMZ on Tuesday.',
    'Swift won the appeal, her attorney tells TMZ.',
    "The lawsuit, which Page Six reviewed, names Swift's landlord.",
    'A judge dismissed the case, per Us Weekly.',
    'Swift settled the suit for an undisclosed sum, the Daily Mail has learned.',
    "Us Weekly breaks down Swift's wedding plans.",
    'A pal gushed to In Touch Weekly that Swift is in love.',
    'Hollywood Life rounded up the guest list.',
    'The photos, taken by a Daily Mail photographer, show Swift in Rhode Island.',
    'Swift sued her former manager, TMZ and People reported.',
    'The stalker was ordered to stay away from Swift, TMZ reports.',
    'Swift was caught on camera in clips shared by TMZ Sports.',
    "The Daily Mail's royal editor says Swift was invited.",
    "Radar Online's source insists Swift is done with touring.",
    'A rep for Swift declined to comment to Page Six.',
    'Page Six exclusively reveals that Swift chose Dior.',
    'Swift took legal action against a fan site, Page Six reported.',
    'The feud is over, a friend told OK! magazine.',
    'As seen in Us Weekly, Swift wore vintage Chanel.',
    'Swift complained to Page Six that the guest list leaked.',
    'Taylor sues the Daily Mail and TMZ reports she is furious.',
  ])('drops the fact: %s', (claim) => {
    expect(withoutRefusedFacts([{ claim, attribution: 'Yahoo' }])).toEqual([]);
  });

  it.each([
    'Taylor Swift filed suit against the Daily Mail over a fabricated interview.',
    "Swift's lawyers sent a cease and desist letter to TMZ.",
    'A London court ordered the Daily Mail to pay Swift damages.',
    'Swift won her defamation case against Radar Online.',
    'The Daily Mail apologized to Swift for a false story.',
    'Us Weekly retracted its story about Swift.',
    "Swift's publicist Tree Paine blasted Page Six for a false report.",
    'Swift called out TMZ on Instagram.',
    'Tree Paine accused the Daily Mail of inventing quotes.',
    'The Daily Mail must remove the photos, a judge ruled.',
    'Swift is suing Page Six, Variety reported.',
    'TMZ agreed to settle with Swift.',
    'The label briefs us weekly on the release.',
    'The credits appear on page six of the liner notes.',
    'Swift joined a lawsuit against the Daily Mail publisher.',
    'Swift banned TMZ from the premiere.',
    'Swift sues TMZ over drone photos, court filings show.',
    'The Daily Mail lost its appeal against Swift.',
    "Kelce's team demanded a correction from Us Weekly.",
    'Swift sent legal letters to the Daily Mail and Page Six.',
    'MailOnline paid Swift damages and took down the article.',
    'People told fans that Swift stays in touch weekly with her band.',
    'Taylor Swift takes the Daily Mail to court over a fake interview.',
    'Taylor Swift slams TMZ for flying a drone over her home.',
    'Judge rules for Taylor Swift in Daily Mail privacy case.',
    'The Daily Mail has been ordered to pay Swift 100,000 pounds.',
    'The Daily Mail issued an apology to Taylor Swift.',
    "Swift's team hit back at Page Six.",
    'Taylor Swift and Daily Mail reach settlement in libel suit.',
    'Swift criticized TMZ for publishing her address.',
    "Swift's lawyers are threatening legal action against Radar Online.",
    'Taylor Swift demands that the Daily Mail take down the photos.',
    'Swift testified in her lawsuit against the Daily Mail.',
    "Us Weekly corrected its report after Swift's team complained.",
    'Swift obtained an injunction against TMZ.',
    'Daily Mail pays damages to Taylor Swift.',
    'Page Six was sued by Swift on Monday.',
    'Taylor Swift wins apology from the Daily Mail.',
    "Swift's attorney sent Page Six a cease and desist letter.",
    "Taylor Swift's legal battle with the Daily Mail is over.",
    'Swift filed a complaint about the Daily Mail with the press regulator.',
    "Daily Mail loses bid to have Swift's case thrown out.",
    'The ruling cites 17 U.S.C. § 106.',
  ])('keeps the fact: %s', (claim) => {
    expect(withoutRefusedFacts([{ claim, attribution: 'Variety' }])).toHaveLength(1);
  });

  it.each([
    'a source to TMZ',
    'Page Six reporter',
    'Page Six & People',
    'Yahoo: Page Six',
    'Yahoo quoting Page Six',
    'Page Six via Yahoo',
    'reporting by TMZ',
    'page six insider, via yahoo',
    'Us Weekly (Yahoo repost)',
    'Yahoo Entertainment / Us Weekly',
    'a Page Six insider',
    'TMZ, citing court documents',
    'court documents obtained by TMZ',
    'Yahoo, citing the Daily Mail',
    'people familiar, per TMZ',
    "Swift's lawyer to Page Six",
    'tmz.com',
    'syndicated from HollywoodLife',
  ])('drops a fact attributed to: %s', (attribution) => {
    expect(withoutRefusedFacts([{ claim: 'Taylor wore a blue dress.', attribution }])).toEqual([]);
  });

  it.each([
    'People',
    'Variety',
    'Yahoo',
    'a source who keeps in touch',
    "Taylor Swift's lawsuit against the Daily Mail",
    'court filing in Swift v. Daily Mail',
  ])('keeps a fact attributed to: %s', (attribution) => {
    expect(withoutRefusedFacts([{ claim: 'Taylor wore a blue dress.', attribution }])).toHaveLength(1);
  });

  it('tolerates stored facts whose fields are not text', () => {
    const facts = [{ claim: 5, attribution: {} }, { claim: null, attribution: ['Yahoo'] }, null] as unknown as { claim: string }[];
    expect(withoutRefusedFacts(facts)).toEqual(facts);
  });

  it('trusts the ending of a headline only on a Google News link', () => {
    expect(isRefusedArticle({ title: 'Taylor Swift v the tabloids - Daily Mail', url: 'https://variety.com/a' })).toBe(false);
    expect(isRefusedArticle({ title: 'Taylor Swift at dinner - Daily Mail', url: GOOGLE })).toBe(true);
  });

  it('drops only the facts a refused outlet is the authority for', () => {
    const facts = [{ id: 'f1', attribution: 'NBC News' }, { id: 'f2', attribution: 'Page Six' }, { id: 'f3' }];
    expect(withoutRefusedFacts(facts).map((fact) => fact.id)).toEqual(['f1', 'f3']);
  });

  it('stays fast on text made of long repetitions', () => {
    const started = performance.now();
    for (const text of [' '.repeat(50_000), `TMZ${', TMZ'.repeat(5_000)}`, `TMZ${', the TMZ'.repeat(5_000)} x`, `a - ${' '.repeat(50_000)}`, `a${' - '.repeat(20_000)}`]) {
      creditsRefusedOutlet(text);
      isRefusedOutletName(text);
      isRefusedArticle({ title: text, url: 'https://news.google.com/rss/articles/x' });
    }
    expect(performance.now() - started).toBeLessThan(2_000);
  });
});

describe('isRefusedUrl: odd links', () => {
  it.each([
    'https:/www.tmz.com/a', 'https:www.tmz.com/a', 'https:\\\\www.tmz.com\\a', '  HTTPS://WWW.TMZ.COM/a  ',
  ])('a browser opens it as the refused page: %s', (url) => expect(isRefusedUrl(url)).toBe(true));

  it('an archived copy of another outlet is not refused for what its own link mentions', () => {
    expect(isRefusedUrl('https://web.archive.org/web/2026/https://people.com/a?ref=tmz.com')).toBe(false);
  });

  it.each([42, {}, true, null, undefined])('a stored value that is not text is not a link: %s', (value) => {
    expect(isRefusedUrl(value as never)).toBe(false);
  });

  it('reads a very long archive link quickly', () => {
    const started = performance.now();
    isRefusedUrl(`https://web.archive.org/web/2026/${'a.co*'.repeat(20_000)}`);
    isRefusedUrl(`https://web.archive.org/web/2026/${'a.'.repeat(50_000)}`);
    isRefusedUrl(`https:${'/'.repeat(100_000)}`);
    isRefusedUrl(`https://${'a.'.repeat(50_000)}com/a`);
    expect(performance.now() - started).toBeLessThan(1_000);
  });
});

describe('isRefusedImageUrl', () => {
  it.each([
    ['its own server', 'https://imagez.tmz.com/image/ab/4by3/2026/01/01/ab_md.jpg'],
    ['its media subdomain', 'https://media.hollywoodlife.com/uploads/2020/05/a.jpg'],
    ["Yahoo's CDN, filed under its name", 'https://media.zenfs.com/en/us_magazine_896/a4a28013'],
    ["Yahoo's CDN, filed under its articles", 'https://media.zenfs.com/en/page_six_articles_559/89c5d1c1'],
    ["Yahoo's CDN, filed under its site", 'https://media.zenfs.com/en/hollywoodlife_com_1/89c5d1c1'],
    ["Yahoo's CDN, filed under a desk of it", 'https://media.zenfs.com/en/page_six_hollywood_897/89c5d1c1'],
    ["AOL's share of that CDN", 'https://media.zenfs.com/en/aol_us_weekly_articles_12/89c5d1c1'],
    [
      "Yahoo's resizer around that address",
      'https://s.yimg.com/lo/mysterio/api/5cd0/lightyear_networkapi/resizefill_w976%3Bquality_80/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fpage_six_articles_559%2Fe2c3.jpg',
    ],
    ['a resizer around its own server', 'https://s.yimg.com/api/res/1.2/x/https%3A%2F%2Fpagesix.com%2Fwp-content%2Fa.jpg'],
    ["Yahoo's CDN, with a folder before the supplier", 'https://media.zenfs.com/en-US/homerun/us_magazine_896/a4a28013'],
    ["Yahoo's CDN, filed under its address", 'https://media.zenfs.com/en/ok.co.uk/a4a28013'],
    ['the resizer with the address unescaped', 'https://s.yimg.com/ny/api/res/1.2/a--/YXBw--/https://media.zenfs.com/en/us_magazine_896/a4a28013'],
    ['the resizer with one slash lost', 'https://s.yimg.com/ny/api/res/1.2/a--/YXBw--/https%3A/media.zenfs.com/en/us_magazine_896/a4a28013'],
    ['a resizer inside a resizer', 'https://s.yimg.com/ny/api/res/1.2/a/b/https%3A%2F%2Fs.yimg.com%2Flo%2Fapi%2Fc%2Fhttps%253A%252F%252Fmedia.zenfs.com%252Fen%252Fpage_six_articles_559%252Fe2c3.jpg'],
    ['an escaped address beside a malformed escape', 'https://s.yimg.com/lo/api/c/https%3A%2F%2Fmedia.zenfs.com%2Fen%2Fpage_six_articles_559%2Fe2c3.jpg?w=100%'],
    ['a port after the host', 'https://media.zenfs.com:443/en/us_magazine_896/a'],
    ['a port inside the resizer', 'https://s.yimg.com/lo/api/c/https%3A%2F%2Fmedia.zenfs.com%3A443%2Fen%2Fpage_six_articles_559%2Fe2c3.jpg'],
    ['capitals', 'https://MEDIA.ZENFS.COM/en/US_Magazine_896/a4a28013'],
    ['backslashes, which a browser reads as slashes', 'https://media.zenfs.com\\en\\us_magazine_896\\a4a28013'],
  ])('refuses %s', (_, url) => {
    expect(isRefusedImageUrl(url)).toBe(true);
  });

  it.each([
    ['an established supplier on the same CDN', 'https://media.zenfs.com/en/people_218/c537ab3e'],
    ["that supplier through AOL's share", 'https://media.zenfs.com/en/aol_people_articles_471/b390e38e'],
    ['a supplier after another folder', 'https://media.zenfs.com/en-US/homerun/elle_570/932921f2'],
    ['another supplier with a port after the host', 'https://media.zenfs.com:443/en/people_218/c537ab3e'],
    ['AP', 'https://media.zenfs.com/en/ap.org/932921f2'],
    ['the New York Post on that CDN', 'https://media.zenfs.com/en/new_york_post_articles_12/932921f2'],
    ['The Sun on that CDN', 'https://media.zenfs.com/en/the_sun_77/932921f2'],
    ['The Mirror on that CDN', 'https://media.zenfs.com/en/the_mirror_us_articles_5/932921f2'],
    ['Just Jared on that CDN', 'https://media.zenfs.com/en/just_jared_31/932921f2'],
    ['Reality Tea on that CDN', 'https://media.zenfs.com/en/reality_tea_694/053f0e33'],
    ['Deuxmoi on that CDN', 'https://media.zenfs.com/en/deuxmoi_4/932921f2'],
    ['Naughty But Nice on that CDN', 'https://media.zenfs.com/en/naughty_but_nice_9/932921f2'],
    ["Yahoo's own upload, with no supplier", 'https://s.yimg.com/ny/api/res/1.2/a--/YXBw--/https://s.yimg.com/os/creatr-uploaded-images/2023-10/8c1753b0'],
    ['an address with no supplier folder', 'https://media.zenfs.com/a4a28013'],
    ['the New York Post', 'https://nypost.com/wp-content/uploads/sites/2/2026/01/a.jpg'],
    ['The Sun', 'https://www.thesun.co.uk/wp-content/uploads/2026/01/a.jpg'],
    ['Just Jared', 'https://www.justjared.com/wp-content/uploads/2026/01/a.jpg'],
    ['a malformed escape', 'https://example.com/100%.jpg'],
    ['no address', undefined],
  ])('passes %s', (_, url) => {
    expect(isRefusedImageUrl(url)).toBe(false);
  });

  it('keeps a usable address and drops a refused or missing one', () => {
    expect(withoutRefusedImage('https://media.zenfs.com/en/people_218/c537ab3e')).toBe('https://media.zenfs.com/en/people_218/c537ab3e');
    expect(withoutRefusedImage('https://media.zenfs.com/en/us_magazine_896/a4a28013')).toBeUndefined();
    for (const none of [undefined, null, '']) expect(withoutRefusedImage(none)).toBeUndefined();
  });

  it('refuses an address over 4,096 characters, whoever supplied it', () => {
    const address = 'https://media.zenfs.com/en/people_218/';
    expect(isRefusedImageUrl(address.padEnd(4096, 'a'))).toBe(false);
    expect(isRefusedImageUrl(address.padEnd(4097, 'a'))).toBe(true);
    expect(withoutRefusedImage(address.padEnd(4097, 'a'))).toBeUndefined();
  });

  it('reads a hostile address quickly', () => {
    for (const part of ['zenfs.com/', 'https://', 'https%3A%2F%2F', '%25', '/', 'a/', 'us-', 'us_', '_', 'zenfs.com/en/us_', 'zenfs.com/us_magazine/', 'a.', 'tmz_the_', 'against_the_', ' ']) {
      const longest = `https://media.zenfs.com/en/${part.repeat(Math.floor(4_000 / part.length))}`;
      const started = performance.now();
      for (const address of [longest, `${longest}/a.jpg`, `https://media.zenfs.com/en/${part.repeat(Math.ceil(1_000_000 / part.length))}`]) isRefusedImageUrl(address);
      expect(performance.now() - started, part).toBeLessThan(500);
    }
  });
});
