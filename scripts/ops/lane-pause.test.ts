import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { clockDispatch } from './clock-dispatch.mjs';
import { laneSwitch, listPaused, parseSwitches, pausedBy, WORKFLOWS_DIR } from './lane-pause.mjs';
import { validate } from './set-switch.mjs';

const read = (f: string) => readFileSync(join(WORKFLOWS_DIR, f), 'utf8');

const LANES: Record<string, string> = {
  'community-awareness-deliver.yml': 'AWARENESS_LANE_ENABLED',
  'community-awareness-scan.yml': 'AWARENESS_LANE_ENABLED',
  'community-crawl.yml': 'COMMUNITY_CRAWL_ENABLED',
  'community-draft-replies.yml': 'AWARENESS_LANE_ENABLED',
  'community-reaction-poll.yml': 'COMMUNITY_REPLIES_ENABLED',
  'merch-audit-detect.yml': 'MERCH_EXTRAS_ENABLED',
  'merch-awin-sync.yml': 'MERCH_AWIN_SYNC_ENABLED',
  'merch-fanmade-curate.yml': 'MERCH_EXTRAS_ENABLED',
  'merch-fanmade.yml': 'MERCH_EXTRAS_ENABLED',
  'merch-matcher-authoring.yml': 'MERCH_EXTRAS_ENABLED',
  'merch-revenue.yml': 'MERCH_EXTRAS_ENABLED',
  'merch-verify.yml': 'MERCH_EXTRAS_ENABLED',
  'routine-community-answerer.yml': 'COMMUNITY_REPLIES_ENABLED',
  'tidewatch-shadow-report.yml': 'TIDEWATCH_REPORT_ENABLED',
};
const SWITCHES = [...new Set(Object.values(LANES))];
const set = (value: string) => new Map(SWITCHES.map((n) => [n, value]));

describe('paused lanes', () => {
  it('gates every root job of every lane, so no trigger can start one', () => {
    for (const [file, name] of Object.entries(LANES)) {
      expect(laneSwitch(read(file)), file).toBe(name);
      for (const [id, job] of Object.entries(parse(read(file)).jobs as Record<string, { if?: string; needs?: unknown }>)) {
        if (!job.needs) expect(job.if, `${file}#${id}`).toMatch(new RegExp(`^vars\\.${name} == 'true'($| && \\()`));
        else expect(job.if ?? '', `${file}#${id}`).not.toMatch(/always\(\)|!cancelled\(\)/);
      }
    }
  });

  it('is paused when the switch is unset or false, running when true', () => {
    const files = Object.keys(LANES).sort();
    expect(listPaused({ switches: set('') }).map((l: { file: string }) => l.file)).toEqual(files);
    expect(listPaused({ switches: set('false') })).toHaveLength(files.length);
    expect(listPaused({ switches: set('true') })).toEqual([]);
  });

  it('reads each switch on its own: one left `true` keeps only its lanes running', () => {
    // The live values on 2026-12-12: everything unset except the crawl.
    const live = (crawl: string) => parseSwitches(SWITCHES.map((n) => `${n}=${n === 'COMMUNITY_CRAWL_ENABLED' ? crawl : ''}`).join(' '));
    const paused = (crawl: string) => listPaused({ switches: live(crawl) }).map((l: { file: string }) => l.file);
    const others = Object.keys(LANES).filter((f) => f !== 'community-crawl.yml').sort();
    expect(paused('true')).toEqual(others);
    expect(paused('false')).toEqual(Object.keys(LANES).sort());
    for (const on of SWITCHES) {
      const switches = new Map(SWITCHES.map((n) => [n, n === on ? 'true' : 'false']));
      const running = Object.keys(LANES).filter((f) => !pausedBy(f, { switches }));
      expect(running.sort()).toEqual(Object.keys(LANES).filter((f) => LANES[f] === on).sort());
    }
  });

  it('treats a switch it was not told about, or a missing file, as running so alerts survive', () => {
    expect(pausedBy('merch-verify.yml', { switches: new Map() })).toBeNull();
    expect(pausedBy('no-such.yml', { switches: set('') })).toBeNull();
  });

  it('leaves the lanes that must keep running alone', () => {
    const switches = set('');
    for (const f of ['merch-official-sync.yml', 'tidewatch.yml', 'community-inbox.yml', 'community-mailer.yml', 'mobile-release.yml']) {
      expect(pausedBy(f, { switches }), f).toBeNull();
    }
  });

  it('parses the folded env list GitHub renders, empty values included', () => {
    expect([...parseSwitches('A_ENABLED= B_ENABLED=true C_ENABLED=false')]).toEqual([
      ['A_ENABLED', ''], ['B_ENABLED', 'true'], ['C_ENABLED', 'false'],
    ]);
  });

  it('every reader is told about every switch, and an agent can flip each one', () => {
    const steps = ['bot-chat-poll.yml', 'watchdog.yml'].flatMap((f) =>
      Object.values(parse(read(f)).jobs as Record<string, { steps: { run?: string; env?: Record<string, string> }[] }>).flatMap((j) => j.steps),
    ).filter((s) => /lane-pause\.mjs|clock-dispatch\.mjs|check-cadence\.mjs --alerts$/.test(s.run ?? ''));
    expect(steps).toHaveLength(4);
    for (const s of steps) {
      for (const n of SWITCHES) expect(s.env?.LANE_SWITCHES).toContain(`${n}=\${{ vars.${n} }}`);
    }
    for (const n of [...SWITCHES, 'MOBILE_AUTO_RELEASE_ENABLED']) {
      expect(validate(n, 'true', 'resume')).toBeNull();
      expect(validate(n, 'false', 'pause')).toBeNull();
    }
  });

  it('the home clock does not dispatch a paused lane and resumes it with the switch', () => {
    const table = [{ workflow: 'community-reaction-poll.yml', minGapMinutes: 14 }];
    const run = (value: string) => {
      const calls: string[][] = [];
      const before = process.env.LANE_SWITCHES;
      process.env.LANE_SWITCHES = `COMMUNITY_REPLIES_ENABLED=${value}`;
      try {
        const res = clockDispatch({ gh: (a: string[]) => { calls.push(a); return '[]'; }, repo: 'o/r', now: 0, log: () => {}, table });
        return { result: res[0].result, calls: calls.length };
      } finally {
        if (before === undefined) delete process.env.LANE_SWITCHES;
        else process.env.LANE_SWITCHES = before;
      }
    };
    expect(run('')).toEqual({ result: 'paused', calls: 0 });
    expect(run('true')).toEqual({ result: 'dispatched', calls: 2 });
  });

  it('mobile: a push releases only with the switch, manual dispatch always works', () => {
    expect(parse(read('mobile-release.yml')).jobs.trigger.if).toBe(
      "github.event_name == 'workflow_dispatch' || vars.MOBILE_AUTO_RELEASE_ENABLED == 'true'",
    );
  });

  it('parity still reports its required check on every PR', () => {
    const wf = parse(read('parity.yml'));
    expect(wf.on.pull_request).toBeNull();
    expect(wf.jobs['parity-gate'].if).toContain('always()');
    expect(wf.jobs.changes.if).toBeUndefined();
  });
});
