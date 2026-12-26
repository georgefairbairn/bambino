import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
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
const LAST_EMAIL_KEY = 'bambino_last_sign_in_email';
/** Saved in place of a method once the account is deleted: nothing to come back to. */
const NO_ACCOUNT = 'none';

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

/**
 * How the last account on this device signed in, for the "Welcome back" screen
 * (#890) and the "Last used" badge. What the app saved wins over Clerk's record,
 * and a deleted account counts as no account even though Clerk remembers it.
 */
export async function getReturningMethod(
  clerkLastStrategy: string | null | undefined,
): Promise<AuthMethod | null> {
  const saved = await getLastAuthMethod();
  if (saved) return saved;
  try {
    if ((await AsyncStorage.getItem(LAST_METHOD_KEY)) === NO_ACCOUNT) return null;
  } catch {
    // Unreadable storage: Clerk's record is still good.
  }
  return authMethodFromClerkStrategy(clerkLastStrategy);
}

/** Remember the email of an account with a password, to fill it in next time. */
export async function rememberSignInEmail(email: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(LAST_EMAIL_KEY, email);
  } catch (error) {
    Sentry.captureException(error);
  }
}

export async function getSignInEmail(): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(LAST_EMAIL_KEY);
  } catch (error) {
    Sentry.captureException(error);
    return null;
  }
}

/** After an account is deleted, don't welcome anyone back to it. */
export async function forgetSignIn(): Promise<void> {
  try {
    await AsyncStorage.setItem(LAST_METHOD_KEY, NO_ACCOUNT);
    await SecureStore.deleteItemAsync(LAST_EMAIL_KEY);
  } catch (error) {
    Sentry.captureException(error);
  }
}

/**
 * Map Clerk's client.lastAuthenticationStrategy to our sign-in methods. Clerk
 * keeps it on the device's client, which outlives an expired session, so it
 * covers people who last signed in before we started remembering the method
 * ourselves.
 */
export function authMethodFromClerkStrategy(
  strategy: string | null | undefined,
): AuthMethod | null {
  if (!strategy) return null;
  if (strategy.endsWith('_google')) return 'google';
  if (strategy.endsWith('_apple')) return 'apple';
  if (strategy === 'password' || strategy.startsWith('email_')) return 'email';
  return null;
}
