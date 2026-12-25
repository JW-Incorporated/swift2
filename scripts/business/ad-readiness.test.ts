import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { main, weekFromArgs } from './ad-readiness.mjs';
import {
  ADS_READINESS_SWITCH,
  adNetworks,
  adReadiness,
  monthlyFromWeek,
  readinessMarkdown,
  RPM_LABEL,
} from './lib/ad-readiness.mjs';
import { BOOL_SWITCHES, validate } from '../ops/set-switch.mjs';

const CONFIG = {
  checkedOn: '2026-12-24',
  payoutThreshold: 100,
  rpm: { unit: 'US dollars per 1,000 pageviews', low: 2, mid: 6, high: 12 },
  networks: [
    {
      id: 'open',
      name: 'Open',
      metric: 'none',
      threshold: 0,
      note: 'n',
      source: 'https://a.example',
    },
    {
      id: 'sessions',
      name: 'Sessions',
      metric: 'sessions',
      threshold: 5000,
      note: 'n',
      source: 'https://b.example',
    },
    {
      id: 'views',
      name: 'Views',
      metric: 'pageviews',
      threshold: 25000,
      note: 'n',
      source: 'https://c.example',
    },
    {
      id: 'revenue',
      name: 'Revenue',
      metric: 'annualAdRevenue',
      threshold: 5000,
      note: 'n',
      source: 'https://d.example',
    },
    {
      id: 'shut',
      name: 'Shut',
      metric: 'pageviews',
      threshold: 10,
      blocked: 'wrong platform',
      note: 'n',
      source: 'https://e.example',
    },
  ],
};
const gate = (result: ReturnType<typeof adReadiness>, id: string) =>
  result.gates.find((g: { id: string }) => g.id === id);

