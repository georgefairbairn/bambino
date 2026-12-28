import * as Sentry from '@sentry/react-native';
import { describe, expect, test, vi } from 'vitest';
import {
  getAuthFormError,
  getMistypedEmailMessage,
  isExpectedClerkError,
  reportClerkError,
} from './clerk-errors';

// Hoisted above the imports by vitest.
vi.mock('@sentry/react-native', () => ({ captureException: vi.fn() }));

const clerkError = (code: string) => ({ errors: [{ code, message: 'x' }] });

describe('clerk error reporting', () => {
  test('a too-short password at sign-up is expected, not reported (BAMBINO-H)', () => {
    expect(isExpectedClerkError(clerkError('form_password_length_too_short'))).toBe(true);
    reportClerkError(clerkError('form_password_length_too_short'), { flow: 'sign_up' });
    expect(Sentry.captureException).not.toHaveBeenCalled();
  });

  test('the SSO config error stays visible (BAMBINO-2)', () => {
    expect(isExpectedClerkError(clerkError('form_param_unknown'))).toBe(false);
    reportClerkError(clerkError('form_param_unknown'), { flow: 'sign_up' });
    expect(Sentry.captureException).toHaveBeenCalledTimes(1);
  });
});

describe('where an auth form error shows (#843)', () => {
  const withParam = (paramName?: string, code = 'some_code') => ({
    errors: [{ code, message: 'From Clerk', meta: { paramName } }],
  });

  test('email errors go under the email, password errors under the password', () => {
    for (const param of ['email_address', 'identifier']) {
      expect(getAuthFormError(withParam(param), 'Fallback', 'password')).toEqual({
        spot: 'email',
        message: 'From Clerk',
      });
    }
    expect(getAuthFormError(withParam('password'), 'Fallback', 'password').spot).toBe('password');
    expect(getAuthFormError(withParam('code'), 'Fallback', 'code').spot).toBe('code');
  });

  test('an error about no field goes above the submit button, with the fallback text', () => {
    expect(getAuthFormError(new Error('offline'), 'Fallback', 'password')).toEqual({
      spot: 'password',
      message: 'Fallback',
    });
    // The code screen has no email field to put it under.
    expect(getAuthFormError(withParam('email_address'), 'Fallback', 'code').spot).toBe('code');
  });

  test("a leaked password gets our wording, not Clerk's", () => {
    const error = getAuthFormError(withParam('password', 'form_password_pwned'), 'x', 'password');
    expect(error).toMatchObject({ spot: 'password', leakedPassword: true });
    expect(error.message).toContain('data leak from another website');
  });

  test('a mistyped email gets our wording, not "is invalid" (#932)', () => {
    for (const param of ['email_address', 'identifier']) {
      const err = withParam(param, 'form_param_format_invalid');
      const error = getAuthFormError(err, 'Fallback', 'password');
      expect(error.spot).toBe('email');
      expect(error.message).toContain("doesn't look like a full email address");
      expect(getMistypedEmailMessage(err)).toBe(error.message);
    }
    // Another field in the wrong format isn't about the email.
    expect(getMistypedEmailMessage(withParam('code', 'form_param_format_invalid'))).toBeNull();
    expect(getMistypedEmailMessage(withParam('email_address'))).toBeNull();
  });

  test('an account with no password points to the buttons that exist (#847)', () => {
    const err = withParam(undefined, 'strategy_for_user_invalid');
    expect(getAuthFormError(err, 'Fallback', 'password')).toEqual({
      spot: 'password',
      message: 'This account has no password. Continue with Google or Apple below.',
    });
    const android = getAuthFormError(err, 'Fallback', 'password', { hasAppleButton: false });
    expect(android.message).toContain('Google');
    expect(android.message).not.toContain('Apple');
    expect(isExpectedClerkError(err)).toBe(true);
  });
});
