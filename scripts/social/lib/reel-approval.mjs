// How a reel gets approved: the owner on the message that holds its video, the
// first ones himself, after that Tree as well. A plan he has not answered yet;
// lib/reel-policy.mjs holds the switch. docs/social/reels.md.
import { DISCORD_MESSAGE_HARD_CAP, buildRefUrl, escapeFences, neutralizeRefLikeLines } from './approval-text.mjs';
import { neutralizeMentions } from '../../community/discord-delivery.mjs';
import { SOCIAL_APPROVERS } from './approvers.mjs';
import { MEDIA_BASE_URL, approvalStatus } from './queue.mjs';
import { REEL_TARGETS, isReelItem, reelAssetName, reelDeadline, reelPosterPath, validateReelItem } from './reel-item.mjs';
import { OWNER_APPROVES_FIRST, REEL_APPROVERS, REEL_PLAN_ACCEPTED } from './reel-policy.mjs';
import { downloadReel } from './reel-store.mjs';

/** Every order of every non-empty set of platforms: a posted record does not keep `targets`, and the signature covers them. */
const TARGET_LISTS = (function lists(left) {
  return left.flatMap((t) => [[t], ...lists(left.filter((o) => o !== t)).map((rest) => [t, ...rest])]);
})(REEL_TARGETS);

/** Is this posted record a reel the owner approved himself, on the message with its video? Proven by his signature. */
export function ownerApproved(record, key) {
  if (!key || !isReelItem(record) || record.approval?.v !== 5) return false;
  const { platform, ...rest } = record;
  const item = Object.fromEntries(Object.entries(rest).filter(([k]) => !['postedAt', 'platformPostId', 'url'].includes(k)));
  return TARGET_LISTS.some((targets) => targets.includes(platform) && approvalStatus({ ...item, targets }, { approvers: SOCIAL_APPROVERS, key }).ok);
}

/**
 * Null when Tree may approve a reel now, else `{ reason, wait }`; `wait` = nothing is wrong, it is
 * the owner's turn. `posted` are the records of social/posted on main. A reel on three platforms counts once.
 */
export function treeReelRefusal({ posted, key, judgeKey }) {
  if (!REEL_PLAN_ACCEPTED) return { wait: false, reason: 'a reel is not approved by this workflow; nobody has decided yet that it may be' };
  if (!judgeKey) return { wait: false, reason: 'a reel needs the independent judge, and SOCIAL_JUDGE_KEY is missing' };
  const pieces = new Set(posted.filter((r) => ownerApproved(r, key)).map((r) => r.reelId));
  if (pieces.size >= OWNER_APPROVES_FIRST) return null;
  return { wait: true, reason: `waiting for the owner: he approves the first ${OWNER_APPROVES_FIRST} reels himself with a ✅ in Discord, and ${pieces.size} of them have been posted` };
}

/** The hash of the video this Discord message holds, if it is the one of `item`; else null. Read from the message itself, every time. */
export function videoOnMessage(message, item) {
  const files = message?.attachments;
  if (!isReelItem(item) || validateReelItem(item).length || !Array.isArray(files) || files.length !== 1) return null;
  return files[0].filename === reelAssetName(item) && files[0].size === item.video.bytes ? item.video.sha256 : null;
}

const ELSEWHERE = 'a reel is approved only with a ✅ on its own message, the one that holds its video';
const CHANGED = 'the video file on its message does not have the name or size of this reel, so your ✅ there does not count. Discord may have changed the file. The reel needs a new message: the daily digest sends one, or it comes at once when somebody re-runs the last social-approval-notify run of this PR (GitHub, Actions, "Re-run all jobs"). If the new one is refused too, Discord always changes it and the check in lib/reel-approval.mjs needs a look';

/**
 * The entries of classifyTarget (lib/feedback.mjs) as they count for a reel. Two things are dropped before
 * classifying: what others than REEL_APPROVERS did (classifying names one approver, and somebody else's earlier
 * ✅ would hide his), and every ✅ and ✏️ on a message that is for several items or does not hold this video.
 * His ❌ or reply counts on any message. `ignored` = why his ✅ here does not count, for the notice. `itemAt(sha)` = the draft as it was when the message was sent.
 */
export function reelEntries(entries, itemAt) {
  const his = (id) => REEL_APPROVERS.includes(id);
  return entries.map((e) => {
    const video = e.multi ? null : videoOnMessage(e.message, itemAt(e.sha));
    const reactions = Object.fromEntries(Object.entries(e.reactions ?? {}).map(([k, ids]) => [k, ids.filter(his)]));
    const own = !e.multi && e.message?.attachments?.length === 1;
    const ignored = !video && reactions.approvedBy?.length ? (own ? CHANGED : ELSEWHERE) : null;
    return { ...e, video, ignored, reactions: video ? reactions : { ...reactions, approvedBy: [], editedBy: [] }, replies: (e.replies ?? []).filter((r) => his(r.authorId)) };
  });
}

/** The approval message of one reel: what it is, when it goes out, the caption, its stories, and (added by `reelForm`) the video itself. */
export function buildReelMessage(draft, pr, { headSha }) {
  const { file, ...item } = draft;
  const findings = validateReelItem(item, { file: String(file).replace('social/queue/', '') });
  if (findings.length) throw new Error(`no approval message for a reel that is not sound: ${findings.join(' ')}`);
  if (!/^[0-9a-f]{40}$/.test(String(headSha))) throw new Error('approval post needs a 40-hex head sha');
  const caption = neutralizeRefLikeLines(escapeFences(neutralizeMentions(item.body)));
  const when = (ms) => `<t:${Math.floor(ms / 1000)}:f>`; // Discord shows it in the reader's own time
  const content = [
    `REEL, ${Math.round(item.video.durationSec)} s, for ${item.targets.join(', ')}`,
    `Goes out in the first free slot from ${when(Date.parse(item.scheduledAt))}. Valid until ${when(reelDeadline(item))}; after that it is never posted.`,
    '```', caption, '```',
  ].join('\n');
  // What he cannot read in full he cannot approve, so it is refused and not cut.
  if (content.length > DISCORD_MESSAGE_HARD_CAP) throw new Error(`the caption does not fit in one message (${content.length} characters)`);
  const link = (id) => `[${neutralizeMentions(id).replace(/[[\]()`\s]+/g, ' ')}](${MEDIA_BASE_URL}/?item=${encodeURIComponent(id).replace(/[()]/g, (c) => (c === '(' ? '%28' : '%29'))})`;
  const description = `Made from: ${item.sources.map(link).join(', ')}`;
  if (description.length > 4096) throw new Error('the source stories do not fit in one message');
  return { content, embeds: [{ url: buildRefUrl(pr.number, headSha, [file]), description }], reel: { reelId: item.reelId, video: item.video, media: [reelPosterPath(item.reelId)] } };
}

/**
 * The request body with the video as a file, so that Discord shows a player. The
 * bytes are checked against the hash in the draft, which is what his ✅ signs.
 */
export async function reelForm(payload, reel, { download = downloadReel } = {}) {
  const form = new FormData();
  form.append('payload_json', JSON.stringify(payload));
  form.append('files[0]', new Blob([await download(reel)], { type: 'video/mp4' }), reelAssetName(reel));
  return form;
}
