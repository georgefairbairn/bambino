import * as Sentry from '@sentry/react-native';

/** A single entry in a Clerk API error response (`err.errors[]`). */
interface ClerkAPIError {
  code?: string;
  message?: string;
  longMessage?: string;
  meta?: { paramName?: string };
}

interface ClerkErrorLike {
  errors?: ClerkAPIError[];
}

/**
 * Clerk error `code`s that represent expected user-input validation failures —
 * the user already sees a friendly message for these, so they're noise in
 * Sentry, not bugs to monitor.
 *
 * Keyed on Clerk's stable `code` rather than the (localizable, reworded)
 * message text. Deliberately omits `form_param_unknown` — that's the
 * `first_name is not a valid parameter` SSO/config error (BAMBINO-2), a real
 * problem we want to stay visible until the Clerk dashboard is fixed.
 */
const EXPECTED_CLERK_ERROR_CODES = new Set<string>([
  'form_identifier_not_found', // "Couldn't find your account."
  'form_password_incorrect', // wrong password
  'strategy_for_user_invalid', // made with Google or Apple, so no password to check (BAMBINO-N)
  'form_password_pwned', // breached password rejected at sign-up
  'form_password_length_too_short', // "Passwords must be 8 characters or more." (BAMBINO-H)
  'form_password_length_too_long', // over Clerk's maximum length
  'form_password_not_strong_enough', // rejected by Clerk's strength check
  'form_identifier_exists', // email already registered (sign-up)
  'form_code_incorrect', // wrong email verification / reset code
  'verification_failed', // bad/too-many verification attempts
  'verification_expired', // code expired
  'form_param_format_invalid', // malformed email/identifier
  'form_param_nil', // required field left empty, e.g. "Enter password." (BAMBINO-2)
  'form_param_missing', // required field absent from the request
  'authorization_invalid', // "You are not authorized to perform this request"
  'session_exists', // already signed in
]);

/**
 * Native sign-in errors (expo-apple-authentication codes) that come from the
 * person's device, not from a bug: Apple's ERR_REQUEST_UNKNOWN ("The
 * authorization attempt failed for an unknown reason") is what iOS returns
 * when the phone isn't signed in to iCloud or has no Apple ID set up. The
 * sign-in screen already tells them what to do, and PostHog's sign-in-failed
 * events still count them, so a spike (say, a broken Apple entitlement in a
 * build) shows up there. Seen once on Apple's review device for 1.4.0
 * (BAMBINO-G).
 */
const EXPECTED_NATIVE_ERROR_CODES = new Set<string>(['ERR_REQUEST_UNKNOWN']);

function firstClerkError(err: unknown): ClerkAPIError | undefined {
  return (err as ClerkErrorLike)?.errors?.[0];
}

/** Clerk's stable error code (e.g. `form_identifier_not_found`), if any. */
export function getClerkErrorCode(err: unknown): string | undefined {
  return firstClerkError(err)?.code;
}

/**
 * Extract a clean, user-presentable message from an unknown Clerk error,
 * falling back to `fallback` when the shape isn't recognized.
 */
export function getClerkErrorMessage(err: unknown, fallback: string): string {
  const clerkError = firstClerkError(err);
  return clerkError?.message || clerkError?.longMessage || fallback;
}

/** Where on an auth form an error belongs: the message shows right under it. */
export type AuthErrorSpot = 'email' | 'password' | 'code' | 'resend' | 'google' | 'apple';

export interface AuthFormError {
  spot: AuthErrorSpot;
  message: string;
  /** The password is on a known-leak list, so sign-up points to Google and Apple. */
  leakedPassword?: boolean;
}

const LEAKED_PASSWORD_MESSAGE =
  "That password was in a data leak from another website, so it isn't safe to use. Choose a different one.";

const MISTYPED_EMAIL_MESSAGE = "That doesn't look like a full email address. Check it for typos.";

/**
 * Our wording when Clerk can't read the email address, or null for any other
 * error. Clerk's own message is only "is invalid" (#932).
 */
export function getMistypedEmailMessage(err: unknown): string | null {
  const clerkError = firstClerkError(err);
  if (clerkError?.code !== 'form_param_format_invalid') return null;
  return isEmailParam(clerkError) ? MISTYPED_EMAIL_MESSAGE : null;
}

function isEmailParam(clerkError: ClerkAPIError | undefined): boolean {
  const param = clerkError?.meta?.paramName;
  return param === 'email_address' || param === 'identifier';
}

/**
 * For accounts made with Google or Apple, which have no password. Android has
 * no Apple button, so its wording points to Forgot password instead: Clerk
 * sends these accounts a code too, and they can set a password with it.
 */
function noPasswordMessage(hasAppleButton: boolean): string {
  return hasAppleButton
    ? 'This account has no password. Continue with Google or Apple below.'
    : 'This account has no password. Continue with Google below, or tap Forgot password to set one.';
}

/**
 * Turn a Clerk error from an email form into the message to show and the field
 * to show it under. Errors that aren't about one field (no connection, too many
 * tries) go under `fallbackSpot`, the field above the submit button.
 */
export function getAuthFormError(
  err: unknown,
  fallback: string,
  fallbackSpot: 'password' | 'code',
  { hasAppleButton = true }: { hasAppleButton?: boolean } = {},
): AuthFormError {
  const clerkError = firstClerkError(err);
  if (clerkError?.code === 'strategy_for_user_invalid') {
    return { spot: 'password', message: noPasswordMessage(hasAppleButton) };
  }
  if (clerkError?.code === 'form_password_pwned') {
    return { spot: 'password', message: LEAKED_PASSWORD_MESSAGE, leakedPassword: true };
  }
  return {
    spot: isEmailParam(clerkError) && fallbackSpot === 'password' ? 'email' : fallbackSpot,
    message: getMistypedEmailMessage(err) ?? getClerkErrorMessage(err, fallback),
  };
}

/**
 * True when the error is an expected user-input validation failure (see
 * `EXPECTED_CLERK_ERROR_CODES`) — i.e. UX feedback, not something to report.
 */
export function isExpectedClerkError(err: unknown): boolean {
  const nativeCode = (err as { code?: unknown })?.code;
  if (typeof nativeCode === 'string' && EXPECTED_NATIVE_ERROR_CODES.has(nativeCode)) return true;
  const code = firstClerkError(err)?.code;
  return code ? EXPECTED_CLERK_ERROR_CODES.has(code) : false;
}

/**
 * Report a Clerk error to Sentry, but only when it's genuinely unexpected.
 * Expected validation failures (wrong/unknown email, bad code, etc.) are
 * dropped so they stop polluting the error stream (BAMBINO-2).
 */
export function reportClerkError(err: unknown, tags: Record<string, string>): void {
  if (isExpectedClerkError(err)) return;
  Sentry.captureException(err, { tags });
}
