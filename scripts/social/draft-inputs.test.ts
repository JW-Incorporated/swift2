// Bots v2 W8: the deterministic pre-compute Tree's daily run reads instead of searching.
import { describe, expect, it } from 'vitest';
import { BACKLOG_SKIP_AT, activeRules, beatSubject, buildDraftInputs, filledBeats, hiddenCluesFacts, parseCalendarBeats, parsePhotoHints, parseRedraftNotes, parseScheduledEvents, recentRejections, summarizeInputs, uncoveredEvents } from './lib/draft-inputs.mjs';
import { LIVE_NEWS_MAX, liveNewsStories } from './lib/live-news.mjs';
import { assignBeatPhotos, buildPhotoLedger, eraAvailability, eraTagsOf, photoIdOf } from './lib/photo-ledger.mjs';

const photo = (id: string, tags: string[] = ['eras-tour'], credit = 'Real Person (CC BY 2.0)') => ({
  id, mediaPath: `/social/library/photos/${id}.jpg`, credit, source: `https://example.com/${id}`, alt: `alt ${id}`, tags,
});
const LIB = [
  photo('a-red-1', ['red', 'eras-tour']), photo('a-red-2', ['red', 'eras-tour']), photo('b-fan-1', ['fan-photo', 'eras-tour']),
  photo('b-fan-2', ['fan-photo', 'eras-tour'], 'u/unknown via r/TaylorSwiftPictures'), photo('c-lover-1', ['lover', 'eras-tour']),
];
const item = (platform: string, photoId: string, campaign: string, scheduledAt = '2026-10-01T23:00:00Z') => ({ platform, photoId, campaign, scheduledAt, body: 'b', why: 'w' });
const entry = (ref: string, data: Record<string, unknown>) => ({ ref, data });

