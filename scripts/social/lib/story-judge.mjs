// The independent judge for a daily story. It SEES the still, in full and at phone size.
// The rules are the carousel judge's (lib/carousel-judge.mjs).
import { fileURLToPath } from 'node:url';
import { drawnPrompt } from './carousel-judge.mjs';
import { assertApproved } from './carousel-lane.mjs';
import { resolveImageBytes } from './image-ledger.mjs';
import { askVisualJudge, readSources } from './reel-judge.mjs';
import { readPosted } from './story-facts.mjs';
import { validateStoryItem } from './story-item.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const PROMPT = drawnPrompt('This post is a STORY: one still, gone after 24 hours. Both attached images show the same still, in full and at phone size. It has no caption: the text given as the caption is the list of words on the still. Most of them are copied or fixed and meant to be plain, so judge by whether a fan would be glad to see this still. It may ask for a reply; it cannot have a link or a poll.', 'still');

export async function storyEvidence(item, { root = ROOT, read = resolveImageBytes, sources = readSources } = {}) {
  const findings = validateStoryItem(item);
  if (findings.length) throw new Error(findings.join(' '));
  const [still] = assertApproved(item, [await read(item.media[0], { root })]);
  const { default: sharp } = await import('sharp');
  const { post } = item.slides[0];
  const told = item.sources.length ? await sources(item.sources) : '';
  return { sheets: [still, await sharp(still).resize(390).jpeg({ quality: 85 }).toBuffer()], sourceText: post ? `${told}\nTHE POST IT POINTS TO:\n${readPosted(root).records.get(post)?.body}` : told };
}
export const judgeStory = (item, { root, evidence = (i) => storyEvidence(i, { root }), ...options } = {}) =>
  askVisualJudge(item, { ...options, evidence, noun: 'story', prompt: PROMPT, platform: () => `24-hour story for ${item.targets.join(', ')}`, words: () => `WORDS ON THE STILL:\n${item.body}` });
