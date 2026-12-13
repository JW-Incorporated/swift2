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
  { hosts: ['dailymail.co.uk', 'dailymail.com', 'mailonline.co.uk'], names: ['Daily Mail', 'Daily Mail Online', 'MailOnline', 'Mail Online'] },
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
  const labels = host.toLowerCase().split('.');
  return labels.some((_label, index) => REFUSED_HOSTS.has(labels.slice(index).join('.')));
}

export function isRefusedUrl(url: string | null | undefined): boolean {
  try {
    return isRefusedHost(new URL(url ?? '').hostname);
  } catch {
    return false;
  }
}

/** A publisher name as a feed gives it: the outlet's full name, or its site ("pagesix.com"). */
export function isRefusedOutletName(name: string | null | undefined): boolean {
  const text = name?.trim() ?? '';
  if (!text) return false;
  return REFUSED_NAMES.has(nameKey(text)) || (/^[\w.-]+\.[a-z]{2,}$/i.test(text) && isRefusedHost(text));
}

/** True when the source's link or its outlet name belongs to a refused outlet. A Google News link names the publisher only. */
export function isRefusedSource(source: { name?: string | null; outletName?: string | null; url?: string | null }): boolean {
  return isRefusedUrl(source.url) || isRefusedOutletName(source.outletName ?? source.name);
}

/** The facts that do not rest on a refused outlet's word. */
export function withoutRefusedFacts<T extends { attribution?: string | null }>(facts: readonly T[]): T[] {
  return facts.filter((fact) => !isRefusedOutletName(fact?.attribution));
}

/** True for an article itself: its link, or the " - Outlet" ending Google News puts on a headline. */
export function isRefusedArticle(article: { title: string; url?: string | null }): boolean {
  if (isRefusedUrl(article.url)) return true;
  const outlet = /\s[-|–—]\s+([^|–—]+?)\s*$/u.exec(article.title)?.[1];
  return isRefusedOutletName(outlet) || isRefusedOutletName(outlet?.split(/\s-\s/).at(-1));
}
