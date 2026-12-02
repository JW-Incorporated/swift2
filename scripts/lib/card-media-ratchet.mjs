// A feed card renders a photo or a video — never the Instagram embed (that
// lives on the story page only). A moment whose ONLY media is a socialPost
// therefore ships as a bare card. The base gate (moment-media-gate.mjs) still
// counts an embed, so this ratchet closes the gap: the number of such moments
// per era file is frozen, can shrink, never grow. A new one fails
// validate:content; a row that gains a photo/video also fails until the ceiling
// is lowered to the actual count, so ceiling == count. Raising a ceiling to make
// a build pass is forbidden — add a photo or video to the moment instead.
import { momentMediaErrors } from './moment-media-gate.mjs';

export const CARD_BARE_CEILING = {
  'the-life-of-a-showgirl.mjs': 1,
};

const MISSING = 'published moment needs';

export const CARD_MEDIA_MESSAGE =
  'a feed card needs a photo or a video; an Instagram embed alone does not render on the card';

const withoutSocial = (item) => ({
  ...item,
  socialPost: undefined,
  ...(item?.moment ? { moment: { ...item.moment, socialPost: undefined } } : {}),
});

/** True when the only media the moment has is an Instagram embed. */
export function isCardBare(item) {
  if (momentMediaErrors(item).some((e) => e.startsWith(MISSING))) return false;
  return momentMediaErrors(withoutSocial(item)).some((e) => e.startsWith(MISSING));
}

export function cardMediaRatchetFindings(loaded, ceilings = CARD_BARE_CEILING) {
  const findings = [];
  for (const { file, data } of loaded) {
    const bare = (data?.items ?? []).filter(isCardBare);
    const ceiling = ceilings[file] ?? 0;
    if (bare.length > ceiling)
      findings.push({
        level: 'error',
        message: `${file}: ${bare.length} moment(s) with only an Instagram embed exceeds the frozen ceiling of ${ceiling} (scripts/lib/card-media-ratchet.mjs) — ${CARD_MEDIA_MESSAGE}: ${bare.map((i) => i.title).join('; ')}`,
      });
    else if (bare.length < ceiling)
      findings.push({
        level: 'error',
        message: `${file}: Instagram-only moment count fell to ${bare.length}; lower its ceiling in scripts/lib/card-media-ratchet.mjs from ${ceiling} to ${bare.length}`,
      });
  }
  return findings;
}
