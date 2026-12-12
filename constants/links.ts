/**
 * Canonical App Store listing URL. When bambinobaby.xyz ships (separate plan),
 * this becomes a Universal Link that deep-links straight into the partner-link
 * flow with the code pre-filled.
 */
export const APP_STORE_URL = 'https://apps.apple.com/app/id6773164657';

/**
 * Legal and support pages on bambinobaby.xyz (built from website/src/*.md).
 * scripts/asc-release.mjs sets the same URLs on the App Store listing.
 */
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
    `I'm using Bambino to pick a baby name with you. Download it here: ${APP_STORE_URL}` +
    `\n\nThen enter my code to link up: ${shareCode}`
  );
}