describe('photo ledger', () => {
  it('treats posted, queued and open-PR photos as ineligible and reports where each is held', () => {
    const ledger = buildPhotoLedger(LIB, { posted: [entry('p', item('x', 'a-red-1', 'c1'))], queue: [entry('q', item('x', 'b-fan-1', 'c2'))], openDrafts: [entry('PR #1', item('x', 'c-lover-1', 'c3'))] });
    expect(ledger.eligible.map((e: { id: string }) => e.id)).toEqual(['a-red-2', 'b-fan-2']);
    expect(ledger.used.get('c-lover-1')).toEqual([{ kind: 'open-pr', ref: 'PR #1' }]);
  });

  it('identifies a used photo by its media path when photoId is absent', () => {
    expect(photoIdOf({ media: ['/social/library/photos/a-red-2.jpg'] }, LIB)).toBe('a-red-2');
    expect(photoIdOf({}, LIB)).toBeNull();
  });

  it('drops photos Instagram cannot accept when told which ids are usable, and counts them', () => {
    const ledger = buildPhotoLedger(LIB, {}, { igUsable: new Set(['a-red-1', 'b-fan-1']) });
    expect(ledger.eligible.map((e: { id: string }) => e.id)).toEqual(['a-red-1', 'b-fan-1']);
    expect(ledger.igBlockedUnused).toBe(3);
  });

  // #7275: `used` matches by id and media path, so a SECOND shot of an already
  // posted frame reaches the model as a fresh pick and check-drafts then rejects
  // it by fingerprint (#5990). draft-photo-offer.mjs finds those ids; the ledger
  // drops them, and never counts one as an aspect-ratio problem.
  it('drops photos that are the same picture as an already posted image, original and variant together', () => {
    const lib = [...LIB, { ...photo('a-red-1-ig45'), variantOf: 'a-red-1' }];
    const byVariant = buildPhotoLedger(lib, {}, { samePictureAsPosted: new Set(['a-red-1-ig45']) });
    expect(byVariant.eligible.map((e: { id: string }) => e.id)).not.toContain('a-red-1');
    expect(byVariant.eligible.map((e: { id: string }) => e.id)).not.toContain('a-red-1-ig45');
    const byOriginal = buildPhotoLedger(lib, {}, { samePictureAsPosted: new Set(['a-red-1']) });
    expect(byOriginal.eligible.map((e: { id: string }) => e.id)).not.toContain('a-red-1-ig45');
    expect(byOriginal.samePictureDropped).toEqual(['a-red-1']);
    expect(byOriginal.igBlockedUnused).toBe(0);
    expect(buildPhotoLedger(lib).samePictureDropped).toEqual([]);
  });

  it('hands every beat a DISTINCT photo: the calendar hint, then untagged-by-era; a missing credit never ranks a photo down', () => {
    const ledger = buildPhotoLedger(LIB);
    const out = assignBeatPhotos([{ date: 'd1' }, { date: 'd2', hintId: 'a-red-2' }, { date: 'd3' }], ledger);
    const ids = out.map((o: { photo: { photoId: string } | null }) => o.photo?.photoId);
    expect(new Set(ids).size).toBe(3);
    expect(ids[0]).toBe('b-fan-1'); // no era tag
    expect(ids[1]).toBe('a-red-2'); // the calendar hint wins its beat
    expect(out[1].fromCalendar).toBe(true);
    expect(ids[2]).toBe('b-fan-2'); // uncredited (owner rule 2026-10-01) is eligible and no longer last
  });

  it('gives a beat photo: null (never a repeat) once the pool is spent, and omits mediaCredit for an unknown uploader', () => {
    const ledger = buildPhotoLedger(LIB.slice(3, 4));
    const [first, second] = assignBeatPhotos([{ date: 'd1' }, { date: 'd2' }], ledger);
    expect(first.photo.photoId).toBe('b-fan-2');
    expect(first.photo).not.toHaveProperty('mediaCredit');
    expect(assignBeatPhotos([{ date: 'd1' }], buildPhotoLedger(LIB.slice(0, 1))).at(0).photo.mediaCredit).toBe('Real Person (CC BY 2.0)');
    expect(second.photo).toBeNull();
  });

  // #7245: mediaEarnsItsPlace averaged 3.33/24 because photos were picked by era
  // and aspect ratio alone. A beat that names something a photo's own altText is
  // about now takes that photo; every other beat keeps today's order exactly.
  describe('a beat subject that matches a photo altText', () => {
    const described = (id: string, alt: string, tags: string[]) => ({ ...photo(id, [...tags, 'eras-tour']), alt });
    const DESC_LIB = [
      described('a-plain-1', 'Taylor Swift on the Eras Tour stage under blue lighting.', ['midnights']),
      described('b-lover-1', 'Taylor Swift performing the Lover set of the Eras Tour in Minneapolis.', ['lover']),
      described('c-crowd-1', 'Taylor Swift waving to the crowd on the Eras Tour stage.', ['midnights']),
      described('d-guitar-1', 'Taylor Swift playing a twelve-string guitar on the Eras Tour stage.', ['fearless']),
      described('e-shoot-1', 'A black-and-white portrait from the folklore album photo shoot.', ['folklore', 'fan-photo']),
    ];
    const LOVER_BEAT = '🧪 VARIANT 1 `16:00Z` · the Lover set, pastel and all\n- **23:00Z** what the Lover era still means';

    it('picks the altText match over the era/id pick', () => {
      const ledger = buildPhotoLedger(DESC_LIB);
      expect(assignBeatPhotos([{ date: 'd1', subject: LOVER_BEAT }], ledger).at(0).photo.photoId).toBe('b-lover-1');
      // The same pool with no subject gives today's pick, untouched.
      expect(assignBeatPhotos([{ date: 'd1' }], ledger).at(0).photo.photoId).toBe('a-plain-1');
    });

    it('leaves the era and id order untouched when nothing about the beat matches a photo', () => {
      const ledger = buildPhotoLedger(DESC_LIB);
      const unchanged = (subject: string) => expect(assignBeatPhotos([{ date: 'd1', subject }], ledger).at(0).photo.photoId).toBe('a-plain-1');
      unchanged('📰 NEWS RESERVE #2 (week of 12-07) · draft-ahead REQUIRED');
      // Prose and operational words are not subject words, however many a photo happens to share.
      unchanged('The first beat, before the others — what that stage would mean, waving to the crowd');
      // "eras" is in nearly every altText, so it cannot say which photo fits.
      unchanged('The Eras Tour, as it was');
      // Provenance words ("photo", "site", "press") say where a photo came from, not what it shows.
      unchanged('A photo thread for the site, with the press release');
    });

    it('never reaches an ineligible photo, however well its altText matches', () => {
      const held = buildPhotoLedger(DESC_LIB, { openDrafts: [entry('PR #1', item('instagram', 'b-lover-1', 'c1'))] });
      expect(assignBeatPhotos([{ date: 'd1', subject: LOVER_BEAT }], held).at(0).photo.photoId).toBe('a-plain-1');
      const posted = buildPhotoLedger(DESC_LIB, { posted: [entry('p', item('x', 'b-lover-1', 'c1'))] });
      expect(assignBeatPhotos([{ date: 'd1', subject: LOVER_BEAT }], posted).at(0).photo.photoId).toBe('a-plain-1');
      const igOnly = buildPhotoLedger(DESC_LIB, {}, { igUsable: new Set(['a-plain-1', 'c-crowd-1', 'd-guitar-1', 'e-shoot-1']) });
      expect(assignBeatPhotos([{ date: 'd1', subject: LOVER_BEAT }], igOnly).at(0).photo.photoId).toBe('a-plain-1');
    });

    it('still gives each beat a distinct photo, and the calendar hint still wins its own beat', () => {
      const ledger = buildPhotoLedger(DESC_LIB);
      const out = assignBeatPhotos([{ date: 'd1', subject: LOVER_BEAT }, { date: 'd2', subject: LOVER_BEAT }, { date: 'd3', subject: LOVER_BEAT, hintId: 'd-guitar-1' }], ledger);
      const ids = out.map((o: { photo: { photoId: string } | null }) => o.photo?.photoId);
      expect(ids[0]).toBe('b-lover-1');
      expect(new Set(ids).size).toBe(3);
      expect(ids[2]).toBe('d-guitar-1');
      expect(out[2].fromCalendar).toBe(true);
    });

    it('hands buildDraftInputs the beat heading and section text as the subject', () => {
      expect(beatSubject({ heading: '2026-12-08 (Tue) — 🎚️ December Mood beat', text: '- **23:00Z** the evermore set' })).toBe('🎚️ December Mood beat\n- **23:00Z** the evermore set');
      expect(beatSubject({ heading: null, text: null })).toBeNull();
      const md = CALENDAR.replace('## 2026-10-02 (Fri) — The Decode', '## 2026-10-02 (Fri) — The Lover set, pastel and all');
      // Today's beat is already drafted, so the Lover beat draws first — the altText match, not the id sort.
      const openDrafts = [entry('PR #1 a', item('instagram', 'e-shoot-1', 'c1')), entry('PR #1 b', item('x', 'e-shoot-1', 'c1'))];
      const inputs = buildDraftInputs({
        now: '2026-10-01T11:00:00Z', library: DESC_LIB, calendarMd: md, lessonsMd: '', posted: [], queue: [], openDrafts, closedPrs: [], intents: [], intakeIssues: [],
      });
      expect(inputs.beats[0].needsDraft).toBe(false);
      expect(inputs.beats[1].photo.photoId).toBe('b-lover-1');
    });
  });

  it('reports era availability, exhausted eras and the next pick per era', () => {
    const ledger = buildPhotoLedger(LIB, { posted: [entry('p', item('x', 'c-lover-1', 'c1'))] });
    const eras = eraAvailability(LIB, ledger);
    expect(eras.lover).toMatchObject({ total: 1, unused: 0, exhausted: true, next: null });
    expect(eras.red).toMatchObject({ total: 2, unused: 2, exhausted: false });
    expect(eras.red.next.photoId).toBe('a-red-1');
    expect(eraAvailability(LIB, ledger, ['a-red-1']).red.next.photoId).toBe('a-red-2');
    expect(eraTagsOf(LIB[2])).toEqual([]);
  });

  // #7111: the official-video stills imported under the 2026-10-07 "frames yes"
  // decision carry credit "Taylor Swift (official video)" + a youtube.com watch
  // URL, which is exactly what check-drafts.mjs's VIDEO_THUMBNAIL_CREDIT_RE
  // hard-fails. They were valid, never-used entries, so the pool ranked them
  // first and every Showgirl beat drew a photo the gate then refused.
  const still = (id: string, era: string) => ({
    id,
    mediaPath: `/social/library/photos/${id}.jpg`,
    credit: 'Taylor Swift (official video)',
    source: `https://www.youtube.com/watch?v=${id}`,
    alt: `alt ${id}`,
    tags: ['official-video', era],
  });

  it('never offers a library entry check-drafts would refuse as a rehosted video thumbnail', () => {
    const lib = [...LIB, still('official-video-aaa-maxres1', 'red'), still('official-video-bbb-maxres2', 'red')];
    const ledger = buildPhotoLedger(lib);
    expect(ledger.eligible.map((e: { id: string }) => e.id)).toEqual(LIB.map((e) => e.id));
    expect(ledger.total).toBe(LIB.length);
    // Not merely ranked last: a themed beat for an era that HAS stills still picks a real photo.
    expect(eraAvailability(lib, ledger).red.next.photoId).toBe('a-red-1');
    expect(assignBeatPhotos([{ date: 'd1', hintId: 'official-video-aaa-maxres1' }], ledger).at(0).photo.photoId).not.toMatch(/^official-video-/);
  });

  it('reports an era whose whole inventory is unshippable stills as exhausted, so the beat defers', () => {
    const showgirl = [still('official-video-ccc-maxres1', 'the-life-of-a-showgirl'), still('official-video-ccc-maxres2', 'the-life-of-a-showgirl')];
    const lib = [...LIB, ...showgirl];
    const eras = eraAvailability(lib, buildPhotoLedger(lib));
    // The era key is still listed (a themed beat reads `exhausted`, not `undefined`), and `total` counts only shippable photos.
    expect(eras['the-life-of-a-showgirl']).toEqual({ total: 0, unused: 0, exhausted: true, next: null });
  });

  it('still attributes a stills entry that HAS been used, so nothing is double-counted', () => {
    const lib = [...LIB, still('official-video-ddd-maxres1', 'red')];
    const ledger = buildPhotoLedger(lib, { posted: [entry('p', item('x', 'official-video-ddd-maxres1', 'c1'))] });
    expect(ledger.used.get('official-video-ddd-maxres1')).toEqual([{ kind: 'posted', ref: 'p' }]);
    expect(ledger.byId.get('official-video-ddd-maxres1')).toBeDefined();
  });
});