describe('adReadiness', () => {
  it('turns one week into a month and prices it with the three RPM bands', () => {
    expect(monthlyFromWeek(365)).toBe(1564);
    const out = adReadiness({ visitors: 99, pageviews: 365 }, CONFIG);
    expect(out.monthly).toEqual({ pageviews: 1564, visitors: 424 });
    expect(out.monthlyRevenue).toEqual({ low: 3.13, mid: 9.38, high: 18.77 });
  });

  it('counts the first payout on the low band until a network with a traffic minimum is open', () => {
    const small = adReadiness({ visitors: 99, pageviews: 365 }, CONFIG);
    expect(small).toMatchObject({
      payoutBand: 'low',
      monthsToFirstPayout: 32,
      payoutThreshold: 100,
    });
    expect(readinessMarkdown(small)).toContain(
      'Months to a first payout of $100, on the low band: 32.',
    );
    // 1,200 visitors a week is 5,143 a month: the sessions gate opens, so the middle band applies.
    const open = adReadiness({ visitors: 1200, pageviews: 3650 }, CONFIG);
    expect(gate(open, 'sessions').met).toBe(true);
    expect(open).toMatchObject({ payoutBand: 'mid', monthsToFirstPayout: 2 });
  });

  it("says how many times today's traffic each gate asks for, and names the nearest open one", () => {
    const out = adReadiness({ visitors: 99, pageviews: 365 }, CONFIG);
    expect(gate(out, 'open')).toMatchObject({ met: true, multiple: 0 });
    expect(gate(out, 'sessions')).toMatchObject({
      met: false,
      has: 424,
      needs: 5000,
      multiple: 11.79,
    });
    expect(gate(out, 'views')).toMatchObject({ met: false, multiple: 15.98 });
    expect(gate(out, 'revenue')).toMatchObject({ met: false, has: 112.56 });
    expect(out.nextGate).toMatchObject({ id: 'sessions', multiple: 11.79 });
  });

  it('never opens a gate the site cannot pass, whatever the traffic', () => {
    const out = adReadiness({ visitors: 99_000, pageviews: 365_000 }, CONFIG);
    expect(gate(out, 'shut')).toMatchObject({ met: false, blocked: 'wrong platform' });
    expect(gate(out, 'views').met).toBe(true);
    expect(gate(out, 'revenue').met).toBe(true);
    expect(out.nextGate).toBeNull();
  });

  it('reports no numbers when traffic was not collected or is not a count', () => {
    for (const week of [
      null,
      undefined,
      {},
      { visitors: 5 },
      { visitors: Number.NaN, pageviews: 1 },
      { visitors: -1, pageviews: 1 },
    ]) {
      expect(adReadiness(week as never, CONFIG)).toEqual({
        available: false,
        note: expect.stringMatching(/No site traffic/),
      });
    }
    expect(readinessMarkdown(adReadiness(null, CONFIG))).toMatch(/No site traffic/);
  });

  it('a week with no visits meets no gate that has a minimum, and says so', () => {
    const out = adReadiness({ visitors: 0, pageviews: 0 }, CONFIG);
    expect(out.noTraffic).toBe(true);
    expect(
      out.gates.filter((g: { met: boolean }) => g.met).map((g: { id: string }) => g.id),
    ).toEqual(['open']);
    // Nothing to measure against: unmet and still named as the gate ahead, never dropped.
    expect(gate(out, 'views')).toMatchObject({ met: false, multiple: null });
    expect(out.nextGate).toMatchObject({ id: 'sessions', multiple: null });
    expect(out.monthsToFirstPayout).toBeNull();
    const md = readinessMarkdown(out);
    expect(md).toContain('No traffic yet, so no gate with a minimum is met.');
    expect(md).not.toMatch(/Every gate/);
    expect(md).toContain('| Views | 25000 pageviews a month | 0 | nothing to measure | not yet |');
    expect(md).toContain('No payout date');
    expect(JSON.parse(JSON.stringify(out)).nextGate.id).toBe('sessions');
  });

  it('a gate with nothing to measure against ranks behind every gate that has a distance', () => {
    // Visitors but no pageviews: the pageview and revenue gates have no multiple, the sessions gate does.
    const out = adReadiness({ visitors: 99, pageviews: 0 }, CONFIG);
    expect(out.noTraffic).toBe(false);
    expect(out.nextGate).toMatchObject({ id: 'sessions', multiple: 11.79 });
    // With sessions met, the nearest gate left has no multiple: it is named, and nothing is called met.
    const far = adReadiness({ visitors: 1200, pageviews: 0 }, CONFIG);
    expect(far.nextGate).toMatchObject({ id: 'revenue', multiple: null });
    expect(readinessMarkdown(far)).toContain(
      'Next gate: Revenue. There is nothing to measure it against yet.',
    );
  });

  it('only when every open gate is met does it say so', () => {
    const md = readinessMarkdown(adReadiness({ visitors: 99_000, pageviews: 365_000 }, CONFIG));
    expect(md).toContain('Every gate that is open to this site is met.');
  });

  it('prints one row for each network and leaves the decision with the owner', () => {
    const md = readinessMarkdown(adReadiness({ visitors: 99, pageviews: 365 }, CONFIG));
    expect(md).toContain('| Sessions | 5000 sessions a month | 424 | 11.79 | not yet |');
    expect(md).toContain('| Shut | 10 pageviews a month | 1564 | 0.01 | no: wrong platform |');
    expect(md).toContain('| Open | no traffic minimum |  |  | yes |');
    expect(md).toMatch(/owner's decision/);
  });

  it('labels the revenue bands as assumed planning ranges wherever they are printed', () => {
    const out = adReadiness({ visitors: 99, pageviews: 365 }, CONFIG);
    expect(RPM_LABEL).toBe('assumed planning ranges');
    expect(out.rpm).toMatchObject({ label: RPM_LABEL, low: 2, mid: 6, high: 12 });
    expect(out.note).toContain('assumed planning ranges, not a forecast');
    const md = readinessMarkdown(out);
    expect(md).toContain(
      'On assumed planning ranges ($2 to $12 per 1,000 pageviews), display ads would earn',
    );
  });
});

describe('ad-networks.json', () => {
  const config = adNetworks();

  it('every gate names the page it was read from, and the bands are in order', () => {
    expect(config.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    for (const network of config.networks) {
      expect(network.source, network.id).toMatch(/^https:\/\//);
      expect(
        ['none', 'sessions', 'pageviews', 'visitors', 'annualAdRevenue'],
        network.id,
      ).toContain(network.metric);
      expect(Number.isFinite(network.threshold), network.id).toBe(true);
    }
    expect(new Set(config.networks.map((n: { id: string }) => n.id)).size).toBe(
      config.networks.length,
    );
    expect(config.rpm.label).toBe(RPM_LABEL);
    expect(config.rpm.basis).toMatch(/^Assumed planning ranges, not a forecast/);
    expect(config.rpm.low).toBeLessThan(config.rpm.mid);
    expect(config.rpm.mid).toBeLessThan(config.rpm.high);
    expect(config.rpm.sources.length).toBeGreaterThan(0);
  });

  it('at the traffic of the week to 2026-12-20, only the network with no minimum is open', () => {
    const out = adReadiness({ visitors: 99, pageviews: 365 });
    expect(
      out.gates.filter((g: { met: boolean }) => g.met).map((g: { id: string }) => g.id),
    ).toEqual(['adsense']);
    expect(out.nextGate.id).toBe('journey');
  });
});

describe('the CLI and the switch', () => {
  it('reads the week from flags or from the weekly evidence file', () => {
    expect(weekFromArgs(['--visitors', '99', '--pageviews', '365'])).toEqual({
      visitors: 99,
      pageviews: 365,
    });
    const read = () => JSON.stringify({ traffic: { visitors: 7, pageviews: 9, topPaths: [] } });
    expect(weekFromArgs(['--from', 'x.json'], read)).toMatchObject({ visitors: 7, pageviews: 9 });
    expect(weekFromArgs(['--from', 'x.json'], () => '{"traffic":null}')).toBeNull();
    expect(() => weekFromArgs(['--visitors', '9'])).toThrow(/usage/);
  });

  it('a value that is not a count is a usage error, never a report', () => {
    for (const bad of ['abc', 'NaN', '-5', '1.5', '', '--json', '1e3', ' 7']) {
      expect(() => weekFromArgs(['--visitors', bad, '--pageviews', '365']), bad).toThrow(/^usage:/);
      expect(() => weekFromArgs(['--visitors', '99', '--pageviews', bad]), bad).toThrow(/^usage:/);
      expect(
        () => main({ argv: ['--visitors', bad, '--pageviews', '365'], log: () => {} }),
        bad,
      ).toThrow(/^usage:/);
    }
    expect(() => weekFromArgs(['--visitors', '--pageviews', '365'])).toThrow(/^usage:/);
    expect(() => weekFromArgs(['--from'])).toThrow(/^usage:/);
  });

  it('prints JSON on --json and a table otherwise', () => {
    const lines: string[] = [];
    expect(
      main({
        argv: ['--visitors', '99', '--pageviews', '365', '--json'],
        log: (l: string) => lines.push(l),
      }),
    ).toBe(0);
    expect(JSON.parse(lines[0]).monthly.pageviews).toBe(1564);
    main({ argv: ['--visitors', '99', '--pageviews', '365'], log: (l: string) => lines.push(l) });
    expect(lines[1]).toContain('| Network |');
  });

  it('the switch is an agent-settable on/off variable, and the weekly collector is the one place that reads it', () => {
    expect(ADS_READINESS_SWITCH).toBe('ADS_READINESS_ENABLED');
    expect(BOOL_SWITCHES.has(ADS_READINESS_SWITCH)).toBe(true);
    expect(
      validate(
        ADS_READINESS_SWITCH,
        'true',
        'the owner asked for the ad gates in the weekly review',
      ),
    ).toBeNull();
    const workflow = readFileSync(
      new URL('../../.github/workflows/routine-marjorie-weekly-review.yml', import.meta.url),
      'utf8',
    );
    expect(workflow).toContain('ADS_READINESS_ENABLED: ${{ vars.ADS_READINESS_ENABLED }}');
  });
});
