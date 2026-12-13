// Text that Postgres will accept. One NUL byte, or half of an emoji left by a
// cut, makes it refuse the whole statement, not just the one value.

/** Removes NUL bytes and unpaired surrogates. */
export function cleanText(text: string): string {
  return text.replaceAll('\u0000', '').replace(/\p{Surrogate}/gu, '');
}

/**
 * A feed field as text, or undefined. An XML element with attributes and no text
 * (`<guid isPermaLink="false"/>`) parses to an object, so a field typed `string`
 * may not be one. Never stringifies an object: every such guid would share a key.
 */
export function asText(value: unknown): string | undefined {
  if (typeof value === 'number') return String(value);
  if (typeof value !== 'string') return undefined;
  const text = cleanText(value);
  return text.trim() ? text : undefined;
}

/**
 * The same cleaning for a serialized JSON body, nested fields included.
 * JSON.stringify writes a NUL or an unpaired surrogate as a \u escape and a real
 * emoji as itself, so only bad characters match. An escaped backslash is kept.
 */
export function cleanJsonBody(body: string): string {
  return body.replace(/\\\\|\\u(?:0000|d[89a-f][0-9a-f]{2})/g, (match) => (match === '\\\\' ? match : ''));
}