const CALENDAR = `# Social calendar

## 🟢 THE CHANGE
text
### Photo assignment
| Day | IG tile |
|---|---|
| 10-01 | \`b-fan-2\` | u/unknown |
| 10-02 | \`a-red-2\` | named |

## 2026-10-01 (Thu) — Blank Spaces timeline
- **23:00Z** the beat

## 2026-10-02 (Fri) — The Decode
- **23:00Z** the next beat

## Ledger
- not a day
`;

describe('calendar parsing', () => {
  it('extracts exactly the requested day sections, stopping at the next heading', () => {
    const [one, two, three] = parseCalendarBeats(CALENDAR, ['2026-10-01', '2026-10-02', '2026-10-09']);
    expect(one.heading).toBe('2026-10-01 (Thu) — Blank Spaces timeline');
    expect(one.text).toBe('- **23:00Z** the beat');
    expect(two.text).toBe('- **23:00Z** the next beat'); // the "## Ledger" heading ends it
    expect(three).toEqual({ date: '2026-10-09', heading: null, text: null });
  });

  it('reads the photo-assignment table as hints keyed by MM-DD', () => {
    expect([...parsePhotoHints(CALENDAR)]).toEqual([['10-01', 'b-fan-2'], ['10-02', 'a-red-2']]);
  });

  it('groups what already covers a day by campaign with its platforms', () => {
    const items = [entry('PR #1 a', item('instagram', 'a-red-1', 'c1')), entry('PR #1 b', item('x', 'a-red-1', 'c1')), entry('q', item('x', 'b-fan-1', 'c2', '2026-10-02T23:00:00Z'))];
    expect(filledBeats(items, '2026-10-01')).toEqual([{ campaign: 'c1', platforms: ['instagram', 'x'], where: 'PR #1 a' }]);
  });
});

