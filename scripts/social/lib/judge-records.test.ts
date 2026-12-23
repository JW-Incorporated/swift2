// A run that mends an ALREADY held draft keeps judge records it did not write (docs/decisions.md 2026-12-23). The
// first review of that path found that such a record was kept on its model and body hash alone: anybody who can push
// to the draft branch could leave a record there and have it taken as the judge's. Approval would still have refused
// it (social-tree-approve.yml verifies every signature), but the run must not build on it either. So the first pass
// keeps only signed records, and the sign step, the one place with the key, proves each signature before anything
// is signed, pushed or sent to approval.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { judgedThisRun, signItem } from '../judge-drafts.mjs';
import { badSignatures, keptRecord } from './judge-records.mjs';
import { JUDGE_MODEL, bodyHash, verifyJudgeSig } from './judge-rubric.mjs';

const KEY = 'k'.repeat(40);
const item = (over: Record<string, unknown> = {}) => {
  const body = 'a caption about that bridge';
  return { platform: 'x', body, critique: { v: 1, judge: { model: JUDGE_MODEL, at: '2026-12-23T10:00:00Z', bodyHash: bodyHash(body), scores: { onVoice: 3, specific: 4, formula: 4, notEmbarrassed: 4 }, ...over } } };
};
const signed = (file = 'a.json') => signItem(item(), file, KEY) as ReturnType<typeof item>;

describe('which records a pass keeps instead of judging again', () => {
  it('within a run: a record for these words by this model, signed or not (the sign step comes last)', () => {
    expect(judgedThisRun(item())).toBe(true);
    expect(keptRecord(item())).toBe(true);
    expect(keptRecord({ ...item(), body: 'other words' })).toBe(false);
    expect(keptRecord(item({ model: 'another-model' }))).toBe(false);
    expect(keptRecord({ platform: 'x', body: 'b', critique: { v: 1 } })).toBe(false);
  });

  it('from the branch (a held draft picked up again): only a record that carries a signature', () => {
    expect(keptRecord(signed(), JUDGE_MODEL, { signedOnly: true })).toBe(true);
    for (const sig of [undefined, '', null, 7, ['x']]) expect(keptRecord(item({ sig }), JUDGE_MODEL, { signedOnly: true })).toBe(false);
    // Signed, but for other words: judged again like any other.
    expect(keptRecord({ ...signed(), body: 'other words' }, JUDGE_MODEL, { signedOnly: true })).toBe(false);
  });
});

describe('the signatures of kept records, proved where the key is', () => {
  const store = (items: Record<string, unknown>) => (file: string) => items[path.basename(file)];

  it('passes a record this workflow signed for this file, and names one it did not', () => {
    const good = signed('a.json');
    expect(verifyJudgeSig(good.critique.judge, 'a.json', KEY)).toBe(true);
    const forged = item({ sig: 'f'.repeat(64), scores: { onVoice: 5, specific: 5, formula: 5, notEmbarrassed: 5 } });
    const moved = signed('other.json'); // a real signature, copied onto another file
    const changed = { ...good, critique: { ...good.critique, judge: { ...good.critique.judge, scores: { onVoice: 5, specific: 5, formula: 5, notEmbarrassed: 5 } } } };
    const read = store({ 'a.json': good, 'b.json': forged, 'c.json': moved, 'd.json': changed });
    expect(badSignatures(['q/a.json', 'q/b.json', 'q/c.json', 'q/d.json'], KEY, read)).toEqual(['q/b.json', 'q/c.json', 'q/d.json']);
    expect(badSignatures(['q/a.json'], 'another-key-entirely', read)).toEqual(['q/a.json']);
  });

  it('leaves alone a kept file whose record this run has since written anew: it has no signature yet, and the sign step signs it', () => {
    const read = store({ 'a.json': item(), 'b.json': { platform: 'x', body: 'b', critique: { v: 1 } } });
    expect(badSignatures(['a.json', 'b.json'], KEY, read)).toEqual([]);
    expect(badSignatures([], KEY, read)).toEqual([]);
  });

  // Workflows run plain node: the real entry point, with the key in the environment and nothing else.
  it('judge-drafts.mjs --verify-kept fails the step on a signature that is not ours, and needs no model token', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'kept-'));
    const write = (name: string, data: unknown) => { writeFileSync(path.join(dir, name), JSON.stringify(data)); return path.join(dir, name); };
    const good = write('a.json', signed('a.json'));
    const forged = write('b.json', item({ sig: 'f'.repeat(64) }));
    const entry = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'judge-drafts.mjs');
    const run = (kept: string[], key = KEY, more: string[] = []) => {
      const list = write(`kept-${kept.length}-${key.length}.json`, kept);
      return spawnSync(process.execPath, [entry, '--verify-kept', list, ...more], { encoding: 'utf8', env: { ...process.env, SOCIAL_JUDGE_KEY: key, CLAUDE_CODE_OAUTH_TOKEN: '' } });
    };
    expect(run([good]).status).toBe(0);
    expect(run([]).status).toBe(0);
    const bad = run([good, forged]);
    expect(bad.status).toBe(1);
    expect(bad.stderr).toContain("a judge record kept from the branch does not carry this workflow's signature: b.json");
    // Nothing was rewritten by the check.
    expect(JSON.parse(readFileSync(forged, 'utf8')).critique.judge.sig).toBe('f'.repeat(64));
    // Without the key nothing can be proved. Where a record was kept, or the run mends a held draft, that fails:
    // such a run exists only because a record was signed once, so the key is gone, not "not set up yet".
    for (const blind of [run([forged], ''), run([good], ''), run([], '', ['--rescue']), run([good], '', ['--rescue'])]) {
      expect(blind.status).toBe(1);
      expect(blind.stderr).toContain('SOCIAL_JUDGE_KEY is missing in a run that builds on judge records kept from the branch');
    }
    // A first run kept nothing and mends nothing: without the key it passes, as the signing itself does (rollout).
    expect(run([], '').status).toBe(0);
    expect(run([good], KEY, ['--rescue']).status).toBe(0);
    expect(run([forged], KEY, ['--rescue']).status).toBe(1);
    rmSync(dir, { recursive: true, force: true });
  });
});
