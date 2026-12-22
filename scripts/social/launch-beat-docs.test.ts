// A launch arc must not brief a beat the independent judge is calibrated to refuse.
//
// Until 2026-12-22 social strategy §1(a) gave every arc a "+2" beat of instructions for using the site. The judge's
// calibration set holds a caption about what the site does as a negative, so that beat could not pass: five of the
// six launch:story-pages halves drafted 12-17 to 12-19 were refused for it (PRs #7848, #7850, #7897) and the arc
// stopped at its first post, as two arcs before it had. The brief was wrong, not the judge.
//
// These are prose files that LLM runs rewrite (Tree's strategy PRs, the Sunday rewrite of the growth strategy), so the
// build holds the line: a rewrite that brings the instructions beat back goes red and does not merge, and the text
// on main stays as it is. The same shape as lessons-ledger-docs.test.ts.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT } from '../lib/generated-content.mjs';
import { JUDGE_SYSTEM_PROMPT } from './lib/judge-rubric.mjs';

const read = (rel: string) => readFileSync(join(ROOT, ...rel.split('/')), 'utf8').replace(/\r\n/g, '\n');
/** A beat that tells the reader how to work the site: the old row's name, or its wording. */
const INSTRUCTIONS_BEAT = /^\|[^|\n]*\|\s*\*\*How-to\*\*|where to tap|tap[- ]path|\bhow-to (?:post|beat|caption|slot)\b/im;

describe('social strategy §1(a): the launch arc', () => {
  const strategy = read('docs/marketing/social-strategy.md');
  const arc = strategy.split('### (a) Feature launch')[1]?.split(/^### \(b\)/m)[0] ?? '';

  it('still has every dated beat (day 0 to +8, and the optional +14), and none of them is instructions for using the site', () => {
    expect(arc.length).toBeGreaterThan(500);
    const rows = arc.split('\n').filter((line) => /^\| (?:0|\+\d+) \|/.test(line));
    expect(rows.map((row) => row.split('|')[1].trim())).toEqual(['0', '+2', '+4', '+8', '+14']);
    expect(rows.find((row) => row.startsWith('| +2 |'))).toContain('One Taylor moment the feature brings a fan to');
    expect(strategy).not.toMatch(INSTRUCTIONS_BEAT);
  });

  it('says why, so the next rewrite does not put it back in good faith', () => {
    expect(arc).toContain('**Every beat is a Taylor moment (corrected 2026-12-22; lesson L005).**');
    expect(arc).toContain('neg-product-announcement-decode');
    expect(arc).toContain('The judge is right and its bar does not move, so the brief moved.');
  });
});

describe('the judge side of the same contract', () => {
  it('still holds a caption about what the site does as a negative, and still names the tone as unwanted', () => {
    const negatives = read('judge-calibration/social/negatives.jsonl').split('\n').filter(Boolean).map((line) => JSON.parse(line));
    expect(negatives.find((n) => n.id === 'neg-product-announcement-decode')).toMatchObject({ expect_fail_on: 'onVoice' });
    expect(JUDGE_SYSTEM_PROMPT).toContain('brand-announcement tone');
  });
});

describe('the runs that write strategy and calendar', () => {
  it('Tree\'s weekly plan briefs every arc beat as a Taylor moment', () => {
    const doc = read('docs/agents/runner-prompts/tree-weekly-plan.md');
    expect(doc).toContain('**Every arc beat is briefed as a Taylor moment, never as instructions for using the site**');
    expect(doc).toContain('lesson L005');
    expect(doc).not.toMatch(INSTRUCTIONS_BEAT);
  });

  it('the Sunday review never asks for the instructions beat or restores it', () => {
    const doc = read('docs/agents/runner-prompts/marjorie-weekly-review.md');
    expect(doc).toContain('**One thing you never ask for or restore: a launch beat written as instructions.**');
    expect(doc).toContain('the judge\'s bar is not yours or Tree\'s to route around');
  });

  it('the same-day rewrite after an owner steer is told too', () => {
    const doc = read('docs/agents/runner-prompts/fable-strategy-update.md');
    expect(doc).toContain('**One thing the file never carries: a launch beat written as instructions for using the site**');
    expect(doc).toContain('lesson L005');
    expect(doc).not.toMatch(INSTRUCTIONS_BEAT);
  });

  it('the growth strategy, rewritten whole every Sunday, does not carry it', () => {
    expect(read('docs/strategy/growth-strategy.md')).not.toMatch(INSTRUCTIONS_BEAT);
  });
});
