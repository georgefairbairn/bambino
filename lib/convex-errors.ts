import { ConvexError } from 'convex/values';
import type { ConvexErrorCode, ConvexErrorData } from '@/convex/errors';

export interface DecodedConvexError {
  /** Present when the server threw a structured `ConvexError`. */
  code?: ConvexErrorCode;
  /** Always a clean, user-presentable string (never the raw Convex framing). */
  message: string;
}

/**
 * Normalize an unknown value thrown by a Convex mutation/query into a
 * `{ code, message }` the UI can switch on.
 *
 * - `ConvexError` with `{ code, message }` data → returns them verbatim so the
 *   caller can special-case predictable codes (e.g. `MATCH_NOT_FOUND`).
 * - any other `Error` (a not-yet-migrated mutation, or an infra failure) →
 *   strips Convex's `"[CONVEX M(foo:bar)] Server Error\nUncaught Error: ..."`
 *   framing so a half-migrated surface still shows something readable.
 * - anything else → the caller's `fallback`.
 */
export function decodeConvexError(err: unknown, fallback: string): DecodedConvexError {
  if (err instanceof ConvexError) {
    const data = err.data as Partial<ConvexErrorData> | string | undefined;
    if (data && typeof data === 'object') {
      const message =
        typeof data.message === 'string' && data.message.length > 0 ? data.message : fallback;
      return { code: data.code, message };
    }
    // A ConvexError thrown with a bare string payload.
    if (typeof data === 'string' && data.length > 0) {
      return { message: stripConvexFraming(data) || fallback };
    }
    return { message: fallback };
  }

  if (err instanceof Error) {
    return { message: stripConvexFraming(err.message) || fallback };
  }

  return { message: fallback };
}

/**
 * Strip the `[CONVEX M(module:fn)] Server Error` / `Uncaught Error:` framing
 * Convex 1.x prepends to plain (non-ConvexError) server errors, leaving just
 * the underlying message.
 */
function stripConvexFraming(message: string): string {
  return message
    .replace(/^\[CONVEX [^\]]+\][^\n]*\n*/i, '')
    .replace(/^Uncaught (?:ConvexError|Error):\s*/i, '')
    .trim();
}

const PARTNER_CODE_ERRORS: ReadonlySet<ConvexErrorCode> = new Set<ConvexErrorCode>([
  'INVALID_SHARE_CODE',
  'CODE_NOT_FOUND',
  'CANNOT_LINK_SELF',
  'TARGET_ALREADY_HAS_PARTNER',
  'RATE_LIMITED',
]);

/**
 * True when linking failed because of the code the person entered (a typo, their
 * own code, too many tries). They see the message and can try again, so these
 * don't go to Sentry (#884).
 */
export function isPartnerCodeError(code: ConvexErrorCode | undefined): boolean {
  return code !== undefined && PARTNER_CODE_ERRORS.has(code);
}

/**
 * Sentry tags for an error thrown by a Convex function, read from the
 * `[CONVEX M(module:fn)] [Request ID: ...] Server Error` framing the Convex
 * client puts on it. Returns null for errors that didn't come from Convex.
 * Used in Sentry's beforeSend so backend failures can be found with
 * `source:convex` (#411).
 */
export function convexErrorTags(
  message: string | undefined,
  type?: string,
): Record<string, string> | null {
  if (!message) return null;
  const match = /\[CONVEX ([QMA])\(([^)]+)\)\]/.exec(message);
  if (!match) return null;
  const [, kind = '', fn = ''] = match;
  const kinds: Record<string, string> = { Q: 'query', M: 'mutation', A: 'action' };
  const tags: Record<string, string> = {
    source: 'convex',
    'convex.function': fn,
    'convex.type': kinds[kind] ?? 'unknown',
    // Production Convex redacts every message to "Server Error", including the
    // ConvexErrors we throw on purpose, so the exception type tells them apart.
    'convex.unexpected': String(type !== 'ConvexError' && /Server Error/.test(message)),
  };
  const requestId = /\[Request ID: ([^\]]+)\]/.exec(message)?.[1];
  if (requestId) tags['convex.request_id'] = requestId;
  return tags;
}
