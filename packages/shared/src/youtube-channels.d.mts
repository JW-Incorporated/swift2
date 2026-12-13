export interface YouTubeChannel {
  channelId: string;
  name: string;
  handle: string;
  allUploads?: boolean;
  /** false = on the embed allowlist only; appearance discovery does not watch it. */
  discovery?: boolean;
  why: string;
}

export const CHANNELS: readonly YouTubeChannel[];

export function feedUrl(channelId: string): string;

export function titleNamesTaylor(title: string | null | undefined): boolean;

export function titleIsAboutTaylor(title: string | null | undefined): boolean;
