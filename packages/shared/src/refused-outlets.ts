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
  { hosts: ['dailymail.co.uk', 'dailymail.com', 'mailonline.co.uk'], names: ['Daily Mail', 'Daily Mail Online', 'Daily Mail UK', 'MailOnline', 'Mail Online'] },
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

function isRefusedHost(host: string): boolean {
  const labels = host.toLowerCase().replace(/\.$/, '').split('.');
  return labels.some((_label, index) => REFUSED_HOSTS.has(labels.slice(index).join('.')));
}

/** The publisher's host behind a Google AMP link, or undefined when the link is not one. */
function ampHost({ hostname, pathname }: URL): string | undefined {
  if (/(?:^|\.)cdn\.ampproject\.org$/.test(hostname)) return /^\/[a-z]\/(?:s\/)?([^/]+)/.exec(pathname)?.[1];
  return /(?:^|\.)google\.[a-z.]+$/.test(hostname) ? /^\/amp\/(?:s\/)?([^/]+)/.exec(pathname)?.[1] : undefined;
}

export function isRefusedUrl(url: string | null | undefined): boolean {
  try {
    const parsed = new URL(url ?? '');
    return isRefusedHost(parsed.hostname) || isRefusedHost(ampHost(parsed) ?? '');
  } catch {
    return false;
  }
}

function isListedName(text: string): boolean {
  return REFUSED_NAMES.has(nameKey(text)) || (/^[\w.-]+\.[a-z]{2,}$/i.test(text) && isRefusedHost(text));
}

/** A publisher name as a feed gives it: the outlet's full name, its site ("pagesix.com"), or either with the site that carries it ("Us Weekly on MSN"). */
export function isRefusedOutletName(name: string | null | undefined): boolean {
  const text = name?.trim() ?? '';
  return isListedName(text) || isListedName(text.split(/\s+(?:on|via)\s+/i)[0]!);
}

/** Who a fact is credited to can name several outlets ("Yahoo (Page Six)", "Page Six via Yahoo"): one refused is enough. */
function isRefusedAttribution(attribution: string): boolean {
  return attribution.split(/[()/|,;]|\s+(?:via|citing|on|and)\s+/i).some((part) => isListedName(part.replace(/\s+(?:reports?|exclusive|interview)\s*$/i, '').trim())) || creditsRefusedOutlet(attribution);
}

// Case matters: "Us Weekly" is an outlet, "keep in touch weekly" and "told US magazine Variety" are not.
const CREDIT_NAME = new RegExp(`\\b(?:${REFUSED_OUTLETS.flatMap((outlet) => [...outlet.hosts, ...outlet.names])
  .sort((a, b) => b.length - a.length).map((name) => name.replace(/\./g, '\\.').replace('!', '!?').replace(/^Us(?= ?Weekly)/, 'U[Ss]').replace(/ /g, '\\s*')).join('|')})(?!\\w)`, 'g');
const CREDIT_BEFORE = /\b(?:(told|tells?|telling)|according to|per|via|citing|cites|reported by|obtained by|interview (?:with|for)|(?:spoke|speaks|speaking) (?:to|with))\s+(?:[\w.'’&!]+(?:\s+[\w.'’&!]+){0,2}\s+and\s+)?(?:(?:the|an?)\s+)?(?:(?:outlet|tabloid|gossip site|website|magazine)\s+)?$/i;
const CREDIT_AFTER = /^(?:\s+(?:exclusively|first|also|has|have|previously))*\s+(?:reports|reported|says?|said|writes|wrote|claims|claimed|reveals|revealed|confirms|confirmed|alleges|alleged)\b|^(?:['’]s)?\s+(?:interview|exclusive|sources?|insiders?)\b/i;

/** True when a sentence credits a refused outlet ("told Page Six", "TMZ reports"). Only naming one is not a credit: "Taylor sues the Daily Mail" is news about it. */
export function creditsRefusedOutlet(text: string | null | undefined): boolean {
  for (const match of (text ?? '').matchAll(CREDIT_NAME)) {
    const after = text!.slice(match.index + match[0].length);
    if (CREDIT_AFTER.test(after)) return true;
    const before = CREDIT_BEFORE.exec(text!.slice(0, match.index));
    if (!before) continue;
    // "told the Daily Mail to remove the photos" is an order to the outlet, not a quote in it.
    if (!(before[1] && /^\s+(?:not\s+)?to\b/i.test(after))) return true;
  }
  return false;
}

/** True when the source's link or its outlet name belongs to a refused outlet. A Google News link names the publisher only. */
export function isRefusedSource(source: { name?: string | null; outletName?: string | null; url?: string | null }): boolean {
  return isRefusedUrl(source.url) || isRefusedOutletName(source.outletName ?? source.name);
}

/** The facts that do not rest on a refused outlet's word, by their attribution or in the claim itself. */
export function withoutRefusedFacts<T extends { attribution?: string | null; claim?: string | null }>(facts: readonly T[]): T[] {
  return facts.filter((fact) => !isRefusedAttribution(fact?.attribution ?? '') && !creditsRefusedOutlet(fact?.claim));
}

/** True for an article itself: its link, or the " - Outlet" ending Google News puts on a headline. */
export function isRefusedArticle(article: { title: string; url?: string | null }): boolean {
  if (isRefusedUrl(article.url)) return true;
  const outlet = /\s[-|–—]\s+([^|–—]+?)\s*$/u.exec(article.title)?.[1];
  return isRefusedOutletName(outlet) || isRefusedOutletName(outlet?.split(/\s-\s/).at(-1));
}
