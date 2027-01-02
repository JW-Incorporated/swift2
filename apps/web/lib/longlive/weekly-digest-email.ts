import { CANONICAL_ORIGIN } from '../canonical-origin';
import { DAILY_GAME_NAME, DAILY_GAME_PATH } from './daily-game';
import { storyPath } from './findable-paths';
import { ON_THIS_DAY_PATH, onThisDayPath } from './on-this-day-paths';
import { releaseKindLabel } from './on-this-day-meta';
import {
  NEWSLETTER_NAME,
  NEWSLETTER_PATH,
  yearsAgoLabel,
  type DigestDay,
  type WeeklyDigest,
} from './weekly-digest';

// The weekly email's words (docs/specs/2026-12-24-audience.md §4): the digest
// model as Markdown, which the email service turns into the message. Every
// link is tagged so a visit from the email can be told from any other. The
// unsubscribe link and the postal address are added by the email service on
// every message; nothing here stands in for them.

/** What every link in the email carries, and the tag the page's own links use to count clicks. */
export const EMAIL_TAG = 'utm_source=newsletter&utm_medium=email&utm_campaign=weekly';

export const emailLink = (path: string) =>
  `${CANONICAL_ORIGIN}${path}${path.includes('?') ? '&' : '?'}${EMAIL_TAG}`;

/**
 * Markdown-safe text: a headline with a bracket or an asterisk must not become markup, and a brace
 * must not open a template tag in the email service.
 */
export const md = (text: string) => text.replace(/([\\`*_[\]<>#|~{}])/g, '\\$1');

const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

export const FAN_MADE_LINE =
  'Long Live is an unofficial fan project. It is not affiliated with, endorsed by, or connected to Taylor Swift or her team.';

function dayLines(day: DigestDay): string[] {
  const page = emailLink(onThisDayPath(day.day.slug));
  const lines = [`### ${day.weekday}, ${day.day.label}`, ''];
  for (const moment of day.moments) {
    lines.push(`- **${moment.year}** · [${md(moment.title)}](${emailLink(storyPath(moment.key))}) · ${md(moment.eraName)}`);
  }
  for (const release of day.releases) {
    lines.push(`- **${release.date.slice(0, 4)}** · ${md(release.title)} came out (${releaseKindLabel(release.kind)})`);
  }
  if (day.nights > 0) lines.push(`- ${plural(day.nights, 'tour night')} on this date`);
  const rest = day.more > 0 ? `${plural(day.more, 'more moment')} and the full list` : 'The full list';
  lines.push('', `[${rest} for ${day.day.label}](${page})`, '');
  return lines;
}

export interface DigestEmail {
  week: string;
  subject: string;
  /** Markdown. */
  body: string;
  sendable: boolean;
}

export function digestEmail(digest: WeeklyDigest): DigestEmail {
  const { lead } = digest;
  const lines = [
    `# This week in Taylor Swift history`,
    '',
    `**${digest.range}** · ${NEWSLETTER_NAME} · fan-made`,
    '',
  ];
  if (lead) {
    lines.push(
      `## ${yearsAgoLabel(lead.yearsAgo)}, on ${lead.day.label}: ${md(lead.title)}`,
      '',
      ...(lead.summary ? [md(lead.summary), ''] : []),
      `[Read the story](${emailLink(storyPath(lead.key))})`,
      '',
    );
  }
  lines.push('## Day by day', '');
  for (const day of digest.days) lines.push(...dayLines(day));
  if (digest.fresh.length > 0) {
    lines.push('## New in the vault', '');
    for (const story of digest.fresh) {
      lines.push(`- [${md(story.title)}](${emailLink(storyPath(story.key))}) · ${md(story.dateLabel)}`);
    }
    if (digest.freshMore > 0) lines.push(`- and ${digest.freshMore} more on [the site](${emailLink('/')})`);
    lines.push('');
  }
  lines.push(
    '## While you are here',
    '',
    `- [${DAILY_GAME_NAME}](${emailLink(DAILY_GAME_PATH)}): five moments to put in order, new every day`,
    `- [Find your birthday in Taylor Swift history](${emailLink(ON_THIS_DAY_PATH)})`,
    '',
    '---',
    '',
    `You are getting this because you signed up at ${CANONICAL_ORIGIN.replace('https://', '')}${NEWSLETTER_PATH}. ${FAN_MADE_LINE}`,
    '',
  );
  return { week: digest.week, subject: digest.subject, body: lines.join('\n'), sendable: digest.sendable };
}
