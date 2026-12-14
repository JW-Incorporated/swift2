#!/usr/bin/env node
// Facebook group posts: plans, cards and the ledger. It never opens Facebook and never sends
// anything; a person presses Post. Design: docs/social/group-posts.md.
//
//   plan [--from YYYY-MM-DD] [--days 14] [--out plan.md]   what would come; writes no ledger
//   check                                                  which pieces no longer hold in today's archive
//   init [--again]                                         start the ledger; --again when the old one is lost
//   card [--page]                                          today's card, or the reasons for none; --page: shown by ./daily.mjs
//   recheck [--card ID]                                    may the card be posted now? exit 1 = no
//   record pressing --actor person [--card ID]             checks again, then notes that Post is about to be pressed
//   record pending|posted [--card ID]                      for the last card, on whatever day it is noted
//   record unused|unanswered [--card ID]                   a person says nothing went out / nobody said anything
//   record seen|unseen [--card ID]                         the page of the card was on the screen / it never was
//   record removed|resumed --group ID                      a group removed a post / a person has looked
//   record warning [--group ID] --note "..."               Facebook warned: stop for 72 hours at least
//   record cleared                                         a person has looked at the warning
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { runMain } from '../../lib/cli.mjs';
import { isMain } from '../../lib/is-main.mjs';
import { SEED_ROOT } from '../../lib/seed-moments.mjs';
import { PHOTO_LOOKS } from '../links/photos.mjs';
import { loadArchive } from '../links/stories.mjs';
import { buildPost, offeredEvent } from './build.mjs';
import { cardFile, CARD_ROUTE } from './card.mjs';
import { dayOf, weekday } from './days.mjs';
import { cardsDir, dataDir, ledgerPath, readLedger, record, startLedger } from './ledger.mjs';
import { stopReasons } from './limits.mjs';
import { PIECES } from './pieces.mjs';
import { pickCard, planDays } from './plan.mjs';
import { cardOf, MAY_PRESS, recheck } from './recheck.mjs';
import { groupById, loadGroups } from './registry.mjs';
import { switchReasons } from './switches.mjs';

const FOR_A_CARD = new Set(['seen', 'unseen', 'pressing', 'pending', 'posted', 'unused', 'unanswered']);

export const loadStories = async () => new Map((await loadArchive(SEED_ROOT, PHOTO_LOOKS)).map((story) => [story.slug, story]));

/** Two refusals that ./daily.mjs has to know. ./limits.mjs says the first one in the same words. */
export const HAS_CARD = 'has its card already';
export const NO_PIECE = 'a group is due, but no piece could be built';

const cardPath = (dir, day, extension) => path.join(cardsDir(dir), `${day}.${extension}`);

/** The offer of the card named with --card, or the last one. Its own day counts, not the day it is now. */
function offerOf(events, id) {
  const offer = events.findLast(({ event, postId }) => event === 'offered' && (id === undefined || postId === id));
  if (!offer) throw new Error(id ? `no card was offered as ${id}` : 'no card was offered yet');
  return offer;
}

/** The card as it lies on the disk: the steps and the messages from one file, the readable card from the other. */
export function savedCard(dir, { day, postId }) {
  const { card } = JSON.parse(readFileSync(cardPath(dir, day, 'json'), 'utf8'));
  if (card?.post?.postId !== postId) throw new Error(`the card of ${day} is not ${postId}`);
  return { ...card, file: readFileSync(cardPath(dir, day, 'md'), 'utf8') };
}

const refuse = (log, reasons) => {
  log('NO POST:');
  for (const reason of reasons) log(`- ${reason}`);
  return 1;
};

export const planText = (plan, groups) => plan.map(({ day, post }) => {
  const head = `## ${weekday(day)}, ${day}`;
  return post ? `${head}\n\n${cardFile(post, groupById(post.groupId, groups))}` : `${head}\n\nNo card.\n`;
}).join('\n');

/** Every wording of every piece, built for a group without limits on a day that fits it. */
export function checkPieces(stories, pieces = PIECES) {
  return pieces.flatMap((piece) => piece.wordings.map((_words, wording) => {
    const day = `2026-${piece.on ?? piece.season?.[0] ?? '06-15'}`;
    const group = { id: 'any', name: 'any group', state: 'active', rulesReadOn: day, rulesRead: 'full', site: 'no-rule-found', aiText: 'no-rule-found', language: 'en', everyDays: 7 };
    const events = piece.type === 'hello' ? [] : [1, 2, 3].map((n) => ({ event: 'offered', postId: `old-${n}`, groupId: 'any', pieceId: 'old', day: `2025-01-0${n}`, namesSite: false }));
    const { reasons } = buildPost({ group, groups: [group], piece, wording, day, now: Date.parse(`${day}T17:00:00Z`), events, stories, site: piece.type === 'site' });
    return { id: piece.id, wording, reasons };
  })).filter(({ reasons }) => reasons.length);
}

