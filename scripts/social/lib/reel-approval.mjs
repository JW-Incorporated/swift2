// How a reel, a carousel or a daily story gets approved: the owner on the message that holds its
// video or pictures, the first ones of each format himself, after that Tree as well. A plan he has not answered yet;
// lib/reel-policy.mjs holds the switch. docs/social/reels.md.
import { DISCORD_MESSAGE_HARD_CAP, buildRefUrl, escapeFences, neutralizeRefLikeLines } from './approval-text.mjs';
import { neutralizeMentions } from '../../community/discord-delivery.mjs';
import { SOCIAL_APPROVERS } from './approvers.mjs';
import { MEDIA_BASE_URL, approvalStatus } from './queue.mjs';
import { slidePictureName, validateCarouselItem } from './carousel-item.mjs';
import { downloadSlides } from './carousel-pictures.mjs';
import { REEL_TARGETS, SHOWN, hasOwnLane, reelAssetName, reelDeadline, validateReelItem } from './reel-item.mjs';
import { ownerOnlyReel } from './owner-only-reels.mjs';
import { OWNER_APPROVES_FIRST, REEL_APPROVERS, REEL_PLAN_ACCEPTED } from './reel-policy.mjs';
import { downloadReel } from './reel-store.mjs';
import { headsUpLine } from './approval-post.mjs';
import { validateStoryItem } from './story-item.mjs';

/** What differs between the formats. `files` = what the owner gets to see, as Discord must hold it; no name twice. A new format needs an entry here and in SHOWN. */
const FORMATS = {
  reel: {
    idOf: (item) => item.reelId,
    validate: validateReelItem,
    size: (item) => `${Math.round(item.video.durationSec)} s`,
    type: 'video/mp4',
    files: (item) => [{ name: reelAssetName(item), size: item.video.bytes }],
    load: async (item, _ref, download = downloadReel) => [await download(item)],
  },
  carousel: {
    idOf: (item) => item.pieceId,
    validate: validateCarouselItem,
    size: (item) => `${item.slides.length} pictures`,
    type: 'image/jpeg',
    files: (item) => item.slides.map((s, i) => ({ name: slidePictureName(item, i), size: s.bytes })),
    load: (item, ref, download = downloadSlides) => download(item, { ref }),
  },
  story: {
    idOf: (item) => item.pieceId,
    validate: validateStoryItem,
    size: () => 'one still, gone after 24 hours',
    type: 'image/jpeg',
    files: (item) => [{ name: slidePictureName(item, 0), size: item.slides[0].bytes }],
    load: (item, ref, download = downloadSlides) => download(item, { ref }),
    times: (from, until) => `Planned for ${from}. Approve it at least 2 hours before ${until}: stamp, tests and sending need that time, and after it the story is never sent.\nThe words on the still (a story has no caption):`,
    // Passed peer review: nobody has to approve it, so the line only says when it is too late.
    passed: (from, until) => `Planned for ${from}. After ${until} it is never sent.\nThe words on the still (a story has no caption):`,
  },
};

const EMBED_MAX = 4096; // Discord's limit for the text under the caption

/** Every order of every non-empty set of platforms: a posted record does not keep `targets`, and the signature covers them. */
const TARGET_LISTS = (function lists(left) {
  return left.flatMap((t) => [[t], ...lists(left.filter((o) => o !== t)).map((rest) => [t, ...rest])]);
})(REEL_TARGETS);

/** Is this posted record a piece the owner approved himself, on the message with its files? Proven by his signature. */
export function ownerApproved(record, key) {
  if (!key || !hasOwnLane(record) || record.approval?.v !== 5) return false;
  const { platform, ...rest } = record;
  const item = Object.fromEntries(Object.entries(rest).filter(([k]) => !['postedAt', 'platformPostId', 'url'].includes(k)));
  return TARGET_LISTS.some((targets) => targets.includes(platform) && approvalStatus({ ...item, targets }, { approvers: SOCIAL_APPROVERS, key }).ok);
}

