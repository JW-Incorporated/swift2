// What each confirmed clue looks like, so the video can show the thing itself. A clue without a
// line here is never made into a video: which picture belongs to which clue is a judgement, and the
// picture may show only what the clue's own note says.
//
// `thing` and the pieces in `where` and `after` are words of the clue's own text, unbroken; the gate
// (words-gate.mjs) holds them to it. `story` is the vault story the clue led to: the piece's source.
const BRIEFCASE = 'showgirl-announced-on-new-heights';
const ME = 'lover-era-ignition-me-pastel-turn';
const FEARLESS_TV = 'fearless-tv-release-day';

export const CLUE_PROPS = {
  'clue-orange-door-showgirl': { picture: { kind: 'door' }, opens: ['this-was', 'orange door'], where: ['the final Eras Tour show', 'Taylor exited through', 'an orange door'], after: ['Taylor announced', 'The Life of a Showgirl'], story: BRIEFCASE },
  'clue-1989-elevator-eighteen': { picture: { kind: 'button', label: '18' }, opens: ['this-was', 'elevator button'], where: ['Taylor posted', 'an elevator button marked 18', 'being pressed repeatedly'], after: ['On August 18', 'she announced 1989'], story: '1989-shake-it-off' },
  'clue-showgirl-1212-countdown': { picture: { kind: 'countdown', label: '12:12' }, opens: ['this-was', 'orange countdown'], where: ['Taylor’s website', 'set to expire at 12:12'], after: ['the site revealed', 'Taylor’s 12th studio album'], story: BRIEFCASE },
  'clue-lover-426-countdown': { picture: { kind: 'countdown', label: '4.26' }, opens: ['this-was', 'countdown'], where: ['pointing to 4.26', 'without initially saying', 'what would happen'], after: ['She released “ME!”', 'featuring Brendon Urie'], story: ME },
  'clue-fearless-april-ninth': { picture: { kind: 'letters', label: 'APRIL\nNINTH' }, opens: ['these-were', 'capital letters'], where: ['a letter whose', 'random capital letters', 'spelled “APRIL NINTH”'], after: ['Fearless (Taylor’s Version)', 'was released on April 9'], story: FEARLESS_TV },
  'clue-lover-neon-sign': { picture: { kind: 'neon', label: 'Lover' }, opens: ['this-was', '“Lover” sign'], where: ['Taylor said the album title', 'was hidden somewhere', 'in the video'], after: ['her seventh album', 'would be titled Lover'], story: ME },
  'clue-iheartradio-butterfly-stilettos': { picture: { kind: 'butterflies' }, opens: ['these-were', 'butterfly-accented shoes'], where: ['a sharp visual break', 'from the snake-heavy', 'reputation palette'], after: ['The “ME!” video opened', 'with a snake bursting', 'into butterflies'], story: ME },
  'clue-lover-nashville-butterfly-mural': { picture: { kind: 'butterflies', shade: 0.15 }, opens: ['this-was', 'butterfly mural'], where: ['appeared in Nashville', 'and Taylor showed up there', 'with fans'], after: ['The next day', 'she released “ME!”'], story: ME },
  'clue-seven-palm-trees': { picture: { kind: 'palms', count: 7 }, opens: ['these-were', 'seven palm trees'], where: ['a number fans tied to', 'her upcoming seventh', 'studio album'], after: ['The Lover rollout', 'began with “ME!”'], story: ME },
  'clue-showgirl-briefcase-colors': { picture: { kind: 'briefcase', label: 'T.S.' }, opens: ['this-was', 'mint-green briefcase'], where: ['a blurred album', 'from a mint-green briefcase'], after: ['Taylor revealed', 'The Life of a Showgirl cover'], story: BRIEFCASE },
  'clue-fearless-vault-scramble': { picture: { kind: 'letters', label: 'VAULT\nTRACKS' }, opens: ['these-were', 'scrambled letters'], where: ['a vault video', 'for fans to decode'], after: ['She revealed the full', 'Fearless (Taylor’s Version)', 'tracklist'], story: FEARLESS_TV },
};
