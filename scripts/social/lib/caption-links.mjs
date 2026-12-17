// Every site link in a caption carries the outlet it is posted on:
// `utm_source=<platform>&utm_medium=social`. One item body can go to several
// outlets (a reel or carousel to Instagram and the Page; an Instagram photo is
// cross-posted to the Page), so the tag is set at send time, per outlet, not by
// the drafter. The site counter (apps/web/lib/campaign-visit.ts) reads
// utm_source from a closed list. `utm_campaign` is kept as drafted, never
// invented. Only real links are touched: a URL with a scheme, or a bare domain
// followed by a path or query. The bare text "longlivets.com" is left alone.
import { sameCaption } from './reel-item.mjs';

const LINK =/(?<![\w.@/-])(?:https?:\/\/)?(?:www\.)?longlivets\.com(?:[/?][^\s<>"']*)?/gi;
const TRAILING = /[.,!?;:)\]}]+$/;

function tagOne(raw, platform) {
  const tail = TRAILING.exec(raw)?.[0] ?? '';
  const link = tail ? raw.slice(0, -tail.length) : raw;
  const schemed = /^https?:\/\//i.test(link);
  if (!schemed && !/longlivets\.com[/?]/i.test(link)) return raw;
  let url;
  try {
    url = new URL(schemed ? link : `https://${link}`);
  } catch {
    return raw;
  }
  if (url.searchParams.get('utm_source') === platform && url.searchParams.get('utm_medium') === 'social') return raw;
  url.searchParams.set('utm_source', platform);
  url.searchParams.set('utm_medium', 'social');
  const out = url.toString().replace(/%3A/gi, ':');
  return `${schemed ? out : out.replace(/^https:\/\//, '')}${tail}`;
}

/** `body` with every longlivets.com link tagged for `platform`; unchanged when already right. */
export function tagCaptionLinks(body, platform) {
  if (typeof body !== 'string' || !platform) return body;
  return body.replace(LINK, (m) => tagOne(m, platform));
}

/** Is `posted` this item's caption on `platform`, tagged or as drafted (a post sent before tagging)? */
export const captionMatches = (posted, body, platform) => sameCaption(posted, tagCaptionLinks(body, platform)) || sameCaption(posted, body);
