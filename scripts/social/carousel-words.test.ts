// What may be on a carousel: its shape, its facts, and the draft gates around both.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ERAS } from '../../packages/experience/src/eras.ts';
import { buildCarousel } from './carousel/build.mjs';
import { pageFor } from './carousel/page.mjs';
import { checkCarouselDraft } from './check-drafts.mjs';
import { judgeItem } from './judge-drafts.mjs';
import { altOf, carouselFactIssues, END_LINES, END_NOTE, ERA_NAMES } from './lib/carousel-facts.mjs';
import { MAX_CAROUSEL_BYTES, validateCarouselItem } from './lib/carousel-item.mjs';
import { carouselEvidence, judgeCarousel } from './lib/carousel-judge.mjs';
import { archive, carouselItem, picture, withSlide } from './lib/carousel-test-item.ts';
import { claimsIn, isWholeSentences, namesIn, numbersIn, sentencesOf } from './lib/carousel-words.mjs';
import { loadArchive } from './links/stories.mjs';
import { contentHash, mediaUrlFor } from './lib/queue.mjs';
import { mergeParams } from './lib/strategy-params.mjs';
import { evaluateGate } from './tree-approve-gate.mjs';
import { treeReelRefusal } from './lib/reel-approval.mjs';

const issues = (item: unknown, change: (a: ReturnType<typeof archive>) => unknown = () => {}) => {
  const a = archive();
  change(a);
  return carouselFactIssues(item, a).join('\n');
};

describe('the shape', () => {
  it('accepts a sound carousel under its own file name only', () => {
    expect(validateCarouselItem(carouselItem(), { file: 'carousel-first-nights.json' })).toEqual([]);
    expect(validateCarouselItem(carouselItem(), { file: 'other.json' })).toHaveLength(1);
  });
  it.each([
    ['an id that a reel could have', { pieceId: 'first-nights' }, 'pieceId'],
    ['an unknown target', { targets: ['tiktok'] }, 'targets'],
    ['four slides', { slides: carouselItem().slides.slice(1) }, 'slides: 5 to 8'],
    ['a picture of another piece', { media: carouselItem().media.map((m) => m.replace('first', 'other')) }, 'media'],
    ['a slide without alt text', { altText: ['a', 'b', 'c', 'd', ''] }, 'altText'],
    ['sources that differ from its slides', { sources: ['vault-a'] }, 'sources'],
    ['a dated piece without an end', { timing: 'dated' }, 'expiresAt'],
    ['nothing at all in a slide', { slides: [null, null, null, null, null] }, 'slides'],
    ['a platform', { platform: 'instagram' }, 'platform'],
  ])('refuses %s', (_n, change, message) => {
    expect(validateCarouselItem(carouselItem(change)).join('\n')).toContain(message);
  });
  it('refuses pictures that together do not fit in one message to the owner', () => {
    const item = carouselItem();
    const sized = (total: number) => {
      const each = Math.floor(total / item.slides.length);
      return validateCarouselItem({ ...item, slides: item.slides.map((s, i) => ({ ...s, bytes: i === 0 ? total - each * (item.slides.length - 1) : each })) }).join();
    };
    expect(sized(MAX_CAROUSEL_BYTES)).not.toContain('all pictures together');
    expect(sized(MAX_CAROUSEL_BYTES + 1)).toContain('all pictures together');
  });
  it('signs every word and every picture', () => {
    const signed = contentHash(carouselItem({ scheduledAt: '2026-12-21T17:00:00Z' }));
    for (const change of [{ title: 'x' }, { note: 'x' }, { sha256: 'f'.repeat(64) }]) expect(contentHash({ ...withSlide(1, change), scheduledAt: '2026-12-21T17:00:00Z' })).not.toBe(signed);
  });
});

