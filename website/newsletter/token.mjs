/**
 * Signed confirm-link tokens for the double opt-in. Nothing is stored until
 * the person taps the link: the token itself carries their email, where they
 * signed up and when, signed with NEWSLETTER_SECRET so it can't be forged.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export const TOKEN_DAYS = 7;

const b64 = (buf) => Buffer.from(buf).toString('base64url');
const sign = (secret, payload) => b64(createHmac('sha256', secret).update(payload).digest());

// `list` is which email they asked for: 'name-ideas' (the weekly email) or
// 'android' (one email when the Android app is out).
export function makeToken(
  secret,
  { email, source, wording, list = 'name-ideas', at = Date.now() },
) {
  const payload = b64(JSON.stringify({ e: email, s: source, w: wording, l: list, t: at }));
  return `${payload}.${sign(secret, payload)}`;
}

/** The token's contents, or null if it is forged, malformed or too old. */
export function readToken(secret, token, now = Date.now()) {
  const [payload, sig] = String(token ?? '').split('.');
  if (!payload || !sig) return null;
  const want = Buffer.from(sign(secret, payload));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  let data;
  try {
    data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
  if (typeof data?.e !== 'string' || typeof data.t !== 'number') return null;
  if (now - data.t > TOKEN_DAYS * 86400000 || data.t > now + 60000) return null;
  return {
    email: data.e,
    source: data.s ?? '',
    wording: data.w ?? '',
    list: data.l === 'android' ? 'android' : 'name-ideas',
    at: data.t,
  };
}

// Deliberately simple: one @, a dot in the domain, no spaces, sane length.
export const validEmail = (s) =>
  typeof s === 'string' && s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
