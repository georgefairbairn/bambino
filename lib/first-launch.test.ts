import { beforeEach, describe, expect, test, vi } from 'vitest';
import { rememberAuthMethod } from './auth-handoff';
import { isReturningDevice, markSignedInOnDevice } from './first-launch';

// Hoisted above the imports by vitest.
const storage = vi.hoisted(() => new Map<string, string>());
vi.mock('@sentry/react-native', () => ({ captureException: vi.fn() }));
vi.mock('expo-secure-store', () => ({}));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (key: string) => storage.get(key) ?? null,
    setItem: async (key: string, value: string) => void storage.set(key, value),
  },
}));

describe('isReturningDevice', () => {
  beforeEach(() => storage.clear());

  test('a phone that has never signed in is new', async () => {
    expect(await isReturningDevice(null)).toBe(false);
    expect(await isReturningDevice(undefined)).toBe(false);
  });

  test('a phone that last signed in before 1.4.0 has no marker, only what Clerk keeps (#888)', async () => {
    expect(await isReturningDevice('oauth_token_apple')).toBe(true);
    expect(await isReturningDevice('oauth_google')).toBe(true);
    expect(await isReturningDevice('password')).toBe(true);
  });

  test('the marker or a saved sign-in method is enough without Clerk', async () => {
    await markSignedInOnDevice();
    expect(await isReturningDevice(null)).toBe(true);
    storage.clear();
    await rememberAuthMethod('email');
    expect(await isReturningDevice(null)).toBe(true);
  });
});