/**
 * Null when Tree may approve a piece of this `kind` now, else `{ reason, wait }`; `wait` = nothing is wrong, it is
 * the owner's turn. `posted` are the records of social/posted on main. A piece on three platforms counts once, and only for its own format.
 * `peerReviewed`: the stamp will be a peer-review one (docs/decisions.md 2026-12-17), which replaces the owner's first approvals;
 * a claim and a hand-made exception still wait for him.
 */
export function treeReelRefusal({ kind = 'reel', claims = false, ownerOnly = false, posted, key, judgeKey, peerReviewed = false }) {
  if (!REEL_PLAN_ACCEPTED) return { wait: false, reason: `a ${kind} is not approved by this workflow; nobody has decided yet that it may be` };
  if (!judgeKey) return { wait: false, reason: `a ${kind} needs the independent judge, and SOCIAL_JUDGE_KEY is missing` };
  if (claims) return { wait: true, reason: 'waiting for the owner: it backs a big claim with quotes, and only he may approve that' };
  if (ownerOnly) return { wait: true, reason: `waiting for the owner: this ${kind} was made by hand under an exception, and only he may approve it` };
  if (peerReviewed) return null;
  // His yes to a hand-made exception says nothing about what the planner makes, so it does not bring Tree's turn closer.
  const pieces = new Set(posted.filter((r) => r.mediaKind === kind && !ownerOnlyReel(r) && ownerApproved(r, key)).map(FORMATS[kind].idOf));
  if (pieces.size >= OWNER_APPROVES_FIRST[kind]) return null;
  return { wait: true, reason: `waiting for the owner: he approves the first ${OWNER_APPROVES_FIRST[kind]} ${kind === 'story' ? 'stories' : `${kind}s`} himself with a ✅ in Discord, and ${pieces.size} of them have been posted` };
}

/**
 * Does this message hold exactly the files of this piece, whole? Found by name, since nothing promises the order of
 * Discord's list. A name holds the slide's number and part of its hash, so a picture under another number never fits.
 */
const holds = (message, item) => {
  const want = FORMATS[item.mediaKind].files(item);
  const got = message?.attachments;
  return Array.isArray(got) && got.length === want.length && want.every((f) => got.some((a) => a?.filename === f.name && a.size === f.size));
};
/** The same for the answer to a message that was just sent. */
export const keptWhole = (message, piece) => holds(message, piece.item);

/** The hash of what this Discord message shows, if it is exactly the files of `item`; else null. Read from the message itself, every time. */
export function shownOnMessage(message, item) {
  if (!hasOwnLane(item) || FORMATS[item.mediaKind].validate(item).length || !holds(message, item)) return null;
  return SHOWN[item.mediaKind].hash(item);
}

const elsewhere = (noun, field) => `a ${noun} is approved only with a ✅ on its own message, the one that holds its ${field}`;
const changedFile = (noun, field) => `the ${field === 'video' ? 'video file' : field} on its message ${field === 'pictures' ? 'do' : 'does'} not have the name or size of this ${noun}, so your ✅ there does not count. Discord may have changed the file. The ${noun} needs a new message: the daily digest sends one, or it comes at once when somebody starts social-approval-notify for this PR (GitHub, Actions, "Run workflow", the PR number). If the new one is refused too, Discord always changes it and the check in lib/reel-approval.mjs needs a look`;

/**
 * The entries of classifyTarget (lib/feedback.mjs) as they count for a reel, a carousel or a story. Two things are dropped
 * before classifying: what others than REEL_APPROVERS did (classifying names one approver, and somebody else's earlier
 * ✅ would hide his), and every ✅ and ✏️ on a message that is for several items or does not hold exactly its files.
 * His ❌ or reply counts on any message. `ignored` = why his ✅ here does not count, for the notice. `itemAt(sha)` = the draft as it was when the message was sent.
 */
