import { beforeEach, describe, expect, test, vi } from 'vitest';
import {
  forgetSignIn,
  getReturningMethod,
  getSignInEmail,
  rememberAuthMethod,
  rememberSignInEmail,
} from './auth-handoff';

// Hoisted above the imports by vitest.
const storage = vi.hoisted(() => new Map<string, string>());
vi.mock('@sentry/react-native', () => ({ captureException: vi.fn() }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (key: string) => storage.get(key) ?? null,
    setItem: async (key: string, value: string) => void storage.set(key, value),
  },
}));
vi.mock('expo-secure-store', () => ({
  getItemAsync: async (key: string) => storage.get(key) ?? null,
  setItemAsync: async (key: string, value: string) => void storage.set(key, value),
  deleteItemAsync: async (key: string) => void storage.delete(key),
}));

describe('welcome back sign-in (#890)', () => {
  beforeEach(() => storage.clear());

  test('a new phone has no returning method', async () => {
    expect(await getReturningMethod(null)).toBeNull();
  });

  test('the saved method wins over the one Clerk remembers', async () => {
    expect(await getReturningMethod('oauth_google')).toBe('google');
    await rememberAuthMethod('email');
    expect(await getReturningMethod('oauth_google')).toBe('email');
  });

  test('a deleted account is not welcomed back, until someone signs in again', async () => {
    await rememberAuthMethod('email');
    await rememberSignInEmail('sam@example.com');
    await forgetSignIn();
    expect(await getReturningMethod('password')).toBeNull();
    expect(await getSignInEmail()).toBeNull();
    await rememberAuthMethod('apple');
    expect(await getReturningMethod('password')).toBe('apple');
  });
});