describe('rules, rejections and events', () => {
  it('lists active rules only, with their operative text', () => {
    const md = '### L001 — Never re-use\n\n- **Status:** active\n- **First seen:** 2026-09-21 (PR #1)\n- **Times fired:** 2\n- **Last fired:** 2026-09-22 (PR #2)\n- **Evidence:** [x](u)\n- **Codify:** —\n\n**You said:** "no"\n\n**So I:** do the thing\n';
    expect(activeRules(md)).toEqual([{ id: 'L001', title: 'Never re-use', rule: 'do the thing', timesFired: 2 }]);
  });

  it('keeps reject: reasons from the last 14 days and ignores retired: closes and silent ones', () => {
    const now = Date.parse('2026-10-01T11:00:00Z');
    const prs = [
      { number: 1, closedAt: '2026-09-29T00:00:00Z', comments: [{ body: 'reject: a.json — repeat photos' }, { body: 'nice' }] },
      { number: 2, closedAt: '2026-09-29T00:00:00Z', comments: [{ body: 'retired: open 111h with no founder approval stamp' }] },
      { number: 3, closedAt: '2026-08-01T00:00:00Z', comments: [{ body: 'reject: old' }] },
    ];
    expect(recentRejections(prs, now)).toEqual([{ pr: 1, closedAt: '2026-09-29T00:00:00Z', reasons: ['reject: a.json — repeat photos'] }]);
  });

  it('reports only intake events from the last 48h that no social item covers', () => {
    const now = Date.parse('2026-10-01T11:00:00Z');
    const issues = [
      { number: 10, title: "intake: Taylor Swift's 'Patient Zero' video premieres", createdAt: '2026-09-30T20:00:00Z' },
      { number: 11, title: 'intake: Dior designer confirmed for the wedding dress', createdAt: '2026-09-30T20:00:00Z' },
      { number: 12, title: "intake: Old news about 'Opalite'", createdAt: '2026-09-20T20:00:00Z' },
      { number: 13, title: 'codify: L001', createdAt: '2026-09-30T20:00:00Z' },
    ];
    const social = [entry('p', { body: "the 'Patient Zero' video is here", campaign: 'c', why: 'w' })];
    const out = uncoveredEvents(issues, social, now);
    expect(out.considered).toBe(2);
    expect(out.uncovered.map((e: { number: number }) => e.number)).toEqual([11]);
  });
});

