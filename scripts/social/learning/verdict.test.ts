// The dated Thursday questions (docs/decisions.md 2026-12-18): the dates in code,
// the verdict's bounds, and that a verdict writes a report and never a switch.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error — plain .mjs module, no type declarations
import { MILESTONES, WRITABLE_PATHS, milestoneFor } from './bounds.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { VERDICT_CHANNELS, checkVerdict, checkWithVerdict, renderVerdictPage } from './verdict.mjs';
// @ts-expect-error — plain .mjs module, no type declarations
import { plan } from './apply.mjs';

const ROOT = path.resolve(__dirname, '../../..');
const PARAMS = JSON.parse(readFileSync(path.join(ROOT, 'social/strategy-params.json'), 'utf8'));
const at = (iso: string) => Date.parse(iso);
const REEL = at('2027-01-21T14:07:00Z');
const EIGHT = at('2027-02-11T14:07:00Z');
const ctx = (nowMs: number, week: string) => ({ nowMs, week, params: PARAMS, mix: null, blindIds: [], vetoReasons: [] });
const rec = { title: 'Move one reel a week to search pages', why: 'Reels reached almost no one.', steps: ['Open a ticket for two more story pages a week.'], workedIf: 'Search pageviews rise for two weeks.' };
const allChannels = VERDICT_CHANNELS.map((channel: string) => ({ channel, call: 'keep', why: 'steady' }));
const reelVerdict = { milestone: 'reel-verdict', answer: 'Reels reached almost no one on any channel.', finding: 'reach-almost-no-one', recommendations: [rec] };
const eightVerdict = { milestone: 'eight-week-review', answer: 'Search grew; X did not.', channels: allChannels.map((c: { channel: string }) => (c.channel === 'x' ? { ...c, call: 'cut', why: 'two visits in eight weeks' } : c)), recommendations: [rec] };

describe('the dates in code', () => {
  it('asks the reel verdict on Thu 2027-01-21 and the eight-week review on Thu 2027-02-11', () => {
    expect(MILESTONES.map((m: { id: string; on: string }) => [m.id, m.on])).toEqual([['reel-verdict', '2027-01-21'], ['eight-week-review', '2027-02-11']]);
    for (const m of MILESTONES) expect(new Date(`${m.on}T00:00:00Z`).getUTCDay()).toBe(4);
    expect(milestoneFor(REEL).id).toBe('reel-verdict');
    expect(milestoneFor(EIGHT).id).toBe('eight-week-review');
  });
  it('holds for a re-run later that week, and not the weeks around it', () => {
    expect(milestoneFor(at('2027-01-23T09:00:00Z')).id).toBe('reel-verdict');
    expect(milestoneFor(at('2027-01-14T14:07:00Z'))).toBeNull();
    expect(milestoneFor(at('2027-01-28T14:07:00Z'))).toBeNull();
    expect(milestoneFor(at('2027-02-04T14:07:00Z'))).toBeNull();
    expect(milestoneFor(at('2027-02-18T14:07:00Z'))).toBeNull();
  });
});

describe('the verdict bounds', () => {
  const reel = MILESTONES[0];
  const eight = MILESTONES[1];
  it('requires a verdict on a milestone week and refuses one on any other', () => {
    expect(checkVerdict(undefined, reel).problems[0]).toMatch(/needs a verdict/);
    expect(checkVerdict(reelVerdict, null).problems[0]).toMatch(/only on a milestone week/);
    expect(checkVerdict(undefined, null)).toEqual({ verdict: null, problems: [] });
    expect(checkVerdict({ ...reelVerdict, milestone: 'eight-week-review' }, reel).problems[0]).toMatch(/must be "reel-verdict"/);
  });
  it('takes the reel finding from a closed list', () => {
    expect(checkVerdict(reelVerdict, reel).verdict.finding).toBe('reach-almost-no-one');
    expect(checkVerdict({ ...reelVerdict, finding: 'switch off instagram' }, reel).problems[0]).toMatch(/finding must be one of/);
  });
  it('calls every channel once on the eight-week review, only keep, cut or double', () => {
    expect(checkVerdict(eightVerdict, eight).problems).toEqual([]);
    expect(checkVerdict({ ...eightVerdict, channels: allChannels.slice(1) }, eight).problems[0]).toMatch(/calls every channel/);
    expect(checkVerdict({ ...eightVerdict, channels: [...allChannels, allChannels[0]] }, eight).problems[0]).toMatch(/once each/);
    expect(checkVerdict({ ...eightVerdict, channels: [{ channel: 'youtube', call: 'double', why: 'w' }] }, eight).problems[0]).toMatch(/not one of/);
    expect(checkVerdict({ ...eightVerdict, channels: allChannels.map((c: object) => ({ ...c, call: 'pause' })) }, eight).problems[0]).toMatch(/keep, cut or double/);
  });
  it('caps recommendations at 3 and each needs why, steps and a worked-if', () => {
    expect(checkVerdict({ ...reelVerdict, recommendations: [rec, rec, rec, rec] }, reel).problems[0]).toMatch(/at most 3/);
    expect(checkVerdict({ ...reelVerdict, recommendations: [{ ...rec, steps: [] }] }, reel).problems[0]).toMatch(/1 to 5 steps/);
  });
  it('refuses the whole file when the verdict breaks a bound, bounded changes included', () => {
    const change = { kind: 'channel-count', platform: 'x', mediaKind: 'photo', value: 2, moves: 'visits.x', checkOn: '2027-02-04', why: 'w' };
    const ok = checkWithVerdict({ week: '2027-W03', summary: 's', changes: [change], verdict: reelVerdict }, ctx(REEL, '2027-W03'));
    expect(ok.problems).toEqual([]);
    expect(ok.accepted).toHaveLength(1);
    const bad = checkWithVerdict({ week: '2027-W03', summary: 's', changes: [change] }, ctx(REEL, '2027-W03'));
    expect(bad.problems[0]).toMatch(/needs a verdict/);
    expect(bad.accepted).toEqual([]);
  });
});

