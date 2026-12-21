/**
 * Where partner invites send people to get the app (#572). It's a redirect on
 * bambinobaby.xyz (website/netlify/edge-functions/app-link.js), so it can point Android phones at
 * Google Play once that listing is live, without an app update, and tags the
 * App Store visit with ct=invite so invites show up as their own channel. A partner may
 * not have the same kind of phone as the person inviting them.
 */
export const DOWNLOAD_URL = 'https://bambinobaby.xyz/invite';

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

/**
 * Share card links (#625). bambinobaby.xyz/c/<kind> is a page whose preview
 * image is the couple's name card, so chats show the card and family can tap
 * through to the site. The site only renders names from Bambino's pool.
 *
 *   name: the name they chose, and how many names they swiped (count)
 *   pick: their top two or three, for family to vote on
 *   list: their shortlist, up to five, and how many matches they have (count)
 */
export type ShareCardKind = 'name' | 'pick' | 'list';

export function shareCardUrl(kind: ShareCardKind, names: string[], count?: number): string {
  const query = `n=${names.map(encodeURIComponent).join(',')}`;
  const counted = count && count > 0 ? `&s=${Math.round(count)}` : '';
  return `https://bambinobaby.xyz/c/${kind}?${query}${counted}`;
}

/** The text and link for sharing the name a couple chose. */
export function buildChosenNameShare(name: string, swipeCount?: number): string {
  return `We've found our name: ${name}.\n\n${shareCardUrl('name', [name], swipeCount)}`;
}
