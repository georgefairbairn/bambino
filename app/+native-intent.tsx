import { isSsoCallback } from '@/lib/deep-links';

/**
 * Rewrites deep links before expo-router sees them.
 *
 * Google sign-in opens a browser tab that ends on `bambino://sso-callback`.
 * On iOS the auth session swallows that URL, but on Android it also reaches
 * the router, which would open a route that doesn't exist: an "Unmatched
 * Route" screen right after signing in with Google (#574). The sign-in
 * screen's startSSOFlow call reads the URL itself, so the router ignores it.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  if (isSsoCallback(path)) {
    // A cold start from the callback (Android killed the app while the
    // browser was open) goes to the usual auth redirect.
    return initial ? '/' : null;
  }
  return path;
}
