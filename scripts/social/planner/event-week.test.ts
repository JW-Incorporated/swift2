// Event weeks (event-plan.mjs, docs/decisions.md 2026-12-18): the Grammys' round-up waits for the results and
// opens on them, and the news slot is handed to Tree on the day results exist. Nothing is claimed before.
import { describe, expect, it } from 'vitest';
import { makeWorld, story } from './fixture';
import { candidates } from './formats/week.mjs';
import { makePlan } from './plan.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { EVENT_PLAN, eventStory, roundUpEvent, scheduledFromPlan } from '../lib/event-plan.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { uncoveredEvents, withPlanned } from '../lib/draft-inputs.mjs';

type Loose = ReturnType<typeof JSON.parse>;
const GRAMMYS = EVENT_PLAN.find((e: { id: string }) => e.id === 'grammys-2027');
const week = (slots: Loose[]) => slots.filter((s) => s.kind === 'week').map((s) => `${s.date} ${s.waiting ? 'waiting' : 'made'}`);

function worldWith(stories: [string, string, string, number?][]) {
  const world: Loose = makeWorld();
  for (const [id, title, date, interest] of stories) {
    const own = story(id, title, date, interest === undefined ? {} : { interest });
    world.material.vault.push(own);
    world.archive.stories.set(own.id, { ...world.archive.stories.values().next().value!, id: own.id, eraId: 'tloas', title, body: title, date });
  }
  return world;
}

describe('the event plan', () => {
  it('dates the Grammys from the stored vault story: ceremony Sun 2027-02-07, round-up and news on Mon 02-08', () => {
    expect(GRAMMYS).toMatchObject({ on: '2027-02-07', roundUpOn: '2027-02-08', intake: 6921, source: { slug: 'showgirl-2027-grammy-nominations' } });
    expect(new Date('2027-02-07T00:00:00Z').getUTCDay()).toBe(0);
    expect(roundUpEvent('2027-02-08')).toBe(GRAMMYS);
    expect(roundUpEvent('2027-02-07')).toBeNull();
  });
  it('counts only stored stories from the ceremony on, never the nominations or a forecast', () => {
    expect(eventStory(GRAMMYS, story('vault-tloas-a', 'Taylor wins at the Grammys', '2027-02-07'), '2027-02-08')).toBe(true);
    expect(eventStory(GRAMMYS, story('vault-tloas-b', 'Five nods for the 2027 Grammys', '2026-11-16'), '2027-02-08')).toBe(false);
    expect(eventStory(GRAMMYS, story('vault-tloas-c', 'Taylor opens a new tour date', '2027-02-07'), '2027-02-08')).toBe(false);
  });
  it('never takes a preview of the ceremony day for a result', () => {
    expect(eventStory(GRAMMYS, story('vault-tloas-d', 'How to watch the Grammys tonight', '2027-02-07'), '2027-02-08')).toBe(false);
    expect(eventStory(GRAMMYS, story('vault-tloas-e', 'Taylor at the Grammys: the morning after', '2027-02-08'), '2027-02-08')).toBe(true);
  });
  it('points Tree at the stored vault story, never the intake title', () => {
    const [{ headline }] = scheduledFromPlan();
    expect(headline).toContain('use only vault story showgirl-2027-grammy-nominations');
    expect(headline).not.toMatch(/Kendrick|record/i);
    expect(headline.length).toBeLessThanOrEqual(140);
  });
});

describe('the round-up of the Grammys week', () => {
  it('keeps Monday 02-08 for it, not Sunday, and leaves Sunday open', async () => {
    const { slots } = await makePlan({ from: '2027-02-04', today: '2027-02-04', days: 7, world: makeWorld() });
    expect(week(slots)).toEqual(['2027-02-08 waiting']);
    expect(slots.filter((s: Loose) => s.date === '2027-02-08')).toHaveLength(1);
  });
  it('is made on the Monday and opens on a stored result', async () => {
    const world = worldWith([
      ['vault-tloas-gala', 'Taylor opens the gala night with a surprise song', '2027-02-05', 90],
      ['vault-tloas-grammys', 'Taylor takes the stage at the Grammys with a surprise song', '2027-02-07'],
      ['vault-tloas-piano', 'Taylor plays the piano for a small theater', '2027-02-03'],
    ]);
    const [c] = candidates(world.material, '2027-02-08');
    expect(c.stories[0].id).toBe('vault-tloas-grammys');
    const [ordinary] = candidates(world.material, '2027-02-07');
    expect(ordinary.stories[0].id).toBe('vault-tloas-gala');
    const { slots } = await makePlan({ from: '2027-02-08', today: '2027-02-08', days: 1, world });
    expect(week(slots)).toEqual(['2027-02-08 made']);
  });
});

describe('the news slot', () => {
  const posted = (iso: string) => ({ data: { body: 'Grammy Awards night!', campaign: 'c', postedAt: iso } });
  it('hands the Grammys to Tree on 02-08 to 02-10, once, unless the calendar already lists that intake', () => {
    expect(withPlanned([])).toEqual(scheduledFromPlan());
    expect(withPlanned([{ date: '2027-02-07', intake: 6921, headline: 'h' }])).toHaveLength(1);
    const due = (iso: string, items: object[] = []) => uncoveredEvents([], items, Date.parse(iso), { scheduled: withPlanned([]) }).uncovered;
    expect(due('2027-02-07T20:00:00Z')).toEqual([]);
    expect(due('2027-02-08T12:00:00Z')[0]).toMatchObject({ source: 'calendar-scheduled', scheduledFor: '2027-02-08', number: 6921 });
    expect(due('2027-02-11T12:00:00Z')).toEqual([]);
  });
  it('is not covered by an old post about another Grammys, only by one of its own day', () => {
    const due = (items: object[]) => uncoveredEvents([], items, Date.parse('2027-02-08T12:00:00Z'), { scheduled: withPlanned([]) }).uncovered;
    expect(due([posted('2026-12-05T10:00:00Z')])).toHaveLength(1);
    expect(due([posted('2027-02-08T09:00:00Z')])).toEqual([]);
  });
  it('keeps the old rule for a calendar line: a teaser before its day still covers it', () => {
    const line = [{ date: '2027-02-08', intake: 1, headline: 'Grammy Awards night in Los Angeles' }];
    const due = (items: object[]) => uncoveredEvents([], items, Date.parse('2027-02-08T12:00:00Z'), { scheduled: line }).uncovered;
    expect(due([posted('2027-02-05T10:00:00Z')])).toEqual([]);
    expect(due([])).toHaveLength(1);
  });
});
