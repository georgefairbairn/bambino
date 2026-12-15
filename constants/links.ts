/**
 * Where partner invites send people to get the app (#572). It's a redirect on
 * bambinobaby.xyz (website/src/_redirects), so it can point Android phones at
 * Google Play once that listing is live, without an app update. A partner may
 * not have the same kind of phone as the person inviting them.
 */
export const DOWNLOAD_URL = 'https://bambinobaby.xyz/app';

/** Legal and support pages on bambinobaby.xyz (built from website/src/*.md). */
export const PRIVACY_URL = 'https://bambinobaby.xyz/privacy/';
export const TERMS_URL = 'https://bambinobaby.xyz/terms/';
export const SUPPORT_URL = 'https://bambinobaby.xyz/support/';

/**
 * Single source of truth for the partner invite text. Three call sites share
 * it (profile share row, onboarding slide, invite nudge) — keep it here so the
 * copy can't drift between them.
 */
export function buildInviteMessage(shareCode: string): string {
  return (
    `I'm using Bambino to pick a baby name with you. Download it here: ${DOWNLOAD_URL}` +
    `\n\nThen enter my code to link up: ${shareCode}`
  );
}

/** Website home, linked from shared name lists so family and friends can find the app. */
export const SHARE_LINK = 'bambinobaby.xyz';

/** Closing line on every shared name list or chosen name (#594). */
export const SHARE_SIGNOFF = `Bambino helps couples choose a baby name together: ${SHARE_LINK}`;