describe('the facts', () => {
  it('accepts words copied from confirmed stories', () => expect(issues(carouselItem())).toBe(''));
  it.each([
    ['another date', withSlide(1, { kicker: 'August 4, 2006' }), 'the date must read "August 2006"'],
    ['a headline of its own', withSlide(3, { title: 'The Red Tour sells out in Omaha' }), 'headline is not'],
    ['a half sentence', withSlide(1, { note: 'A crowd of roughly 60' }), 'not whole sentences'],
    ['a big number that is not in the headline', withSlide(2, { big: '1 weeks' }), 'is not a number in the headline'],
    ['the colors of another era', withSlide(3, { eraId: 'lover' }), 'belongs to the era red'],
    ['a last slide with words of its own', withSlide(4, { title: 'Buy now' }), 'the last slide'],
    ['a number on the cover that no story has', withSlide(0, { note: 'From 2006 to 2014' }), 'the number 2014'],
    ['a spelled number that no story has', carouselItem({ body: 'twelve nights i never forget' }), 'the number 12'],
    ['a name in the caption that no story has', carouselItem({ body: 'i was there with Beyoncé' }), 'the name "beyoncé"'],
    ['an alt text of its own', carouselItem({ altText: carouselItem().altText.map((t, i) => (i === 1 ? 'She was arrested at Willow Island' : t)) }), 'slide 2: the alt text must be'],
    ['an era that does not exist', withSlide(0, { eraId: 'nope' }), 'there is no era "nope"'],
    ['lowercase names that no story of the piece has', carouselItem({ body: 'travis kelce and selena gomez were both in the crowd that night' }), 'the name "selena gomez"'],
    ['a lowercase first name', carouselItem({ body: 'selena was there' }), 'the name "selena"'],
    ['an ordinal no story has', carouselItem({ body: 'her ninth night' }), 'the number 9'],
    ['a large number in words', carouselItem({ body: 'a million people' }), 'the number million'],
    ['a big claim in the caption', carouselItem({ body: 'the biggest night of all time' }), 'the caption: the claim "biggest"'],
    ['a claim on the cover that only one story makes', withSlide(0, { title: 'Three sold-out nights' }), 'the cover: the claim "sold out" is not in every one'],
    ['a claim bound for two of three stories', carouselItem({ claims: [{ word: 'first', quotes: ['A free set', 'on top'] }] }), 'one quote per story'],
    ['a claim bound to "the"', carouselItem({ claims: [{ word: 'first', quotes: ['A', 'on', 'the'] }] }), 'of three words or more'],
    ['a claim bound to quotes that do not say it', carouselItem({ claims: [{ word: 'first', quotes: ['She played ten songs', 'Eleven weeks on top', 'opens in Omaha'] }] }), 'number 1 is not'],
    ['a number beside the place of another story', carouselItem({ body: '17 songs at willow island' }), 'puts together what no single story says'],
    ['a number beside the year of another story', carouselItem({ body: 'a crowd of 60 in 2013' }), 'puts together what no single story says'],
    ...['the best night', 'the loudest crowd', 'the brightest lights', 'like no one else', 'unlike any other', 'pure history'].map((body) => ['the claim in "' + body + '"', carouselItem({ body }), 'the caption: the claim'] as const),
    ['a claim with "top" on the cover', withSlide(0, { title: 'The top of the world' }), 'the claim "top" is not in every one'],
    ['one quote too many', carouselItem({ claims: [{ word: 'first', quotes: ['A free set', 'on top', 'opens in Omaha', 'more'] }] }), 'one quote per story'],
    ['politics on the cover', withSlide(0, { title: 'Her vote in the election' }), 'the cover: '],
  ])('refuses %s', (_n, item, message) => expect(issues(item)).toContain(message));
  it('refuses a withdrawn, a held and a corrected story', () => {
    expect(issues(carouselItem(), (a) => a.splice(1, 1))).toContain('not in the archive');
    expect(issues(carouselItem(), (a) => { a[1].hold = 'unconfirmed (rumor)'; })).toContain('unconfirmed (rumor)');
    expect(issues(carouselItem(), (a) => { a[1].title = 'Fearless spends 12 weeks at No. 1'; })).toContain('headline is not');
  });
  it('refuses slides that jump back in time', () => {
    const s = carouselItem().slides;
    expect(issues(carouselItem({ slides: [s[0], s[2], s[1], s[3], s[4]] }))).toContain('oldest to the newest');
  });
  it('lets a claim pass when every story backs it, or one does for the caption', () => {
    const cover = { ...withSlide(0, { title: 'Three first nights' }) };
    expect(issues(cover)).toContain('the claim "first"');
    const tell = (a: ReturnType<typeof archive>) => { a[0].lead = 'It was her first free set. A crowd of roughly 60 heard them.'; a[1].lead = 'It opens at the top.'; };
    const bind = (last: string) => issues({ ...cover, claims: [{ word: 'first', quotes: ['her first free set', 'opens at the top', last] }] }, tell);
    expect(bind('opens in Omaha')).toBe('');
    expect(bind('opens in Dallas')).toContain('number 3 is not');
    expect(bind('opens in')).toContain('number 3 is not');
    expect(issues(carouselItem({ body: 'a sold-out night in omaha' }))).toBe('');
  });
  it('names the eras as the site does', () => expect([...ERA_NAMES]).toEqual(ERAS.map((era) => [era.id, era.name])));
  it('makes no claim in its own fixed lines', () => expect([...END_LINES, END_NOTE].flatMap(claimsIn)).toEqual([]));
  it.each([
    ["It's her 15th No. 1 album. She smiled.", "It's her 15th No."],
    ['It opened in Glendale, Ariz. Fans cried.', 'It opened in Glendale, Ariz.'],
    ['Her first U.S. Stadium show. It rained.', 'Her first U.S.'],
    ['The Chiefs vs. Broncos game.', 'The Chiefs vs.'],
    ['A dove-grey J. Mendel dress.', 'A dove-grey J.'],
    ['Out Sept. 15 at 10 p.m. ET. She sang.', 'Out Sept. 15 at 10 p.m.'],
    ['Maybe... Not tonight.', 'Maybe...'],
    ['The ME! Video premiered.', 'The ME!'],
    ['A crowd of ca. 60 came.', 'A crowd of ca.'],
  ])('does not end a sentence inside "%s"', (lead, cut) => expect(isWholeSentences(cut, lead)).toBe(false));
  it('never ends a sentence at a short form anywhere in the real archive', async () => {
    const leads = (await loadArchive(undefined)).map((s) => s.lead);
    const pieces = leads.flatMap((lead) => sentencesOf(lead).slice(0, -1));
    expect(leads.filter((l) => /\b(?:No|Nos|vs|Sept|Oct|Nov|Dec|Jan|Feb|Aug|U\.S|a\.m|p\.m|St|Jr)\. /.test(l)).length).toBeGreaterThan(40);
    expect(pieces.filter((p) => /(?:^|[\s"(])(?:No|Nos|vs|Sept|Oct|Nov|Dec|Jan|Feb|Aug|St|Jr|Co|\p{Lu}|[\p{L}.]*\.\p{L})\.["')]*$/u.test(p))).toEqual([]);
    expect(pieces.length).toBeGreaterThan(100); // and it still finds plenty
  });
  it('reads names and numbers the way fans write them', async () => {
    const real = await loadArchive(undefined);
    expect(namesIn('travis and jack antonoff at arrowhead', real)).toEqual(expect.arrayContaining(['travis', 'jack antonoff', 'arrowhead']));
    expect(namesIn('i love this red dress and the story of us', real)).toEqual([]);
    expect(numbersIn('number one for the third time, thirty million')).toEqual(['1', '3', '30', 'million']);
  });
  it('knows a whole sentence', () => {
    expect(isWholeSentences('She sang. They cried.', 'She sang. They cried. Nobody left.')).toBe(true);
    expect(isWholeSentences('She sang. Nobody left.', 'She sang. They cried. Nobody left.')).toBe(false);
  });
});

describe('the builder', () => {
  const brief = { pieceId: 'carousel-first-nights', cover: { title: 'Three nights that stayed' }, facts: [{ story: 'vault-a', note: true }, { story: 'vault-b', big: '11 weeks' }, { story: 'vault-c' }], end: { title: 'Which one were you there for?' }, body: 'i love all three', scheduledAt: '2026-12-21T17:00:00Z' };
  const render = vi.fn(async (slides: unknown[]) => slides.map((_, i) => picture(i)));
  it('makes a sound item out of story ids', async () => {
    const { item, pictures } = await buildCarousel(brief, { archive: archive(), render } as never);
    expect(validateCarouselItem(item)).toEqual([]);
    expect(pictures).toHaveLength(5);
    expect(item).not.toHaveProperty('approval');
  });
  it('draws nothing when a fact does not stand', async () => {
    render.mockClear();
    await expect(buildCarousel({ ...brief, cover: { title: 'All 99 nights' } }, { archive: archive(), render } as never)).rejects.toThrow('the number 99');
    expect(render).not.toHaveBeenCalled();
  });
  it('refuses an unknown era and derives every alt text', async () => {
    await expect(buildCarousel({ ...brief, cover: { title: 'Three nights', eraId: 'nope' } }, { archive: archive(), render } as never)).rejects.toThrow('there is no era "nope"');
    const { item } = await buildCarousel(brief, { archive: archive(), render } as never);
    expect(item.altText).toEqual(item.slides.map(altOf));
  });
  it('draws words as words, never as markup', () => {
    const html = pageFor(withSlide(0, { title: '<img src=x>' }).slides, 0);
    expect(html).not.toContain('<img');
  });
});

describe('the draft gates', () => {
  let root: string;
  const critique = { v: 1, scores: { onStrategy: 4, onVoice: 4, specific: 4, mediaEarnsItsPlace: 4, notEmbarrassed: 4 }, total: 20, rationale: 'three nights', rulesChecked: ['L001'], revision: 1 };
  const params = mergeParams({ media: { allowedKinds: ['photo', 'carousel'] } });
  const check = (item = carouselItem({ critique }), options = {}) => checkCarouselDraft({ file: 'carousel-first-nights.json', data: item }, { allQueue: [], allFailed: [], params, root, archive: archive(), ...options } as never);
  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'carousel-'));
    await mkdir(path.join(root, 'apps/web/public/social/library/carousels/carousel-first-nights'), { recursive: true });
    for (const [i, media] of carouselItem().media.entries()) await writeFile(path.join(root, 'apps/web/public', media), picture(i));
  });
  afterEach(() => rm(root, { recursive: true, force: true }));
  const file = (i: number) => path.join(root, 'apps/web/public', carouselItem().media[i]);

  it('pass a sound draft, with real pictures or with their LFS pointers', async () => {
    expect(await check()).toEqual([]);
    await writeFile(file(0), `version https://git-lfs.github.com/spec/v1\noid sha256:${carouselItem().slides[0].sha256}\nsize 14\n`);
    expect(await check()).toEqual([]);
  });
  it('refuse another picture, a missing one, and a kind that is not allowed', async () => {
    await writeFile(file(1), 'other');
    await rm(file(2));
    expect((await check()).join('\n')).toMatch(/2\.jpg is not the picture[\s\S]*3\.jpg is not in this checkout/);
    expect((await check(undefined, { params: mergeParams(null) })).join('\n')).toContain('not allowed yet');
  });
  it('refuse an alt text that is not derived from its slide', async () => {
    expect((await check(carouselItem({ critique, altText: ['x', ...carouselItem().altText.slice(1)] }))).join('\n')).toContain('slide 1: the alt text must be');
  });
  it('"No. 1" and a dash are held together while drawing, and nowhere else', () => {
    const title = 'Fearless spends 11 weeks at No. 1 — a record for the whole decade';
    const item = withSlide(1, { title, note: 'It was No. 12 - then no. 1 again' });
    const html = pageFor(item.slides, 1);
    expect(html).toContain('at No.&nbsp;1&nbsp;— a record');
    expect(html).toContain('was No.&nbsp;12&nbsp;- then no.&nbsp;1');
    expect(item.slides[1].title).toBe(title);
  });
  it('refuse a withdrawn story, a second copy, and a caption some photo already has', async () => {
    expect((await check(undefined, { archive: archive().slice(1) })).join('\n')).toContain('not in the archive');
    expect((await check(undefined, { allFailed: [{ file: 'old.json', data: carouselItem({ body: 'else' }) }] })).join('\n')).toContain('goes out once');
    expect((await check(undefined, { allPosted: [{ file: 'p.json', data: { platform: 'instagram', body: carouselItem().body } }] })).join('\n')).toContain('the caption is the same');
  });
  it('the judge gets the approved slides only, and a failed check lowers the score', async () => {
    const read = async (media: string) => picture(carouselItem().media.indexOf(media));
    await expect(carouselEvidence(withSlide(1, { sha256: 'f'.repeat(64) }), { read, sources: async () => '' } as never)).rejects.toThrow('slide 2 is not the approved picture');
    const ok = { onVoice: 5, specific: 5, formula: 5, notEmbarrassed: 5, onVoice_reason: '', specific_reason: '', formula_reason: '', notEmbarrassed_reason: '', framesReadable: true, claimsSupported: true, onScreenTextMatches: true, noSiteError: true, checks_reason: '' };
    const evidence = async () => ({ sheets: [Buffer.from('a'), Buffer.from('b')], sourceText: 'STORY vault-a:\nx\nSTORY vault-b:\nx\nSTORY vault-c:\nx' });
    const ask = (data: object) => judgeCarousel(carouselItem(), { evidence, claude: vi.fn(async () => ({ status: 'ok', data })) } as never) as Promise<{ status: string; scores: Record<string, number> }>;
    expect((await ask(ok)).scores.specific).toBe(5);
    expect((await ask({ ...ok, claimsSupported: false })).scores.specific).toBe(1);
    const judged = await judgeItem(carouselItem({ critique }), { carouselJudge: () => ask(ok) } as never);
    expect(judged.outcome.status).toBe('ok');
  });
  it('a claim belongs only on a reel or a carousel, whatever kind the piece is', () => {
    const q = 'social/queue/x.json';
    const gate = (item: object) => evaluateGate({ actor: 'x', pr: {}, commitAuthors: [], changes: [{ path: q, status: 'A', mode: '100644', size: 10 }], drafts: { [q]: item } } as never).problems.join('\n');
    expect(gate({ mediaKind: 'photo', claims: [] })).toContain('belongs only on a reel or a carousel');
    expect(gate({ mediaKind: 'photo' })).not.toContain('belongs only on a reel or a carousel');
  });
  it('the first carousels are the owner\'s, and its slides come from the LFS host', () => {
    const q = 'social/queue/carousel-first-nights.json';
    const result = evaluateGate({ actor: 'x', pr: {}, commitAuthors: [], changes: [{ path: q, status: 'A', mode: '100644', size: 10 }], drafts: { [q]: carouselItem() } } as never);
    expect(result.problems.join('\n')).not.toContain('a carousel is not approved');
    expect(treeReelRefusal({ kind: 'carousel', posted: [], key: 'k', judgeKey: 'j' } as never)).toEqual({ wait: true, reason: expect.stringContaining('he approves the first 3 carousels') });
    expect(mediaUrlFor(carouselItem().media[0])).toContain('media.githubusercontent.com');
  });
});

it('the last slide of a carousel asks the reader nothing', () => expect(END_LINES.filter((line) => line.includes('?'))).toEqual([]));
