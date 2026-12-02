const AMP_ENTITY = /&(?:amp|#0*38|#x0*26);/gi;

/**
 * Decodes the HTML ampersand entities (`&amp;`, `&#38;`, `&#038;`, `&#x26;`) in a URL taken from
 * markup. WordPress/PMC og:image tags emit the numeric form, and a stray `&#038;` makes the `#`
 * start the fragment so the server never receives the query params after it. Applied twice so an
 * `&amp;#038;` double-encoding also resolves.
 */
export function decodeUrlEntities(url: string): string {
  return url.replace(AMP_ENTITY, '&').replace(AMP_ENTITY, '&');
}