describe('buildDraftInputs', () => {
  const base = {
    now: '2026-10-01T11:00:00Z', library: LIB, calendarMd: CALENDAR, lessonsMd: '', posted: [], queue: [], openDrafts: [], closedPrs: [], intents: [], intakeIssues: [],
  };

  it('assigns each unfilled beat its own never-used photo and leaves a filled beat alone', () => {
    const openDrafts = [entry('PR #1 a', item('instagram', 'a-red-1', 'c1')), entry('PR #1 b', item('x', 'a-red-1', 'c1'))];
    const inputs = buildDraftInputs({ ...base, openDrafts });
    expect(inputs.beats[0]).toMatchObject({ date: '2026-10-01', needsDraft: false, photo: null });
    expect(inputs.beats[1]).toMatchObject({ date: '2026-10-02', needsDraft: true });
    expect(inputs.beats[1].photo.photoId).not.toBe('a-red-1'); // the open-PR draft's photo is spent
    expect(inputs.photos.heldInOpenPrs).toEqual(['a-red-1']);
  });

  // #7433: a news extra is moved out of `filled`, never dropped — the planned
  // beat still needs a draft, and the event drafter can see the news slot is taken.
  const newsItem = (platform: string, campaign: string) => ({ ...item(platform, 'a-red-1', campaign), extraSlot: 'news' });

  it('lists a news pair in newsExtras beside a planned pair in filled, with needsDraft false', () => {
    const openDrafts = [
      entry('PR #1 a', item('instagram', 'a-red-1', 'c1')),
      entry('PR #1 b', item('x', 'a-red-1', 'c1')),
      entry('PR #2 a', newsItem('instagram', 'heartbeat:event-news:n1')),
      entry('PR #2 b', newsItem('x', 'heartbeat:event-news:n1')),
    ];
    const day = buildDraftInputs({ ...base, openDrafts }).beats[0];
    expect(day.filled).toEqual([{ campaign: 'c1', platforms: ['instagram', 'x'], where: 'PR #1 a' }]);
    expect(day.newsExtras).toEqual([{ campaign: 'heartbeat:event-news:n1', platforms: ['instagram', 'x'], where: 'PR #2 a' }]);
    expect(day.needsDraft).toBe(false);
  });

  it('a day with only a news pair has empty filled and still needsDraft; an empty day has newsExtras []', () => {
    const queue = [entry('q1', newsItem('instagram', 'heartbeat:event-news:n1')), entry('q2', newsItem('x', 'heartbeat:event-news:n1'))];
    const inputs = buildDraftInputs({ ...base, queue });
    expect(inputs.beats[0].filled).toEqual([]);
    expect(inputs.beats[0].newsExtras).toHaveLength(1);
    expect(inputs.beats[0].needsDraft).toBe(true);
    expect(inputs.beats[1].newsExtras).toEqual([]);
  });

  it('reserves a spare photo for an event draft, distinct from every beat', () => {
    const inputs = buildDraftInputs(base);
    const beatIds = inputs.beats.map((b: { photo: { photoId: string } | null }) => b.photo?.photoId);
    expect(inputs.eventPhoto).not.toBeNull();
    expect(beatIds).not.toContain(inputs.eventPhoto.photoId);
  });

  it('tells the model to skip calendar drafting at the backlog threshold, counting open-PR drafts', () => {
    const many = Array.from({ length: BACKLOG_SKIP_AT }, (_, i) => entry(`PR #${i}`, item('x', 'a-red-1', `c${i}`)));
    expect(buildDraftInputs({ ...base, openDrafts: many }).backlog).toMatchObject({ heldItems: BACKLOG_SKIP_AT, skipCalendarDrafting: true });
    expect(buildDraftInputs(base).backlog.skipCalendarDrafting).toBe(false);
  });

  it('marks a day with no calendar entry as nothing to draft, never an invented slot', () => {
    const inputs = buildDraftInputs({ ...base, now: '2026-10-08T11:00:00Z' });
    expect(inputs.beats.map((b: { needsDraft: boolean }) => b.needsDraft)).toEqual([false, false]);
  });

  it('summarises itself in a few lines, naming a beat with no photo left', () => {
    const inputs = buildDraftInputs({ ...base, library: [], warnings: ['x was unreadable'] });
    const out = summarizeInputs(inputs);
    expect(out).toContain('NO never-used photo left');
    expect(out).toContain('! x was unreadable');
  });

  it('hands the model a re-draft request left in the calendar, whichever day section it sits in', () => {
    const calendarMd = `${CALENDAR}\n> RE-DRAFT ask #4675 by 2026-10-03: the 09-23 Mood pair and the 09-24 timeline\n`;
    const inputs = buildDraftInputs({ ...base, calendarMd });
    expect(inputs.redrafts).toEqual([{ ask: 4675, by: '2026-10-03', items: 'the 09-23 Mood pair and the 09-24 timeline', alreadyDrafted: false }]);
    expect(summarizeInputs(inputs)).toContain('re-draft ask #4675 by 2026-10-03');
  });

  it('hands over the LATEST new-on-site feed (by file date) and keeps it out of the open-intent list', () => {
    const feed = (date: string, ids: string[]) => ({
      file: `new-on-site-${date}.json`,
      data: { kind: 'new-on-site', moments: ids.map((id) => ({ id, title: id, significance: 'notable', deepLink: `https://longlivets.com/?item=${id}`, mediaKind: 'photo', media: 'https://x.test/a.jpg' })) },
    });
    const intents = [feed('2026-10-14', ['old-a']), feed('2026-10-15', ['new-a', 'new-b']), { file: 'new-on-site-notes.json', data: { moments: [{ id: 'bogus' }] } }];
    const inputs = buildDraftInputs({ ...base, intents });
    expect(inputs.newOnSite).toMatchObject({ file: 'new-on-site-2026-10-15.json', date: '2026-10-15', count: 2 });
    expect(inputs.newOnSite.moments.map((m: { id: string }) => m.id)).toEqual(['new-a', 'new-b']);
    expect(inputs.newOnSite.moments.map((m: { storyLink: string | null }) => m.storyLink)).toEqual([null, null]);
    expect(inputs.inbox).toEqual([]);
    expect(summarizeInputs(inputs)).toContain('new on site (2026-10-15): 2 moment(s)');
    expect(buildDraftInputs(base).newOnSite).toBeNull();
  });

  it("hands each new-on-site row's story page to the drafter, the link a post about it uses", () => {
    const row = { id: 'vault-1989-a', title: 'A', significance: 'notable', slug: 'a-story', deepLink: 'https://longlivets.com/?item=a-story', storyLink: 'https://www.longlivets.com/story/a-story', mediaKind: 'photo', media: 'https://x.test/a.jpg' };
    const inputs = buildDraftInputs({ ...base, intents: [{ file: 'new-on-site-2026-12-18.json', data: { kind: 'new-on-site', moments: [row] } }] });
    expect(inputs.newOnSite.moments[0]).toEqual({ id: 'vault-1989-a', title: 'A', significance: 'notable', storyLink: 'https://www.longlivets.com/story/a-story', deepLink: 'https://longlivets.com/?item=a-story', mediaKind: 'photo' });
  });
});

