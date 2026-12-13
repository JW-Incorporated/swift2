// Gossip outlets are never a news source (owner rule; docs/decisions.md 2026-12-12). This is the one
// list, by host and by name. An outlet that is merely not `established` (Yahoo, AOL, E! News, InStyle,
// Cosmopolitan) is NOT here: it stays an unverified source. Deuxmoi is not here either: a 2026-07-09
// ruling lets it be cited when labelled.

interface RefusedOutlet {
  hosts: readonly string[];
  /** Full publisher names, compared whole and never as part of a longer name. A name that is also an
   * ordinary title ("In Touch", "OK!") is left out: only its full form or its host counts. */
  names: readonly string[];
}

const REFUSED_OUTLETS: readonly RefusedOutlet[] = [
  { hosts: ['pagesix.com'], names: ['Page Six', 'New York Post Page Six'] },
  { hosts: ['tmz.com'], names: ['TMZ', 'TMZ Sports'] },
  { hosts: ['dailymail.co.uk', 'dailymail.com', 'mailonline.co.uk', 'mailonsunday.co.uk'], names: ['Daily Mail', 'Daily Mail Online', 'Daily Mail UK', 'MailOnline', 'Mail Online', 'Mail on Sunday'] },
  { hosts: ['usmagazine.com'], names: ['Us Weekly', 'Us Weekly Magazine', 'Us Magazine'] },
  { hosts: ['radaronline.com'], names: ['Radar Online'] },
  { hosts: ['intouchweekly.com'], names: ['In Touch Weekly'] },
  { hosts: ['okmagazine.com', 'ok.co.uk'], names: ['OK! Magazine'] },
  { hosts: ['hollywoodlife.com'], names: ['Hollywood Life'] },
];

/** Letters and digits only, so "Us Weekly", "UsWeekly" and "US WEEKLY" agree; a leading "the" is dropped. */
const nameKey = (name: string): string => name.toLowerCase().trim().replace(/^the\s+/, '').replace(/[^a-z0-9]+/g, '');

const REFUSED_HOSTS: ReadonlySet<string> = new Set(REFUSED_OUTLETS.flatMap((outlet) => outlet.hosts));
const REFUSED_NAMES: ReadonlySet<string> = new Set(REFUSED_OUTLETS.flatMap((outlet) => outlet.names.map(nameKey)));

/** A refused outlet printed under another paper's address: Page Six is a section of the New York Post, which is not refused. */
const REFUSED_SECTIONS: readonly { host: string; path: string }[] = [{ host: 'nypost.com', path: '/pagesix' }];
/** Sites that keep or relay a copy of a page and carry that page's address in their own. A short link ("archive.ph/AbCdE") names nothing and cannot be read here. */
const COPY_HOSTS: ReadonlySet<string> = new Set(['archive.org', 'archive.ph', 'archive.today', 'archive.is', 'archive.md', 'archive.li', 'archive.vn', 'archive.fo', 'ghostarchive.org', 'webcache.googleusercontent.com', '12ft.io', 'removepaywall.com']);

/** True for a host in `roots` or under one of them ("www.tmz.com" under "tmz.com"). */
function hostUnder(host: string, roots: ReadonlySet<string>): boolean {
  const name = host.toLowerCase().replace(/\.$/, '');
  return [...roots].some((root) => name === root || name.endsWith(`.${root}`));
}

function isRefusedHost(host: string): boolean {
  return hostUnder(host, REFUSED_HOSTS);
}

/** The publisher's host behind a Google AMP link, or undefined when the link is not one. */
function ampHost({ hostname, pathname }: URL): string | undefined {
  if (/(?:^|\.)cdn\.ampproject\.org$/.test(hostname)) return /^\/[a-z]\/(?:s\/)?([^/]+)/.exec(pathname)?.[1];
  return /(?:^|\.)google\.[a-z.]+$/.test(hostname) ? /^\/amp\/(?:s\/)?([^/]+)/.exec(pathname)?.[1] : undefined;
}

/** A link as written: one with no scheme or too few slashes ("www.tmz.com/a", "//tmz.com/a", "https:/tmz.com/a") is still a link to that page. */
function parseLink(link: string): URL | undefined {
  const text = link.trim().replace(/^(?:https?:)?[/\\]*/i, '');
  try {
    return new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return undefined;
  }
}

function isRefusedPage(page: URL): boolean {
  if (isRefusedHost(page.hostname) || isRefusedHost(ampHost(page) ?? '')) return true;
  const path = page.pathname.toLowerCase();
  return REFUSED_SECTIONS.some((section) => hostUnder(page.hostname, new Set([section.host])) && (path === section.path || path.startsWith(`${section.path}/`)));
}

