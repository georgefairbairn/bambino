/**
 * Deep links the router should never open as a screen.
 *
 * Google sign-in (Clerk's useSSO) ends on `bambino://sso-callback`
 * (lib/sso.ts). On Android that URL also reaches expo-router as a deep link,
 * which would show an "Unmatched Route" screen (#574). The sign-in screen's
 * startSSOFlow call handles it, so app/+native-intent.tsx drops it.
 */
const SSO_CALLBACK = /^(?:[a-z][a-z0-9+.-]*:\/\/[^/?#]*\/?|\/)?(?:--\/)?sso-callback(?:[/?#]|$)/i;

export function isSsoCallback(path: string): boolean {
  return SSO_CALLBACK.test(path);
}
