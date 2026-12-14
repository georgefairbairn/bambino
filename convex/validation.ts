// Shared, dependency-free validation helpers used across Convex handlers.
// Kept in its own leaf module so both users.ts and partners.ts can import it
// without creating a circular dependency between them.

// #202: only accept profile image URLs hosted on Clerk's CDN. Clerk normally
// re-hosts SSO/uploaded avatars on its own CDN, but a custom URL set via
// Clerk's update API could point anywhere — and the partner's app loads it in
// an <Image>, leaking their IP/UA/timing to whoever controls the URL. We drop
// (not reject) a non-matching URL: some SSO providers briefly return a
// Google/Apple URL before Clerk re-hosts, and we'd rather show no avatar than
// throw on a legitimate sign-in.
const CLERK_IMAGE_URL_REGEX = /^https:\/\/(img\.)?clerk\.(com|services|dev)\//;

export function sanitizeImageUrl(imageUrl: string | undefined): string | undefined {
  if (!imageUrl) return undefined;
  return CLERK_IMAGE_URL_REGEX.test(imageUrl) ? imageUrl : undefined;
}

/**
 * True when a Clerk image URL is a photo the person chose (an upload or their
 * Google/Apple picture), false for Clerk's generated default avatar. Clerk's
 * img.clerk.com paths are base64 JSON whose "type" is "default" for the
 * generated one. Anything we can't read counts as not a photo, so the caller
 * falls back to initials rather than showing a grey placeholder.
 */
export function isChosenClerkPhoto(imageUrl: string | undefined | null): boolean {
  if (!imageUrl || !CLERK_IMAGE_URL_REGEX.test(imageUrl)) return false;
  try {
    const segment = new URL(imageUrl).pathname.split('/').filter(Boolean).pop() ?? '';
    const b64 = segment.replace(/-/g, '+').replace(/_/g, '/');
    const json = JSON.parse(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)));
    return typeof json?.type === 'string' && json.type !== 'default';
  } catch {
    return false;
  }
}