/** The page an archive or cache address names: "web.archive.org/web/2026/https://www.tmz.com/a" names the TMZ page. Only the first address counts: a later one is part of that page's own link. */
function copiedPage(page: URL): URL | undefined {
  if (!hostUnder(page.hostname, COPY_HOSTS)) return undefined;
  let rest = page.pathname + page.search;
  try {
    rest = decodeURIComponent(rest);
  } catch {
    // Keep it as written.
  }
  const host = /(?<![a-z0-9.-])(?:[a-z0-9-]+\.)+[a-z]{2,}(?=[/:?#&*]|$)/i.exec(rest);
  // "*" is the archive's wildcard ("/web/2026*/pagesix.com*"), not part of the page's address.
  return host ? parseLink(rest.slice(host.index).split('*')[0]!) : undefined;
}

/** True for a refused outlet's page, a copy of one kept by an archive or cache, and Page Six under the New York Post's address. */
export function isRefusedUrl(url: string | null | undefined): boolean {
  const page = parseLink(asText(url));
  return page !== undefined && [page, copiedPage(page)].some((each) => each !== undefined && isRefusedPage(each));
}

/** Single spaces only, so no pattern below has to repeat over a long run of them. */
const tidy = (text: string): string => text.split(/\s/).filter(Boolean).join(' ');

function isListedName(text: string): boolean {
  return REFUSED_NAMES.has(nameKey(text)) || (/^[\w.-]+\.[a-z]{2,}$/i.test(text) && isRefusedHost(text));
}

/** A publisher name as a feed gives it: the outlet's full name, its site ("pagesix.com"), or either with the site that carries it ("Us Weekly on MSN"). */
export function isRefusedOutletName(name: string | null | undefined): boolean {
  const text = tidy(name ?? '');
  return isListedName(text) || isListedName(text.split(/ (?:on|via) /i)[0]!);
}

const anyCase = (text: string): string => text.replace(/[a-z]/gi, (letter) => `[${letter.toLowerCase()}${letter.toUpperCase()}]`);
const NAME_PATTERNS = REFUSED_OUTLETS.flatMap(({ hosts, names }) => [
  ...hosts.map((host) => anyCase(host.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))),
  ...names.flatMap((name) => [name, name.toUpperCase()])
    .map((name) => name.replace('!', '!?').replace(/^Us(?= Weekly)/, 'U[Ss]').replace(/Magazine$/, '[Mm]agazine').replace(/^TMZ/, anyCase('TMZ')).replace(/ /g, '[\\s-]*')),
]).sort((a, b) => b.length - a.length).join('|');
/** Case matters in a sentence: "Us Weekly" is an outlet, "keep in touch weekly" is not. */
const NAMED = new RegExp(`\\b(?:${NAME_PATTERNS})(?!\\w)`, 'g');
const NAMED_ANY_CASE = new RegExp(NAMED.source, 'gi');

// What makes an outlet a party to a dispute stands right next to its name (§). A dispute word elsewhere in
// the sentence proves nothing: "TMZ obtained the court documents", "a source denied to Page Six that...".
const THE = String.raw`\s+(?:(?:the|an?|british|uk|gossip|tabloid|outlet|site|website|magazine|newspaper|publishers?|owners?|of)\s+)*`;
const DEMAND = String.raw`\s+(?:not\s+)?to\s+(?:remove|take|stop|delete|correct|retract|apologi[sz]e|cease|pay|drop|leave|issue|pull|publish|hand)\b`;
const DISPUTES: readonly RegExp[] = [
  // Done to it: "sues §", "a case against §", "a cease and desist letter to §", "an apology from §", "told § to remove", "takes § to court".
  new RegExp(String.raw`\b(?:against|su(?:e|es|ed|ing)|vs?\.?|versus|(?:blast|slam|bann?|order|condemn|boycott|threaten|beat|defeat|mock|roast|denounc|criticiz|criticis|accus|rip|nam)(?:s|e|es|ed|p?ing|ped|ning)?|call(?:s|ed|ing)?\s+out|(?:back|out|aim)\s+at|complain(?:s|ed|ts?)?\s+about|(?:win|victory)\s+over|(?:su(?:e|es|ed|ing)|suit|lawsuit|legal\s+\w+)\s+over|(?:desist|legal|warning)(?:\s+(?:letters?|notices?|threats?|orders?))?\s+to|(?:apology|retraction|correction|damages|payout|settlement)\s+from|(?:settle[sd]?|settlement|feud|dispute|battle|fight)\s+with)${THE}§`, 'gi'),
  new RegExp(String.raw`\b(?:told|tells?|telling|ask(?:s|ed)?|urge[sd]?|warn(?:s|ed)?)${THE}§(?=${DEMAND})|\b(?:tak(?:e|es|ing)|took)${THE}§(?=\s+to\s+court\b)|\b(?:sen[dt]s?|serve[sd]?)${THE}§(?=\s+(?:with\s+)?(?:an?\s+)?(?:cease|legal|lawsuit)\b)`, 'gi'),
  // Done by it as a party: "§ apologized", "§ must remove", "§ lost its appeal", "the § lawsuit".
  // Not when it was the one told: "a lawyer told § the suit has no merit" rests on §.
  /(?<!\b(?:told|tells?|telling|to|by|gave|given|giving|informed|informs?)\s+(?:the\s+)?)§(?:['’]s)?(?:\s+(?:publishers?|owners?|editors?|libel|defamation|privacy|court|has|have|had|was|is|been|being|must|will|also|publicly|formally|finally|later|agree[sd]?|to|issue[sd]?|reach(?:es|ed)?|an?|its|the))*\s+(?:apolog\w+|retract\w*|corrected|corrects|correction|remov\w+|delet\w+|settle\w*|los(?:t|es?|ing)|pa(?:ys?|id)\s+(?:(?:taylor|swift|her)\b(?!['’])|damages|[$£])|appeal\w*|den(?:y|ies|ied)\s+(?:wrongdoing|liability|it|any|the)|sued|(?:ordered|banned|accused)\s+(?:to|of|by|from|over)|t(?:akes?|ook|aken)\s+down|law\s?suits?|suit|case)\b/gi,
];