describe('what a verdict writes', () => {
  const run = (decisions: object, nowMs: number) => plan({ decisions, blind: { pieces: [] }, nowMs, opusById: {}, vetoReasons: [], runUrl: 'https://example.invalid/run' });
  it('writes the plain-language owner page on 02-11 and no switch, inside the writable paths', () => {
    const result = run({ week: '2027-W06', summary: 'eight weeks', noSignal: true, changes: [], verdict: eightVerdict }, EIGHT);
    expect(Object.keys(result.files).sort()).toEqual(['social/learning/log/2027-W06.json', 'social/learning/verdicts/2027-02-11-eight-week-review.md']);
    for (const f of Object.keys(result.files)) expect(WRITABLE_PATHS.some((p: string) => f === p || f.startsWith(`${p}/`))).toBe(true);
    const page = result.files['social/learning/verdicts/2027-02-11-eight-week-review.md'];
    expect(page).toContain('# Eight-week review (2027-02-11)');
    expect(page).toContain('| x | cut | two visits in eight weeks |');
    expect(page).toContain('**Worked if:** Search pageviews rise for two weeks.');
    expect(JSON.parse(result.files['social/learning/log/2027-W06.json']).verdict.channels).toHaveLength(VERDICT_CHANNELS.length);
    expect(result.issues.map((i: { title: string }) => i.title)).toEqual(['Thursday verdict: Eight-week review (2027-02-11)']);
    expect(result.issues[0].body).toContain('ready to copy into HUMAN-ACTIONS.md');
    expect(result.issues[0].body).toContain('Any link in this issue comes from Fable: check it before opening it.');
  });
  it('writes the reel verdict report and files nothing without a recommendation', () => {
    const result = run({ week: '2027-W03', summary: 's', noSignal: true, changes: [], verdict: { ...reelVerdict, finding: 'reach-some', recommendations: [] } }, REEL);
    expect(result.files['social/learning/verdicts/2027-01-21-reel-verdict.md']).toContain('**Finding:** Reels reach some people');
    expect(result.issues).toEqual([]);
  });
  it('lets no Fable text start a line of the page', () => {
    const evil = 'ok\n## forged\n| a | b |';
    const page = renderVerdictPage(checkVerdict({ ...eightVerdict, answer: evil, channels: allChannels.map((c: object) => ({ ...c, why: evil })) }, MILESTONES[1]).verdict, MILESTONES[1], { week: '2027-W06', date: '2027-02-11' });
    expect(page).not.toMatch(/^## forged/m);
    expect(page).toContain('**Fable:** ok ## forged | a | b |');
    expect(page).toContain('| instagram | keep | ok ## forged \\| a \\| b \\| |');
  });
});

describe('the prompt and collect', () => {
  it('tells Fable where the question is and what to write', () => {
    const prompt = readFileSync(path.join(ROOT, 'docs/agents/runner-prompts/fable-thursday-learning.md'), 'utf8');
    for (const s of ['.scratch/milestone.json', '"verdict"', 'reach-almost-no-one', 'keep" | "cut" | "double', 'never a change']) expect(prompt).toContain(s);
    expect(readFileSync(path.join(ROOT, 'scripts/social/learning/collect.mjs'), 'utf8')).toContain("'milestone.json'");
  });
});
