import { describe, expect, it } from 'vitest';
import { createEngine } from './engine.mjs';
import { live, vault, type Fields } from './fixtures/stories';
import { blockedTopic } from './topics.mjs';
import { buildVocabulary } from './vocabulary.mjs';

const vocabulary = buildVocabulary(['Our Song']);
const meets = vault('meets-kloss', '2013-11-13', "Meets Karlie Kloss at the Victoria's Secret Fashion Show");
const said = (headline: string, fields: Fields = {}) => live({ headline, ...fields }).hold;

describe('stories that may not be used', () => {
  it.each([
    ['a rumour', live({ status: 'rumor' }), 'unconfirmed (status rumor)'],
    ['a live item with no status', live({ status: undefined }), 'unconfirmed (status missing)'],
    ['a live item with a status we do not know', live({ status: 'developing' }), 'unconfirmed (status developing)'],
    ['a live item with no confidence', live({ confidence: undefined }), 'unconfirmed (confidence missing)'],
    ['a live item with a confidence we do not know', live({ confidence: 'single_source' }), 'unconfirmed (confidence single_source)'],
    ['a confirmed item with a weak confidence', live({ status: 'confirmed', confidence: 'plausible' }), 'unconfirmed (confidence plausible)'],
    ['a reported item no established outlet stands behind', live({ sources: [{ name: 'A blog', url: 'https://blog.example/a' }] }), 'reported by no established outlet we can name'],
    ['a hedge in the summary', live({ summary: 'Kloss is said to have taken the seat.' }), 'unconfirmed'],
    ['a question', live({ headline: 'Is Karlie Kloss back?' }), 'unconfirmed (the headline is a question)'],
    ['an item without a headline', live({ headline: undefined }), 'no headline'],
    ['a row the redline check did not clear', live({ redlineOk: false }), 'withdrawn or not cleared'],
    ['a retracted row', live({ retractedAt: '2026-11-09' }), 'withdrawn or not cleared'],
    ['a story only a gossip outlet stands behind', live({ status: 'confirmed', sources: [{ name: 'TMZ', url: 'https://www.tmz.com/a' }] }), 'only refused outlets as sources'],
    ['a headline on a gossip outlet’s word, beside a good source', live({ headline: 'Karlie Kloss waves, Page Six says' }), 'rests on a refused outlet'],
    ['a summary on a gossip outlet’s word', live({ summary: 'TMZ reports she waved.' }), 'rests on a refused outlet'],
    ['a body on a gossip outlet’s word', live({ detail: 'According to Us Weekly, she waved.' }), 'rests on a refused outlet'],
    ['an unconfirmed vault story', vault('u', '2026-08-09', 'A dinner with Karlie Kloss', { confidence: 'plausible' }), 'unconfirmed (plausible)'],
    ['a vault story with a confidence we do not know', vault('u', '2026-08-09', 'A dinner with Karlie Kloss', { confidence: 'vibes' }), 'unconfirmed (vibes)'],
    ['a story told by another', vault('c', '2026-08-09', 'A dinner with Karlie Kloss', { coveredBy: 'x' }), 'told by another story (x)'],
  ])('holds %s', (_name, story, reason) => {
    expect(story.hold).toBe(reason);
    expect(createEngine({ archive: [meets], vocabulary }).pairsFor(story).pairs).toEqual([]);
  });

  it('lets a confirmed and a well reported item through', () => {
    expect(live().hold).toBeNull();
    expect(live({ status: 'confirmed', confidence: 'official' }).hold).toBeNull();
  });

  it.each(['She may have left', 'She appears to nod', 'She is believed to be home', 'A friend claims she left', 'She reportedly left', 'She left, sources close to her say', 'Fans believe she left', 'Reports say she left', 'It looks like she left'])('hears the hedge in "%s"', (headline) => {
    expect(said(headline)).toBe('unconfirmed');
  });

  it.each(['The castle heads to auction', 'The castle goes up for sale', 'Taylor will sing', 'Adam Sandler to host SNL', 'The film is out Dec. 25', 'Tour to start in May', 'Her film arrives Friday'])('takes "%s" for a headline that goes out of date', (headline) => {
    expect(said(headline)).toBe('the headline looks ahead, so it may be out of date');
  });
  it('reads a day that has been as news, not as a plan', () => expect(said('The castle sold on Oct. 27')).toBeNull());
});

describe('blocked topics', () => {
  it.each([
    ['A quiet dinner with Harry Styles', 'past relationship'], ['The divorce is final', 'past relationship'], ['After the breakup', 'past relationship'], ['After the break up', 'past relationship'], ['Her ex speaks', 'past relationship'],
    ['The call with Kanye West', 'feud'], ['A call from Kanye', 'feud'], ['KANYE tweets', 'feud'], ['Ye tweets', 'feud'], ['Scooter Braun speaks', 'feud'], ['The two fell out', 'feud'],
    ['A fan died at the show', 'grief or violence'], ['A shooting in Kansas City', 'grief or violence'], ['Gun violence speech', 'grief or violence'], ['The stalker returns', 'grief or violence'],
    ['The lawsuit is thrown out', 'legal dispute'], ['A man arrested at her gate', 'legal dispute'],
    ['An abortion ruling', 'health or pregnancy'], ['An endorsement before the election', 'politics'], ['A word on Charlie Kirk', 'politics'],
    ['A selfie with Prince William and Prince George', 'children'],
    ['Travis and Taylor split', 'past relationship'], ['A man was shot near the arena', 'grief or violence'], ['A bomb threat at the arena', 'grief or violence'], ['Police at her house', 'legal dispute'],
    ['A word from Bianca Censori', 'feud'], ['Expecting her first baby', 'health or pregnancy'], ['Yesterday in Yellow', null], ['Only the Young: the protest song', null], ['A nude lip', null], ['The photoshoot for the cover', null],
  ])('%s -> %s', (title, reason) => expect(blockedTopic({ title, lead: '', category: 'music' })).toBe(reason));

  const OTHER = 'an engagement that may not be hers';
  it.each([
    ['Taylor and Travis are engaged', '', null],
    ['The engagement, announced on Instagram', 'Taylor and Travis Kelce said yes in a garden.', null],
    ['Taylor and Travis marry', '', null],
    ['Selena Gomez is engaged', '', OTHER],
    ['Zendaya gets engaged', '', OTHER],
    ['Zendaya gets engaged as Travis Kelce sends flowers', '', OTHER],
    ['Zendaya and her fiancé join Taylor and Travis', '', OTHER],
    ['Engaged at last', '', OTHER],
    ['Gigi Hadid said yes to a proposal', '', OTHER],
  ])('%s %s -> %s', (title, lead, reason) => expect(blockedTopic({ title, lead, category: 'relationship' })).toBe(reason));

  it('holds a story whose body or photo names a past relationship or a feud, even in passing', () => {
    expect(vault('a', '2009-11-07', 'Hosts the show', { context: 'She joked about Taylor Lautner.' }).hold).toBe('past relationship, named in the body or a photo');
    expect(vault('a', '2009-11-07', 'Hosts the show', { context: 'Years later Scooter Braun called.' }).hold).toBe('feud, named in the body or a photo');
    expect(vault('a', '2009-11-07', 'Hosts the show', { photos: [{ url: 'https://img.example/p.jpg', credit: 'AP', caption: 'With Joe Alwyn' }] }).hold).toBe('past relationship, named in the body or a photo');
    expect(live({ detail: 'Kanye West was there.' }).hold).toBe('feud, named in the body or a photo');
  });
});
