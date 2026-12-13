// Who may approve a reel. Three values and nothing else, so that a change to one
// is easy to see. scripts/watchdog/approval-policy-check.mjs compares them, and
// SOCIAL_APPROVERS, with docs/decisions.md every day.

/** The owner's answer to the plan in docs/social/reels.md. False: no reel can be approved by anyone. */
export const REEL_PLAN_ACCEPTED = false;
/** So many reels the owner approves himself before Tree may. */
export const OWNER_APPROVES_FIRST = 5;
/**
 * Whose ✅ counts for a reel: only the founder who takes the decisions (the id that
 * scripts/marjorie/lib/chat-inbox.mjs names as the owner). Photos keep SOCIAL_APPROVERS.
 */
export const REEL_APPROVERS = ['discord:338508192755482626'];
