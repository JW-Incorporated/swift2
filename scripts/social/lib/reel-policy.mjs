// Who may approve a reel, a carousel or a story. Three values and nothing else, so that a change to one
// is easy to see. scripts/watchdog/approval-policy-check.mjs compares them, and
// SOCIAL_APPROVERS, with docs/decisions.md every day.

/** The owner's answer to the plan in docs/social/reels.md, for every format below: yes, 2026-12-14. False: none of them can be approved by anyone. */
export const REEL_PLAN_ACCEPTED = true;
/** So many of each format the owner approves himself before Tree may. Counted apart: his yes to reels says nothing about carousels. */
export const OWNER_APPROVES_FIRST = { reel: 5, carousel: 3, story: 5 };
/**
 * Whose ✅ counts for them: only the founder who takes the decisions (the id that
 * scripts/marjorie/lib/chat-inbox.mjs names as the owner). Photos keep SOCIAL_APPROVERS.
 */
export const REEL_APPROVERS = ['discord:338508192755482626'];
