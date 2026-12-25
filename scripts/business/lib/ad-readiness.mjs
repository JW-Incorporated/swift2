// How far the site is from each display-ad network's entry gate, and what the
// traffic it has would earn (docs/specs/2026-12-24-ads.md). Pure: one week
// of site traffic in, numbers out. It reads no network and decides nothing;
// showing ads is the owner's call. The gates and the RPM bands live in
// ../ad-networks.json, each with the page it was read from.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** The weekly review carries these numbers only while this repo variable is exactly `true`. */
export const ADS_READINESS_SWITCH = 'ADS_READINESS_ENABLED';

let cached;
/** The gates and RPM bands, read on first use so that importing this module can never fail. */
export function adNetworks() {
  cached ??= JSON.parse(
    readFileSync(fileURLToPath(new URL('../ad-networks.json', import.meta.url)), 'utf8'),
  );
  return cached;
}

/** What the RPM bands are, wherever they are printed: an assumption to plan with, never a forecast. */
export const RPM_LABEL = 'assumed planning ranges';

const DAYS_IN_MONTH = 30;
const count = (value) => (Number.isFinite(value) && value >= 0 ? value : null);
const round2 = (value) => Math.round(value * 100) / 100;

/** One week's count as a 30-day month. */
export function monthlyFromWeek(weekly) {
  return Math.round((weekly * DAYS_IN_MONTH) / 7);
}

/**
 * `week` is `{ visitors, pageviews }` for seven days, the shape
 * `fetchTraffic` returns (scripts/marjorie/lib/growth-traffic.mjs). Returns
 * `{ available: false, note }` when there is no traffic to read.
 */
export function adReadiness(week, config = adNetworks()) {
  const weekVisitors = count(week?.visitors);
  const weekPageviews = count(week?.pageviews);
  if (weekVisitors === null || weekPageviews === null) {
    return {
      available: false,
      note: 'No site traffic was collected, so the ad gates cannot be read.',
    };
  }
  const monthly = {
    pageviews: monthlyFromWeek(weekPageviews),
    visitors: monthlyFromWeek(weekVisitors),
  };
  const earn = (rpm) => round2((monthly.pageviews / 1000) * rpm);
  const monthlyRevenue = {
    low: earn(config.rpm.low),
    mid: earn(config.rpm.mid),
    high: earn(config.rpm.high),
  };
  const have = {
    none: 0,
    pageviews: monthly.pageviews,
    // A session is at least one visitor-day, so visitors stand in for sessions and for active users.
    sessions: monthly.visitors,
    visitors: monthly.visitors,
    // Mediavine judges on revenue already earned, which only exists once a network pays the middle band.
    annualAdRevenue: round2(monthlyRevenue.mid * 12),
  };
  const gates = config.networks.map((network) => {
    const has = have[network.metric] ?? 0;
    const met = !network.blocked && has >= network.threshold;
    return {
      id: network.id,
      name: network.name,
      metric: network.metric,
      needs: network.threshold,
      has,
      met,
      // How many times today's traffic the gate asks for; 1 or less means it is met. `null` when there is
      // nothing to measure against: such a gate is unmet and as far away as a gate can be (JSON has no Infinity).
      multiple: network.threshold === 0 ? 0 : has > 0 ? round2(network.threshold / has) : null,
      ...(network.blocked ? { blocked: network.blocked } : {}),
      note: network.note,
      source: network.source,
    };
  });
  // The nearest unmet gate the site could pass. One with nothing to measure against ranks last, never out.
  const distance = (g) => g.multiple ?? Number.POSITIVE_INFINITY;
  const ahead = gates.filter((g) => !g.met && !g.blocked);
  const nextGate = ahead.sort((a, b) => distance(a) - distance(b) || a.needs - b.needs)[0] ?? null;
  // Which band the first payout is counted on: the low one while no network with a traffic minimum is open.
  const payoutBand = gates.some((g) => g.met && g.metric !== 'none') ? 'mid' : 'low';
  return {
    available: true,
    week: { visitors: weekVisitors, pageviews: weekPageviews },
    monthly,
    gates,
    nextGate: nextGate && {
      id: nextGate.id,
      name: nextGate.name,
      metric: nextGate.metric,
      needs: nextGate.needs,
      has: nextGate.has,
      multiple: nextGate.multiple,
    },
    monthlyRevenue,
    noTraffic: weekVisitors === 0 && weekPageviews === 0,
    payoutBand,
    monthsToFirstPayout:
      monthlyRevenue[payoutBand] > 0
        ? Math.ceil(config.payoutThreshold / monthlyRevenue[payoutBand])
        : null,
    payoutThreshold: config.payoutThreshold,
    rpm: {
      label: RPM_LABEL,
      low: config.rpm.low,
      mid: config.rpm.mid,
      high: config.rpm.high,
      unit: config.rpm.unit,
    },
    checkedOn: config.checkedOn,
    note: "Estimates from one week. The pageviews are the raw count, visitors stand in for sessions, and the revenue bands are assumed planning ranges, not a forecast (see ad-networks.json). Nothing here says ads should run: that is the owner's decision.",
  };
}

/** The one line that says where the site stands: no traffic, the nearest gate, or nothing left to reach. */
function closingLine({ noTraffic, nextGate }) {
  if (noTraffic) return 'No traffic yet, so no gate with a minimum is met.';
  if (!nextGate) return 'Every gate that is open to this site is met.';
  if (nextGate.multiple === null) {
    return `Next gate: ${nextGate.name}. There is nothing to measure it against yet.`;
  }
  return `Next gate: ${nextGate.name}, at ${nextGate.multiple} times today's traffic.`;
}

export function readinessMarkdown(result) {
  if (!result.available) return result.note;
  const money = (n) => `$${n.toFixed(2)}`;
  const { monthly, monthlyRevenue: rev } = result;
  return [
    `About ${monthly.pageviews} pageviews and ${monthly.visitors} visitors a month (from one week: ${result.week.pageviews} and ${result.week.visitors}).`,
    `On ${result.rpm.label} ($${result.rpm.low} to $${result.rpm.high} per 1,000 pageviews), display ads would earn about ${money(rev.low)} to ${money(rev.high)} a month, ${money(rev.mid)} in the middle case.`,
    '',
    "| Network | Asks for | We have | Times today's traffic | Open to us |",
    '|---|---|---|---|---|',
    ...result.gates.map((g) => {
      const asks =
        g.metric === 'none'
          ? 'no traffic minimum'
          : `${g.needs} ${g.metric === 'annualAdRevenue' ? 'dollars a year' : `${g.metric} a month`}`;
      const open = g.blocked ? `no: ${g.blocked}` : g.met ? 'yes' : 'not yet';
      const times = g.metric === 'none' ? '' : (g.multiple ?? 'nothing to measure');
      return `| ${g.name} | ${asks} | ${g.metric === 'none' ? '' : g.has} | ${times} | ${open} |`;
    }),
    '',
    closingLine(result),
    result.monthsToFirstPayout === null
      ? 'No payout date: nothing is earned without traffic.'
      : `Months to a first payout of $${result.payoutThreshold}, on the ${result.payoutBand} band: ${result.monthsToFirstPayout}.`,
    result.note,
  ].join('\n');
}
