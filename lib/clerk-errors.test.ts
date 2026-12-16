import * as Sentry from '@sentry/react-native';
import { describe, expect, test, vi } from 'vitest';
import { isExpectedClerkError, reportClerkError } from './clerk-errors';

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
