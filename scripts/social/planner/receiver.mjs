// Is anybody there to take a finished reel? The format planner (social-format-planner.yml) turns it into a draft PR, and
// only while a reel may become one. Without it a reel would be filmed, remembered as made and lost, and a script for a
// date with it for the year. So this is asked before anything is filmed or remembered; a rehearsal does not need it.
// No package and no file that is not in git may be needed for it: due.mjs asks this before anything is installed.
import { readFileSync } from 'node:fs';
import { LANE_SWITCHES, mayOpen } from '../lib/made-by.mjs';
import { REEL_PLAN_ACCEPTED } from '../lib/reel-policy.mjs';

export const RECEIVER_SWITCH = 'SOCIAL_FORMAT_PLANNER_ENABLED';
/** The repo variables that have to be on for a reel to get anywhere. */
export const RECEIVER_SWITCHES = [RECEIVER_SWITCH, LANE_SWITCHES.reel];
const PARAMS = new URL('../../../social/strategy-params.json', import.meta.url);
const readParams = () => JSON.parse(readFileSync(PARAMS, 'utf8'));

/** Null when a finished reel would become a draft now; else why not, in plain words. */
export function noReceiver({ params = readParams(), env = process.env, accepted = REEL_PLAN_ACCEPTED, may = mayOpen } = {}) {
  const why = [];
  if (env[RECEIVER_SWITCH] !== 'true') why.push(`${RECEIVER_SWITCH}, which opens its draft, is off`);
  if (!may('reel', params, env)) {
    const lane = [
      !accepted && 'the owner has not accepted the plan (REEL_PLAN_ACCEPTED)',
      !params.media.allowedKinds.includes('reel') && '"reel" is not in media.allowedKinds',
      env[LANE_SWITCHES.reel] !== 'true' && `${LANE_SWITCHES.reel} is off`,
    ].filter(Boolean);
    why.push(...(lane.length ? lane : ['a reel may not become a draft']));
  }
  return why.length ? `no reel can become a draft now: ${why.join('; ')}` : null;
}
