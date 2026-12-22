// The judge pass-rate alarm: counts the judge's final verdicts from its PR comments and alarms when too few pass.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { isFounderFacing } from '../marjorie/lib/alert-notify.mjs';
import { matchAlertTitle } from '../marjorie/lib/alert-router.mjs';
import { verdictMarker } from '../social/lib/judge-verdict.mjs';
import { MIN_SAMPLE, PASS_MIN, SAMPLE, TITLES, WINDOW_DAYS, evaluate, readVerdicts } from './check-judge-pass-rate.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = 'acme/app';
const NOW = Date.parse('2026-12-22T14:35:00Z');
const pass = (n: number, pr = 1) => Array.from({ length: n }, (_, i) => ({ pr, file: `p${i}.json`, at: '2026-12-20T00:00:00Z', ok: true, holds: [], why: '' }));
const held = (n: number, holds = ['onVoice 3'], why = 'onVoice: site promo') => Array.from({ length: n }, (_, i) => ({ pr: 9, file: `h${i}.json`, at: '2026-12-20T00:00:00Z', ok: false, holds, why }));

describe('evaluate', () => {
  it('is quiet at the bar and alarms under it', () => {
    // SAMPLE is 12 and the bar 60%: 8 of 12 (67%) is fine, 7 of 12 (58%) is not.
    expect(evaluate([...pass(8), ...held(4)])).toMatchObject({ exitCode: 0, sample: 12 });
    const low = evaluate([...pass(7), ...held(5)], { repo: REPO });
    expect(low.exitCode).toBe(1);
    expect(low.line).toMatch(/ALARM, 7 of the last 12 judged drafts passed \(58%/);
    expect(Math.ceil(SAMPLE * PASS_MIN)).toBe(8);
  });

  it('looks at the newest SAMPLE drafts only', () => {
    expect(evaluate([...pass(SAMPLE), ...held(40)]).exitCode).toBe(0);
    expect(evaluate([...held(SAMPLE), ...pass(40)]).exitCode).toBe(1);
  });

  it('says nothing on too few drafts: a quiet week is the silence alarm\'s business', () => {
    const r = evaluate(held(MIN_SAMPLE - 1));
    expect(r).toMatchObject({ exitCode: 0, rate: null });
    expect(r.line).toMatch(/too few to say/);
    expect(evaluate(held(MIN_SAMPLE)).exitCode).toBe(1);
    expect(evaluate([]).exitCode).toBe(0);
  });

  it('names what held the drafts back, each held draft with its reason and PR, and never suggests a lower bar', () => {
    const body = evaluate([...held(3), ...held(2, ['peer:engaging', 'formula 3'], 'engaging: 3/5, needs 4'), ...held(1, ['not-judged'], 'could not read the bytes of 5.jpg'), ...pass(6)], { repo: REPO }).body;
    expect(body).toContain('- onVoice: 3');
    expect(body).toContain('- peer review: engaging: 2');
    expect(body).toContain('- formula: 2');
    expect(body).toContain('- the judge could not score it: 1');
    expect(body).toContain('`h0.json` in https://github.com/acme/app/pull/9: onVoice 3. onVoice: site promo');
    expect(body).toContain('could not read the bytes of 5.jpg');
    expect(body).toContain('Never lower the bar');
  });

  it('names a hold with no recorded reason as a fault in the judge', () => {
    const body = evaluate([...pass(6), ...held(6, ['unexplained'], 'critique.judge.model: must be the judge model')], { repo: REPO }).body;
    expect(body).toContain('- held with no recorded reason (a fault in the judge: fix it first): 6');
  });

  it('counts a draft the judge could not score as not passed', () => {
    expect(evaluate([...pass(7), ...held(5, ['not-judged'], 'timeout')]).exitCode).toBe(1);
  });

  it('would have alarmed on the week this was built for', () => {
    // The judge's final verdicts on the 12 newest drafts as of 2026-12-17, read back from its PR comments: 5 passed.
    const week = [...pass(5), ...held(3, ['specific 1']), ...held(2, ['onVoice 3', 'notEmbarrassed 3']), ...held(2, ['not-judged'], 'could not read the bytes')];
    expect(evaluate(week)).toMatchObject({ exitCode: 1, sample: 12 });
  });
});

describe('readVerdicts', () => {
  const bot = (body: string, at: string) => ({ user: { login: 'github-actions[bot]' }, created_at: at, body });
  const marker = (passNo: number, files: Record<string, boolean>) =>
    `## Independent social judge\n\n${verdictMarker(passNo, Object.entries(files).map(([file, ok]) => ({ file, ok, holds: ok ? [] : ['onVoice 3'], why: ok ? '' : 'onVoice: flat' })))}\n`;
  const fake = (pulls: Record<number, { ref: string; comments: unknown[] }>) => {
    const calls: string[] = [];
    const api = (p: string) => {
      calls.push(p);
      if (p.startsWith('search/issues')) return { items: Object.keys(pulls).map(Number).sort((a, b) => b - a).map((number) => ({ number, created_at: `2026-12-${10 + (number % 10)}T00:00:00Z` })) };
      const n = Number(/\/(?:pulls|issues)\/(\d+)/.exec(p)![1]);
      return p.includes('/comments') ? pulls[n].comments : { head: { ref: pulls[n].ref } };
    };
    return { api, calls };
  };

  it('reads the final verdict per draft file, newest PR first, from the judge\'s own comments only', () => {
    const { api, calls } = fake({
      7: { ref: 'tree/draft/2026-12-19', comments: [bot(`${marker(1, { 'a.json': true, 'b.json': false })}\n${marker(2, { 'a.json': true, 'b.json': true })}`, '2026-12-19T11:00:00Z')] },
      5: { ref: 'tree/draft/reel-x', comments: [
        bot(marker(1, { 'r.json': true }), '2026-12-17T00:00:00Z'),
        bot(marker(1, { 'r.json': false }), '2026-12-17T16:00:00Z'),
        { user: { login: 'someone-else' }, created_at: '2026-12-18T00:00:00Z', body: marker(1, { 'r.json': true, 'forged.json': true }) },
      ] },
      3: { ref: 'feature/not-a-draft', comments: [bot(marker(1, { 'x.json': false }), '2026-12-13T00:00:00Z')] },
      2: { ref: 'tree/draft/unjudged', comments: [] },
    });
    const out = readVerdicts({ repo: REPO, now: NOW, api });
    expect(out.map((v) => [v.pr, v.file, v.ok])).toEqual([[7, 'a.json', true], [7, 'b.json', true], [5, 'r.json', false]]);
    expect(out[2]).toMatchObject({ holds: ['onVoice 3'], why: 'onVoice: flat' });
    // The window comes from the injected clock, never the wall clock.
    const since = new Date(NOW - WINDOW_DAYS * 86_400_000).toISOString().slice(0, 10);
    expect(decodeURIComponent(calls[0])).toContain(`repo:${REPO} is:pr head:tree/draft created:>=${since}`);
  });

  it('reads comments from before the marker by their prose', () => {
    const prose = '## Independent social judge (claude-opus-5-5) — judge pass 1\n\n- `a.json`: onVoice 3, specific 4, formula 4, notEmbarrassed 4\n  - below 4 — onVoice: flat\n- `b.json`: onVoice 4, specific 4, formula 4, notEmbarrassed 4\n';
    const { api } = fake({ 4: { ref: 'tree/draft/old', comments: [bot(prose, '2026-12-12T00:00:00Z')] } });
    expect(readVerdicts({ repo: REPO, now: NOW, api }).map((v) => [v.file, v.ok, v.why])).toEqual([['a.json', false, 'onVoice: flat'], ['b.json', true, '']]);
  });

  it('throws when GitHub answers with something that is not a list, so the caller reports the check as broken', () => {
    expect(() => readVerdicts({ repo: REPO, now: NOW, api: () => ({ message: 'rate limited' }) })).toThrow(/gave no list/);
  });
});

describe('wiring', () => {
  const yml = readFileSync(path.resolve(__dirname, '../../.github/workflows/watchdog.yml'), 'utf8').replace(/\r\n/g, '\n');
  const step = yml.split('- name: Judge pass-rate alarm')[1]?.split('\n      - name: ')[0] ?? '';

  it.each(Object.values(TITLES))('%s routes to a Marjorie row and still reaches the owner', (title) => {
    expect(matchAlertTitle(title)).toBe('judge-pass-rate');
    expect(isFounderFacing(title)).toBe(true);
    expect(step).toContain(`"${title}"`);
  });

  it('runs once a day in watchdog.yml, opens and closes its alert, and alarms about itself when it cannot run', () => {
    expect(step).toContain("github.event.schedule == '35 14 * * *'");
    expect(step).toContain('node scripts/watchdog/check-judge-pass-rate.mjs --alert-body /tmp/judge-pass-rate.md || STATUS=$?');
    expect(step).toContain('upsert-alert.sh open "$ALERT_TITLE"');
    expect(step).toContain('upsert-alert.sh close "$ALERT_TITLE"');
    expect(step).toContain('upsert-alert.sh open "$SELF_TITLE"');
    expect(step).toContain('upsert-alert.sh close "$SELF_TITLE"');
    expect(step).toContain('DISCORD_MARJORIE_WEBHOOK_URL');
    expect(TITLES.low).toContain(`${PASS_MIN * 100}%`);
  });
});