// Issue #6505: the Decode thread-hero `behind-the-data` beat deferred because the draft
// job could not count lens membership without a built content-vault. The count now comes
// off the seed — and must still be OMITTED, never guessed, when that seed cannot be read.
describe('hidden-clues lens count', () => {
  const base = {
    now: '2026-10-01T11:00:00Z', library: LIB, calendarMd: CALENDAR, lessonsMd: '', posted: [], queue: [], openDrafts: [], closedPrs: [], intents: [], intakeIssues: [],
  };

  it('matches a direct count of live lens members in the seed, and lists its source file', async () => {
    const { CLUE_PAIRS } = await import('../../supabase/seed/lenses/clue-pairs.mjs');
    const facts = hiddenCluesFacts(CLUE_PAIRS);
    expect(facts.clues).toBe(CLUE_PAIRS.length); // every seeded pair is live — DecodeThread filters none
    expect(facts.confirmed + facts.theory).toBe(CLUE_PAIRS.length);
    expect(facts.confirmed).toBe(CLUE_PAIRS.filter((c: { confirmed?: boolean }) => c.confirmed === true).length);
    expect(facts.sources).toEqual(['supabase/seed/lenses/clue-pairs.mjs']);
    expect(facts.earliestPlant).toBe(CLUE_PAIRS.map((c: { plant: { date: string } }) => c.plant.date).sort()[0]);
    expect(buildDraftInputs({ ...base, cluePairs: CLUE_PAIRS }).lenses['hidden-clues'].clues).toBe(CLUE_PAIRS.length);
  });

  it('counts eras, the densest era and the longest plant→payoff gap off the same rows', () => {
    const pair = (id: string, plant: string, payoff: string, eraId: string, confirmed = true) => ({
      id, title: `t ${id}`, plant: { date: plant, eraId }, payoff: { date: payoff, eraId }, confirmed,
    });
    const facts = hiddenCluesFacts([
      pair('a', '2018-01-01', '2019-01-01', 'reputation'),
      pair('b', '2019-01-01', '2024-07-01', 'lover', false),
      pair('c', '2019-06-01', '2020-01-01', 'lover'),
    ]);
    expect(facts).toMatchObject({
      lens: 'hidden-clues', clues: 3, confirmed: 2, theory: 1, erasWithClues: 2,
      earliestPlant: '2018-01-01', latestPayoff: '2024-07-01',
      densestEra: { eraId: 'lover', clues: 2 }, longestGap: { id: 'b', years: 5 },
    });
  });

  it('omits the count entirely when the seed is unread, and says so in the summary', () => {
    expect(hiddenCluesFacts(null)).toBeNull();
    expect(hiddenCluesFacts([])).toBeNull();
    const inputs = buildDraftInputs(base);
    expect('lenses' in inputs).toBe(false);
    expect(summarizeInputs(inputs)).toContain('hidden-clues lens: not counted (seed unread)');
  });
});

