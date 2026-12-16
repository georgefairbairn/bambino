/**
 * Checks the sign-in token the Bambino app sends with its name-ideas email
 * requests (issue #682), so the app can subscribe the email on the person's
 * own account without a confirm-your-email step: Clerk has already verified
 * that address.
 *
 * The token is the app's Clerk "convex" JWT (RS256), checked against the
 * issuer's published keys. Only the production Clerk instance changes Resend;
 * tokens from the development instance (CI and E2E test accounts) are accepted
 * as a dry run so the app's flow can be tested without touching the real list.
 */
import { createPublicKey, verify } from 'node:crypto';

export const ISSUERS = {
  'https://clerk.bambinobaby.xyz': 'live',
  'https://assured-lobster-9.clerk.accounts.dev': 'dry-run',
};

const b64url = (s) => Buffer.from(s, 'base64url');
const keyCache = new Map();

async function signingKey(iss, kid, fetchImpl) {
  const id = `${iss}#${kid}`;
  if (!keyCache.has(id)) {
    const res = await fetchImpl(`${iss}/.well-known/jwks.json`);
    if (!res.ok) throw new Error(`JWKS ${res.status}`);
    for (const jwk of (await res.json()).keys ?? []) {
      keyCache.set(`${iss}#${jwk.kid}`, createPublicKey({ key: jwk, format: 'jwk' }));
    }
  }
  return keyCache.get(id) ?? null;
}

/**
 * { email, mode } for a valid token, or null. mode is 'live' or 'dry-run'.
 * fetchImpl and now are for tests.
 */
export async function readAppToken(token, { fetchImpl = fetch, now = Date.now() } = {}) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  let header, claims;
  try {
    header = JSON.parse(b64url(parts[0]).toString('utf8'));
    claims = JSON.parse(b64url(parts[1]).toString('utf8'));
  } catch {
    return null;
  }
  if (header.alg !== 'RS256' || !header.kid) return null;
  const mode = ISSUERS[claims.iss];
  if (!mode) return null;
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes('convex')) return null;
  const t = Math.floor(now / 1000);
  if (typeof claims.exp !== 'number' || claims.exp < t - 30) return null;
  if (typeof claims.nbf === 'number' && claims.nbf > t + 30) return null;

  const key = await signingKey(claims.iss, header.kid, fetchImpl);
  if (!key) return null;
  const ok = verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), key, b64url(parts[2]));
  if (!ok) return null;

  const email = typeof claims.email === 'string' ? claims.email.trim().toLowerCase() : '';
  if (!email || claims.email_verified === false) return null;
  return { email, mode };
}
