import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Sentry from '@sentry/react-native';

export type AuthMethod = 'email' | 'google' | 'apple';

/**
 * Credentials carried from sign-in to sign-up when someone without an account
 * taps "Create Account" on the "no account for this email" card. Held in
 * memory only, never in route params (which can end up in logs), and read
 * once.
 */
let pending: { email: string; password: string } | null = null;

export function setSignUpHandoff(email: string, password: string): void {
  pending = { email, password };
}

export function takeSignUpHandoff(): { email: string; password: string } | null {
  const value = pending;
  pending = null;
  return value;
}

const LAST_METHOD_KEY = 'bambino_last_sign_in_method';

/** Remember how this device last signed in, for the "Last used" badge. */
export async function rememberAuthMethod(method: AuthMethod): Promise<void> {
  try {
    await AsyncStorage.setItem(LAST_METHOD_KEY, method);
  } catch (error) {
    Sentry.captureException(error);
  }
}

export async function getLastAuthMethod(): Promise<AuthMethod | null> {
  try {
    const value = await AsyncStorage.getItem(LAST_METHOD_KEY);
    return value === 'email' || value === 'google' || value === 'apple' ? value : null;
  } catch (error) {
    Sentry.captureException(error);
    return null;
  }
}
