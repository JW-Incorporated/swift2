// @swift2/shared — portable types + domain logic. No I/O; must stay
// platform-agnostic so both web and the future Expo app reuse it unchanged.

export * from './vault-types';
export * from './vault-nav';
export * from './vault-budget';
export * from './moment-load';
export * from './youtube';
export * from './current-types';
export * from './current-item-quality';
export * from './current-item-chips';
export * from './outlet-label';
export * from './refused-outlets';
export * from './image-url';
export * from './current-item-writing';
export * from './current-item-lead';
export * from './current-item-attribution';
export * from './current-item-voice';
export * from './voice/style-checks';
export * from './notifications-types';
export * from './device-registration';
export * from './notification-deep-links';
export * from './notification-links';
export * from './notification-digest-copy';
export * from './api';

/**
 * The aspects of Taylor's life the Vault classifies content into.
 * Kept here (shared, no I/O) so seed content, web, and mobile agree on the set.
 */
export const ASPECTS = ['music', 'fashion', 'travel', 'tours', 'relationship', 'business'] as const;

export type Aspect = (typeof ASPECTS)[number];

export function isAspect(value: string): value is Aspect {
  return (ASPECTS as readonly string[]).includes(value);
}