describe('re-draft notes', () => {
  const md = ['## 2026-10-02 (Fri) — x', '- **RE-DRAFT ask #11 by 2026-10-05: Mood pair**', 'RE-DRAFT ask #12 by 2026-09-30: stale one', 'RE-DRAFT ask 13: no deadline', 'prose about a re-draft ask #14 by 2026-10-05: mid-line'].join('\n');

  it('reads the fixed one-line syntax and drops past-deadline and malformed lines', () => {
    expect(parseRedraftNotes(md, '2026-10-01')).toEqual([{ ask: 11, by: '2026-10-05', items: 'Mood pair', alreadyDrafted: false }]);
    expect(parseRedraftNotes(undefined, '2026-10-01')).toEqual([]);
  });

  it('marks a request drafted once an item names its ask in why', () => {
    const social = [entry('q', { why: 'Re-draft for ask #11 (Mood).' }), entry('r', { why: 'ask #110 is another' })];
    expect(parseRedraftNotes(md, '2026-10-01', social)[0].alreadyDrafted).toBe(true);
    expect(parseRedraftNotes(md, '2026-10-01', [entry('r', { why: 'ask #110 is another' })])[0].alreadyDrafted).toBe(false);
  });
});

// Issue #7012: a pre-announced event is surfaced by `uncoveredEvents` only while its
// ANNOUNCEMENT intake issue is inside the 48h window, so Taylor's 2026-11-18 CMA Awards
// performance (sourced by intake #6840, filed 2026-11-13) left `events.uncovered[]` empty
// on the day it happened; the 11-19 news reserve shipped its fallback and the performance
// posted on 11-21, three days late.
describe('scheduled events pre-announced in the calendar', () => {
  const CMA = 'SCHEDULED EVENT 2026-11-18 #6840: Taylor performs at the 60th CMA Awards, live on ABC';
  const md = [
    '## 2026-11-18 (Wed) — pre-show',
    `- **${CMA}**`,
    'SCHEDULED EVENT 2026-12-13 #6900: a future booking',
    'SCHEDULED EVENT 2026-11-18: no intake issue',
    'prose about a SCHEDULED EVENT 2026-11-18 #6840: mid-line',
  ].join('\n');

  it('reads the fixed one-line syntax and drops lines with no sourcing intake issue', () => {
    expect(parseScheduledEvents(md)).toEqual([
      { date: '2026-11-18', intake: 6840, headline: 'Taylor performs at the 60th CMA Awards, live on ABC' },
      { date: '2026-12-13', intake: 6900, headline: 'a future booking' },
    ]);
    expect(parseScheduledEvents(undefined)).toEqual([]);
  });

  it('surfaces an event on the day it happens even though its intake issue is days old', () => {
    const now = Date.parse('2026-11-18T11:00:00Z');
    const scheduled = parseScheduledEvents(md);
    const out = uncoveredEvents([], [], now, { scheduled });
    expect(out.uncovered).toEqual([
      {
        number: 6840,
        headline: 'Taylor performs at the 60th CMA Awards, live on ABC',
        createdAt: '2026-11-18T00:00:00Z',
        source: 'calendar-scheduled',
        scheduledFor: '2026-11-18',
        covered: false,
      },
    ]);
    expect(out.considered).toBe(1);
  });

  it('never surfaces a future-dated booking, and lets a passed one fall out after the window', () => {
    const scheduled = parseScheduledEvents(md);
    expect(uncoveredEvents([], [], Date.parse('2026-11-17T23:00:00Z'), { scheduled }).uncovered).toEqual([]);
    expect(uncoveredEvents([], [], Date.parse('2026-11-19T11:00:00Z'), { scheduled }).uncovered.map((e: { number: number }) => e.number)).toEqual([6840]);
    expect(uncoveredEvents([], [], Date.parse('2026-11-22T11:00:00Z'), { scheduled }).uncovered).toEqual([]);
  });

  it('drops a scheduled event a posted item already covers, and sorts the rest ahead of fresh intake', () => {
    const now = Date.parse('2026-11-18T11:00:00Z');
    const scheduled = parseScheduledEvents(md);
    const social = [entry('p', { body: 'Taylor performs at the 60th CMA Awards tonight', campaign: 'news', why: 'w' })];
    expect(uncoveredEvents([], social, now, { scheduled }).uncovered).toEqual([]);

    const issues = [{ number: 7001, title: 'intake: Dior designer confirmed for the wedding dress', createdAt: '2026-11-18T09:00:00Z' }];
    expect(uncoveredEvents(issues, [], now, { scheduled }).uncovered.map((e: { number: number }) => e.number)).toEqual([6840, 7001]);
  });

  it('lists it once when the booking issue is itself inside the window', () => {
    const now = Date.parse('2026-11-18T11:00:00Z');
    const issues = [{ number: 6840, title: 'intake: Taylor Swift to perform at the CMAs', createdAt: '2026-11-17T20:00:00Z' }];
    const out = uncoveredEvents(issues, [], now, { scheduled: parseScheduledEvents(md) });
    expect(out.uncovered.map((e: { number: number }) => e.number)).toEqual([6840]);
    expect(out.considered).toBe(1);
  });

  it('reaches the model through buildDraftInputs and names itself in the summary', () => {
    const inputs = buildDraftInputs({
      now: '2026-11-18T11:00:00Z', library: LIB, calendarMd: md, lessonsMd: '', posted: [], queue: [], openDrafts: [], closedPrs: [], intents: [], intakeIssues: [],
    });
    expect(inputs.events.uncovered.map((e: { number: number }) => e.number)).toEqual([6840]);
    expect(summarizeInputs(inputs)).toContain('scheduled event 2026-11-18 (intake #6840), nothing covers it:');
  });
});

