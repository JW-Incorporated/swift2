// Who said what about a build, pure (#7505). One rule above all: once a person
// with write access objects, on the ticket or on the PR, only a person with
// write access can take it back. Nothing a bot posts later counts.
export const WRITE_ROLES = new Set(['admin', 'maintain', 'write']);

const APPROVES = /^\s*plan approved[ \t]*(?:[.!—–:-]|\r?\n|$)/i;
const OBJECTS = /^\W*(?:no|nope|stop|don['’]?t|do not|hold|wait|veto|reject(?:ed)?|cancel(?:led)?|not (?:now|this|yet))\b/im;

/** Comments, reviews and review comments as one timeline. An approving review
 * says nothing against the PR, so it is left out. */
export function timeline({ ticket = [], thread = [], reviews = [], inline = [] }, until) {
  const entry = (onPr) => (c) => ({ user: c?.user, body: String(c?.body ?? ''), at: c?.submitted_at ?? c?.created_at, app: c?.performed_via_github_app, onPr });
  const all = [...ticket.map(entry(false)), ...[...thread, ...reviews.filter((r) => !['APPROVED', 'PENDING'].includes(r?.state)), ...inline].map(entry(true))];
  return all.filter((e) => !until || !(Date.parse(e.at) > Date.parse(until))).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** `none` | `approved` | `commented` | `unknown` (a role could not be checked).
 * `objected` is for tickets that need no approval: a plain no, or anything said
 * on the PR or after it was opened. */
export function ownerSays(entries, roles, prCreatedAt) {
  let state = 'none';
  let objected = false;
  for (const e of entries) {
    if (e.user?.type === 'Bot') continue;
    const role = roles[e.user?.login ?? ''];
    if (role === undefined) return { state: 'unknown', objected: true };
    if (!WRITE_ROLES.has(role)) continue;
    const yes = APPROVES.test(e.body) && !e.app;
    state = yes ? 'approved' : 'commented';
    if (yes) objected = false;
    else if (e.onPr || OBJECTS.test(e.body) || Date.parse(e.at) > Date.parse(prCreatedAt)) objected = true;
  }
  return { state, objected };
}

/** True only when the last thing done to the label was a person with write
 * access taking it off. */
export function personLiftedHold(events, roles) {
  const last = events.filter((e) => ['labeled', 'unlabeled'].includes(e?.event) && e.label?.name === 'hold').at(-1);
  return last?.event === 'unlabeled' && last.actor?.type === 'User' && !last.performed_via_github_app && WRITE_ROLES.has(roles[last.actor.login]);
}
