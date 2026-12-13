// Who may approve a reel: the owner the first ones, after that Tree as well.
// A proposal the owner has not answered yet, so REEL_PLAN_ACCEPTED is false:
// Tree is refused and a reel gets no message with its video. docs/social/reels.md.
import { SOCIAL_APPROVERS } from './approvers.mjs';
import { DISCORD_MESSAGE_HARD_CAP, buildRefUrl, escapeFences, neutralizeRefLikeLines } from './approval-text.mjs';
import { neutralizeMentions } from '../../community/discord-delivery.mjs';
import { approvalStatus } from './queue.mjs';
import { REEL_TARGETS, isReelItem, reelAssetName, reelPosterPath, validateReelItem } from './reel-item.mjs';
import { downloadReel } from './reel-store.mjs';

/** The one switch of this plan. Only the owner's yes turns it on. */
export const REEL_PLAN_ACCEPTED = false;
export const OWNER_APPROVES_FIRST = 5;

/** Every order of every non-empty set of platforms: a posted record does not keep `targets`, and the signature covers them. */
const TARGET_LISTS = (function lists(left) {
  return left.flatMap((t) => [[t], ...lists(left.filter((o) => o !== t)).map((rest) => [t, ...rest])]);
})(REEL_TARGETS);

/** Is this posted record a reel the owner approved himself? Proven by his signature over this very content. */
export function ownerApproved(record, key) {
  if (!key || !isReelItem(record) || record.approval?.v === 4) return false;
  const { platform, ...rest } = record;
  const item = Object.fromEntries(Object.entries(rest).filter(([k]) => !['postedAt', 'platformPostId', 'url'].includes(k)));
  return TARGET_LISTS.some((targets) => targets.includes(platform) && approvalStatus({ ...item, targets }, { approvers: SOCIAL_APPROVERS, key }).ok);
}

/**
 * Null when Tree may approve a reel now, else the reason why not. `posted` are the
 * records of social/posted on main. A reel on three platforms counts once.
 */
export function treeReelRefusal({ posted, key, judgeKey, accepted = REEL_PLAN_ACCEPTED }) {
  if (!accepted) return 'a reel is not approved by this workflow; nobody has decided yet that it may be';
  if (!judgeKey) return 'a reel needs the independent judge, and SOCIAL_JUDGE_KEY is missing';
  const pieces = new Set(posted.filter((r) => ownerApproved(r, key)).map((r) => r.reelId));
  return pieces.size >= OWNER_APPROVES_FIRST ? null : `the owner approves the first ${OWNER_APPROVES_FIRST} reels himself; ${pieces.size} of them have been posted`;
}

/** The approval message of one reel: what it is, the caption, and (added by `attachReel`) the video itself. */
export function buildReelMessage(draft, pr, { headSha }) {
  const { file, ...item } = draft;
  const findings = validateReelItem(item, { file: String(file).replace('social/queue/', '') });
  if (findings.length) throw new Error(`no approval message for a reel that is not sound: ${findings.join(' ')}`);
  if (!/^[0-9a-f]{40}$/.test(String(headSha))) throw new Error('approval post needs a 40-hex head sha');
  const caption = neutralizeRefLikeLines(escapeFences(neutralizeMentions(item.body)));
  const content = [`REEL, ${Math.round(item.video.durationSec)} s, for ${item.targets.join(', ')}`, '```', caption, '```'].join('\n');
  // What he cannot read in full he cannot approve, so it is refused and not cut.
  if (content.length > DISCORD_MESSAGE_HARD_CAP) throw new Error(`the caption does not fit in one message (${content.length} characters)`);
  return { content, embeds: [{ url: buildRefUrl(pr.number, headSha, [file]), description: '​' }], reel: { reelId: item.reelId, video: item.video, media: [reelPosterPath(item.reelId)] } };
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