/** The whole tool behind its arguments. Everything that reads the world can be passed in. */
export async function run(args, { env = process.env, now = Date.now(), log = console.log, switches = switchReasons, stories = loadStories, groups: given = null, pieces = PIECES } = {}) {
  const [command, what] = args;
  const value = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
  const dir = dataDir(env);
  const today = dayOf(now);
  const at = new Date(now).toISOString();

  if (command === 'check') {
    const broken = checkPieces(await stories(), pieces);
    for (const { id, wording, reasons } of broken) log(`${id} (wording ${wording}): ${reasons.join('; ')}`);
    log(`${pieces.length} pieces, ${broken.length} wordings that cannot be used`);
    return broken.length ? 1 : 0;
  }
  if (command === 'init') {
    startLedger(dir, at, { again: args.includes('--again') });
    log(`The ledger is in ${dir}${args.includes('--again') ? '. If there was one before, nothing goes out for a week, and each group waits for "record resumed"' : ''}`);
    return 0;
  }

  const groups = given ?? loadGroups(dir);
  const lastLook = async (events, offer) => recheck({ card: savedCard(dir, offer), now, events, stories: await stories(), switches: switches(), groups, pieces });

  if (command === 'plan') {
    const text = planText(planDays({ from: value('--from') ?? today, days: Number(value('--days') ?? 14), events: existsSync(ledgerPath(dir)) ? readLedger(dir) : [], stories: await stories(), groups, pieces }), groups);
    if (value('--out')) writeFileSync(value('--out'), text);
    else log(text);
    return 0;
  }

  if (command === 'card') {
    const stop = switches();
    if (stop.length) return refuse(log, stop);
    const events = readLedger(dir);
    const stopped = stopReasons(events, now);
    if (stopped.length) return refuse(log, stopped);
    const hasCard = `${today} ${HAS_CARD}: ${cardPath(dir, today, 'md')}`;
    if (existsSync(cardPath(dir, today, 'json'))) return refuse(log, [hasCard]);
    const { post, refused, due } = pickCard({ day: today, now, events, stories: await stories(), groups, pieces });
    if (!post) return refuse(log, [...(due.length ? [NO_PIECE] : []), ...refused.map(({ group, piece, reasons }) => `${[group, piece].filter(Boolean).join(' / ')}: ${reasons.join('; ')}`)]);
    const { file, ...card } = cardOf(post, groupById(post.groupId, groups));
    const offered = { ...offeredEvent(post, at), ...(args.includes('--page') && { page: true }) };
    mkdirSync(cardsDir(dir), { recursive: true });
    // 'wx' fails when today has a card, so two runs at once cannot both offer one.
    try {
      writeFileSync(cardPath(dir, today, 'json'), JSON.stringify({ route: CARD_ROUTE, offered, card }, null, 2), { flag: 'wx' });
    } catch (error) {
      if (error.code === 'EEXIST') return refuse(log, [hasCard]);
      throw error;
    }
    record(dir, offered);
    writeFileSync(cardPath(dir, today, 'md'), file);
    log(`${file}\nSaved as ${cardPath(dir, today, 'md')}. Not sent: no sender is connected to ${CARD_ROUTE} yet.`);
    return 0;
  }

  if (command === 'recheck') {
    const events = readLedger(dir);
    const reasons = await lastLook(events, offerOf(events, value('--card')));
    if (reasons.length) return refuse(log, reasons);
    log('Everything holds. A person may press Post now.');
    return 0;
  }

  if (command === 'record') {
    const group = value('--group');
    if (group && !groupById(group, groups)) throw new Error(`unknown group "${group}"`);
    if (FOR_A_CARD.has(what)) {
      const events = readLedger(dir);
      const offer = offerOf(events, value('--card'));
      if (what === 'pressing') {
        if (!MAY_PRESS.has(value('--actor'))) return refuse(log, [`"${value('--actor') ?? 'nobody'}" may not press Post: only a person does`]);
        const reasons = await lastLook(events, offer);
        if (reasons.length) return refuse(log, reasons);
      }
      record(dir, { event: what, at, postId: offer.postId, groupId: offer.groupId });
    } else if (what === 'removed' || what === 'resumed') record(dir, { event: what, at, groupId: group });
    else if (what === 'cleared') record(dir, { event: what, at });
    else if (what === 'warning') record(dir, { event: what, at, groupId: group, note: value('--note') ?? '' });
    else throw new Error(`cannot record "${what}"`);
    if (what === 'warning') log('TELL THE PERSON WHO POSTS NOW: Facebook gave a warning. Every group post stops for 72 hours and until a person has cleared it, and the Page could be affected too.');
    else if (what === 'removed') log(`TELL THE PERSON WHO POSTS: ${groupById(group, groups).name} removed a post. It is paused until a person has looked, and so is every group with the same admin.`);
    else log(`Noted: ${what}.`);
    return 0;
  }
  throw new Error(`unknown command "${command}"`);
}

if (isMain(import.meta.url, process.argv[1])) runMain(() => run(process.argv.slice(2)), { name: 'group-posts' });
