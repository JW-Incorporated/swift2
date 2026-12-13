// The one JSON-LD sink for findable pages. `data` is built from authored era
// and vault data (lib/longlive/findable.ts), never from the request; the `<`
// strip matches app/layout.tsx's script so a title can never close the tag.
export function JsonLd({ data, nonce }: { data: Record<string, unknown>; nonce?: string }) {
  return (
    <script
      nonce={nonce}
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }}
    />
  );
}
