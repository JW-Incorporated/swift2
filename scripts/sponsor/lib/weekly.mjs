// The sponsor tracker inside the weekly growth evidence (scripts/marjorie/growth-data.mjs), behind
// the repo variable SPONSOR_TRACKER_ENABLED. Off (unset, or anything but the exact text "true"),
// the evidence file is what it was before this lane existed. On, it gains one `sponsor` section,
// which explains itself, so no prompt needs to change. Spec: docs/specs/2026-12-24-sponsor.md.
import { metricsFrom } from './metrics.mjs';
import { buildTracker } from './tracker.mjs';

export const sponsorTrackerEnabled = (env = process.env) => env?.SPONSOR_TRACKER_ENABLED === 'true';

export const NOTE =
  'Distance to each creator program and sponsor tier, from committed follower snapshots (scripts/sponsor). ' +
  'If `fired` is empty, say nothing or one line. If it is not, name what fired in the review and file one issue for the owner: ' +
  'applying to a program, sending a media kit and taking a sponsor are the owner\'s calls (docs/specs/2026-12-24-sponsor.md).';

/** The short form the weekly review reads: what fired, the nearest open requirement, one row per program. */
export function weeklySponsorSection({ snapshots, postMetrics, programs }) {
  const t = buildTracker({ metrics: metricsFrom({ snapshots, postMetrics }), programs });
  return {
    note: NOTE,
    asOf: t.asOf,
    thresholdsCheckedOn: t.thresholdsCheckedOn,
    fired: t.fired,
    nearest: t.nearest && { program: t.nearest.program, label: t.nearest.label, current: t.nearest.current, target: t.nearest.target, share: t.nearest.share },
    programs: t.programs.map((p) => ({
      id: p.id,
      status: p.status,
      requirements: p.requirements.map((r) => ({ label: r.label, current: r.current, target: r.target, status: r.status })),
    })),
  };
}
