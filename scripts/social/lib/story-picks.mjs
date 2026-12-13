// The questions of a "This or that" story (docs/social/stories.md). Each names something real of both eras: a
// song of the album, or a thing the archive tells about (a test holds both to the seed). So 66 pairs of eras
// never read alike, and a script has nothing to make up.

/** Per era its songs, and its things as `[name, the words of an archive story that prove it]`. */
export const ERA_THINGS = Object.freeze({
  debut: { songs: ['Our Song', 'Teardrops on My Guitar'], things: [['the cowboy boots', 'cowboy boots'], ['the sundress', 'sundress']] },
  fearless: { songs: ['Love Story', 'You Belong with Me'], things: [['the gold fringe', 'gold fringe for the Fearless set'], ['the sparkly dress', 'sparkling silver cocktail dress']] },
  'speak-now': { songs: ['Enchanted', 'Mine'], things: [['the purple gowns', 'purple gowns'], ['the banjo', 'banjo']] },
  red: { songs: ['All Too Well', '22'], things: [['the scarf', 'the scarf'], ['the red lip', 'red lip']] },
  1989: { songs: ['Style', 'Wildest Dreams'], things: [['the seagulls', 'seagulls'], ['the squad runway', 'squad runway']] },
  reputation: { songs: ['Delicate', 'Getaway Car'], things: [['the snake bodysuit', 'snake bodysuit'], ['the black sequins', 'Black sequins']] },
  lover: { songs: ['Cruel Summer', 'Paper Rings'], things: [['the pastels', 'pastel'], ['the rainbow blazer', 'rainbow Versace blazer']] },
  folklore: { songs: ['cardigan', 'august'], things: [['the plaid coat', 'plaid coat'], ['the glowing piano', 'glowing piano']] },
  evermore: { songs: ['willow', 'gold rush'], things: [['the mustard cape', 'mustard Etro gown and cape']] },
  midnights: { songs: ['Karma', 'Bejeweled'], things: [['the friendship bracelets', 'friendship bracelet'], ['the hidden clock', 'clock hidden in the choker']] },
  ttpd: { songs: ['Fortnight', 'So High School'], things: [['the typewriters', 'typewriters'], ['the lyric dress', 'dress covered in lyrics']] },
  tloas: { songs: ['Opalite', 'The Fate of Ophelia'], things: [['the orange sequins', 'Orange sequins'], ['the bathtub', 'bathtub cover']] },
});

const ASKS = {
  songs: ['{a} or {b}?', 'One on repeat: {a} or {b}?', 'Louder in the car: {a} or {b}?', 'Last song of the night: {a} or {b}?'],
  things: ['{a} or {b}?', 'More you today: {a} or {b}?', 'You may keep one: {a} or {b}?', 'See one up close: {a} or {b}?'],
};
const capital = (text) => text.replace(/^the /, 'The ');

/** Every question for these two eras, in this order. A song only meets a song, a thing only a thing. */
export function questionsFor([first, second]) {
  const [one, two] = [ERA_THINGS[first], ERA_THINGS[second]];
  if (!one || !two) return [];
  const names = (era, kind) => (kind === 'songs' ? era.songs : era.things.map(([name]) => name));
  return Object.entries(ASKS).flatMap(([kind, asks]) => names(one, kind).flatMap((a) => names(two, kind).flatMap((b) => asks.map((ask) => capital(ask.replace('{a}', () => a).replace('{b}', () => b))))));
}