function mentionsAsSource(text: string, named: RegExp): boolean {
  let rest = tidy(text.replace(/§/g, '')).replace(named, '§').replace(/§(?:, (?:the )?§){0,8},? (?:and|or|&) (?:the )?§(?= ?(?:$|[.,;:]|(?:over|for|after|in|on|from|to)\b))/gi, '§');
  for (const dispute of DISPUTES) rest = rest.replace(dispute, '');
  return rest.includes('§');
}

// A stored fact is JSON: any field can be something other than text.
const asText = (value: unknown): string => (typeof value === 'string' ? value : '');

/** True when a sentence names a refused outlet as anything but a party to a dispute ("Taylor sues the Daily Mail"): whatever the wording, its word is what the sentence rests on. */
export function creditsRefusedOutlet(text: string | null | undefined): boolean {
  return mentionsAsSource(asText(text), NAMED);
}

/** True when a credit line names a refused outlet, in any case: "via us weekly" is a credit as "via Us Weekly" is. */
export function isRefusedCreditLine(credit: string | null | undefined): boolean {
  return mentionsAsSource(asText(credit), NAMED_ANY_CASE);
}

/** The longest image address read; real ones are a few hundred characters. */
const IMAGE_URL_MAX = 4096;

/** An address with its escapes undone, also where one address is escaped inside another. A malformed escape stays as written. */
function unescaped(address: string): string {
  let text = address;
  for (let level = 0; level < 3; level++) text = text.replace(/%([0-7][0-9a-f])/gi, (_escape, code: string) => String.fromCharCode(parseInt(code, 16)));
  return text;
}

/** The folders a picture on Yahoo's CDN is filed under. One is its supplier's name: "media.zenfs.com/en/us_magazine_896/...", "media.zenfs.com/en-US/homerun/elle_570/...". */
function yahooFolders(address: string): string[] {
  return address.split(/\bzenfs\.com(?::\d*)?(?=[/\\])/i).slice(1).flatMap((path) => path.split(/[?#]/)[0]!.split(/[/\\]/).slice(0, -1).filter(Boolean));
}

/**
 * True for an image a refused outlet hosts or supplied: on its own server, behind a resizing proxy that
 * carries its address, or on Yahoo's CDN under its name. An address too long to be real is refused unread. The seed gate and the news worker both use this one.
 */
export function isRefusedImageUrl(url: string | null | undefined): boolean {
  const written = asText(url);
  if (written.length > IMAGE_URL_MAX) return true;
  const address = unescaped(written);
  return isRefusedUrl(written) || address.split(/(?=https?:[/\\])/i).some(isRefusedUrl)
    || yahooFolders(address).some((folder) => isRefusedUrl(folder) || isRefusedCreditLine(folder.replace(/[_.-]+/g, ' ')));
}

/** The image address, or undefined when there is none or it is a refused outlet's picture. */
export function withoutRefusedImage(url: string | null | undefined): string | undefined {
  return url && !isRefusedImageUrl(url) ? url : undefined;
}

/** True when the source's link or its outlet name belongs to a refused outlet. A Google News link names the publisher only. */
export function isRefusedSource(source: { name?: string | null; outletName?: string | null; url?: string | null }): boolean {
  return isRefusedUrl(source.url) || isRefusedOutletName(source.outletName ?? source.name);
}

/** The facts that do not rest on a refused outlet's word, by their attribution or in the claim itself. */
export function withoutRefusedFacts<T extends { attribution?: string | null; claim?: string | null }>(facts: readonly T[]): T[] {
  return facts.filter((fact) => !mentionsAsSource(asText(fact?.attribution), NAMED_ANY_CASE) && !creditsRefusedOutlet(fact?.claim));
}

/** True for an article itself: its link, or the " - Outlet" ending Google News puts on a headline. Any other link names its own publisher. */
export function isRefusedArticle(article: { title: string; url?: string | null }): boolean {
  if (isRefusedUrl(article.url)) return true;
  if (!/^https?:\/\/news\.google\.com\//i.test(article.url ?? '')) return false;
  const parts = tidy(article.title).split(/ [-|–—] /u);
  return parts.length > 1 && isRefusedOutletName(parts.at(-1));
}