// Issue #7377: a launch:news-surface beat has to link ONE real live story.
describe('live news stories', () => {
  const base = {
    now: '2026-10-01T11:00:00Z', library: LIB, calendarMd: CALENDAR, lessonsMd: '', posted: [], queue: [], openDrafts: [], closedPrs: [], intents: [], intakeIssues: [],
  };
  const row = (id: string, headline: string, observedOn: string, storyId?: string) => ({ id, headline, observedOn, ...(storyId ? { storyId } : {}) });

  it('collapses a story`s live rows into one linkable entry carrying its live count', () => {
    const stories = liveNewsStories([
      row('11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Taylor says something', '2026-12-03', 'story-1'),
      row('22222222-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Taylor says it again', '2026-12-02', 'story-1'),
      row('33333333-cccc-4ccc-8ccc-cccccccccccc', 'A different thing', '2026-12-01'),
    ]);
    expect(stories).toHaveLength(2);
    expect(stories[0]).toMatchObject({
      id: '11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa', storyId: 'story-1', liveCount: 2,
      headline: 'Taylor says something', observedOn: '2026-12-03',
      deepLink: '/?item=11111111-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    });
    expect(stories[1]).toMatchObject({ liveCount: 1, deepLink: '/?item=33333333-cccc-4ccc-8ccc-cccccccccccc' });
  });

  it('keeps only the newest few stories and drops a row it could not link or name', () => {
    const many = Array.from({ length: LIVE_NEWS_MAX + 3 }, (_, i) => row(`id-${i}`, `headline ${i}`, `2026-11-${String(10 + i).padStart(2, '0')}`));
    const stories = liveNewsStories([...many, row('', 'no id', '2026-12-09'), row('id-blank', '   ', '2026-12-09')]);
    expect(stories).toHaveLength(LIVE_NEWS_MAX);
    expect(stories.map((s: { id: string }) => s.id)).toEqual(['id-7', 'id-6', 'id-5', 'id-4', 'id-3']);
  });

  it('hands buildDraftInputs the live stories and names the count in the summary', () => {
    const inputs = buildDraftInputs({
      ...base,
      liveNews: { items: [row('abc-123', 'A live story', '2026-10-01', 's1'), row('def-456', 'Another update', '2026-09-30', 's1')], reason: null },
    });
    expect(inputs.liveNews).toHaveLength(1);
    expect(inputs.liveNews[0]).toMatchObject({ id: 'abc-123', liveCount: 2, deepLink: '/?item=abc-123' });
    expect(inputs.liveNewsReason).toBeNull();
    expect(summarizeInputs(inputs)).toContain('live news: 1 live story(ies) — newest /?item=abc-123 (2 live update(s)): A live story');
  });

  it('says WHY there is nothing to link when the feed is empty, failed or was never read', () => {
    const unread = buildDraftInputs(base);
    expect(unread.liveNews).toEqual([]);
    expect(unread.liveNewsReason).toContain('NOT read');
    expect(summarizeInputs(unread)).toContain('live news: 0 live stories — live news was NOT read');

    const empty = buildDraftInputs({ ...base, liveNews: { items: [], reason: null } });
    expect(empty.liveNews).toEqual([]);
    expect(empty.liveNewsReason).toContain('no live news story is on the site right now');

    const failed = buildDraftInputs({ ...base, liveNews: { items: [], reason: 'the live news feed could not be read (HTTP 500)' } });
    expect(failed.liveNewsReason).toBe('the live news feed could not be read (HTTP 500)');
    expect(summarizeInputs(failed)).toContain('live news: 0 live stories — the live news feed could not be read (HTTP 500)');
  });
});