export function reelEntries(entries, itemAt) {
  const his = (id) => REEL_APPROVERS.includes(id);
  return entries.map((e) => {
    const item = itemAt(e.sha);
    const shown = e.multi ? null : shownOnMessage(e.message, item);
    const reactions = Object.fromEntries(Object.entries(e.reactions ?? {}).map(([k, ids]) => [k, ids.filter(his)]));
    const noun = hasOwnLane(item) ? item.mediaKind : 'reel';
    const own = !e.multi && e.message?.attachments?.length === (noun === 'carousel' ? item.media?.length : 1);
    const ignored = !shown && reactions.approvedBy?.length ? (own ? changedFile : elsewhere)(noun, SHOWN[noun].field) : null;
    return { ...e, shown, ignored, reactions: shown ? reactions : { ...reactions, approvedBy: [], editedBy: [] }, replies: (e.replies ?? []).filter((r) => his(r.authorId)) };
  });
}

/** The approval message of one piece: what it is, when it goes out, the caption, what backs it, and (added by `reelForm`) its video or pictures. */
export function buildReelMessage(draft, pr, { headSha }) {
  const { file, ...item } = draft;
  const noun = item.mediaKind;
  const format = FORMATS[noun];
  const findings = format.validate(item, { file: String(file).replace('social/queue/', '') });
  if (findings.length) throw new Error(`no approval message for a ${noun} that is not sound: ${findings.join(' ')}`);
  if (!/^[0-9a-f]{40}$/.test(String(headSha))) throw new Error('approval post needs a 40-hex head sha');
  const plain = (text) => neutralizeRefLikeLines(escapeFences(neutralizeMentions(text)));
  const when = (ms) => `<t:${Math.floor(ms / 1000)}:f>`; // Discord shows it in the reader's own time
  const headsUp = headsUpLine([item], { from: noun !== 'story' });
  const content = [
    ...(headsUp ? [headsUp] : []),
    `${noun.toUpperCase()}, ${format.size(item)}, for ${item.targets.join(', ')}`,
    ((headsUp ? format.passed : format.times) ?? ((from, until) => `Goes out in the first free slot from ${from}. Valid until ${until}; after that it is never posted.`))(when(Date.parse(item.scheduledAt)), when(reelDeadline(item))),
    '```', plain(item.body), '```',
  ].join('\n');
  // What he cannot read in full he cannot approve, so it is refused and not cut.
  if (content.length > DISCORD_MESSAGE_HARD_CAP) throw new Error(`the caption does not fit in one message (${content.length} characters)`);
  const link = (id) => `[${neutralizeMentions(id).replace(/[[\]()`\s]+/g, ' ')}](${MEDIA_BASE_URL}/?item=${encodeURIComponent(id).replace(/[()]/g, (c) => (c === '(' ? '%28' : '%29'))})`;
  const needed = [
    // Whether these quotes prove the claim is his call, so he sees them all.
    ...(item.claims ?? []).map((c) => plain(`Claim "${c.word}", backed by: ${c.quotes.map((q) => `"${q}"`).join(', ')}`)),
    item.sources.length ? `Made from: ${item.sources.map(link).join(', ')}` : 'Made from: no story, only fixed words.',
  ].join('\n');
  if (needed.length > EMBED_MAX) throw new Error('the source stories and claims do not fit in one message');
  const alts = item.altText?.length ? `\n\nAlt texts:\n${item.altText.map((t, i) => `${i + 1}. ${plain(t)}`).join('\n')}` : '';
  const left = '\n\nThe alt texts are too long to show here. They are in the draft.';
  const description = needed + (needed.length + alts.length <= EMBED_MAX ? alts : needed.length + left.length <= EMBED_MAX ? left : '');
  return { content, embeds: [{ url: buildRefUrl(pr.number, headSha, [file]), description }], reel: { noun, holds: SHOWN[noun].field, item, ref: headSha } };
}

/**
 * The request body with the video or every picture as a file, so that Discord shows them. The
 * bytes are checked against the hashes in the draft, which is what his ✅ signs.
 */
export async function reelForm(payload, { item, ref }, { download } = {}) {
  const { files, load, type } = FORMATS[item.mediaKind];
  const bytes = await load(item, ref, download);
  const form = new FormData();
  form.append('payload_json', JSON.stringify(payload));
  for (const [i, { name }] of files(item).entries()) form.append(`files[${i}]`, new Blob([bytes[i]], { type }), name);
  return form;
}
