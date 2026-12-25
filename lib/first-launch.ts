import AsyncStorage from '@react-native-async-storage/async-storage';
import { authMethodFromClerkStrategy, getLastAuthMethod } from './auth-handoff';

/**
 * Device-level state for the first-launch flow (#394 PR B). Kept outside the
 * user-keyed providers on purpose: it describes this phone, not an account.
 */
const SIGNED_IN_KEY = 'bambino:hasSignedInOnDevice';
const PENDING_CODE_KEY = 'bambino:pendingPartnerCode';

/** Share codes are 8 letters/digits; mirrors normalizeAndValidateCode on the server. */
export function normalizePartnerCode(raw: string): string | null {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return cleaned.length === 8 ? cleaned : null;
}

async function hasSignedInOnDevice(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(SIGNED_IN_KEY)) === '1';
  } catch {
    return false;
  }
}

/**
 * Whether anyone has signed in on this phone before. The marker above only
 * exists since 1.4.0, so also accept the saved last sign-in method and the one
 * Clerk keeps on the device's client, which outlives the session. Without them,
 * someone who last signed in on an older version looks like a new user (#888).
 */
export async function isReturningDevice(
  clerkLastStrategy: string | null | undefined,
): Promise<boolean> {
  if (authMethodFromClerkStrategy(clerkLastStrategy)) return true;
  if (await hasSignedInOnDevice()) return true;
  return (await getLastAuthMethod()) !== null;
}

export async function markSignedInOnDevice(): Promise<void> {
  try {
    await AsyncStorage.setItem(SIGNED_IN_KEY, '1');
  } catch {
    // Best effort: worst case a returning user sees the welcome screen again.
  }
}

export async function getPendingPartnerCode(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(PENDING_CODE_KEY);
  } catch {
    return null;
  }
}

export async function setPendingPartnerCode(code: string): Promise<void> {
  await AsyncStorage.setItem(PENDING_CODE_KEY, code);
}

export async function clearPendingPartnerCode(): Promise<void> {
  try {
    await AsyncStorage.removeItem(PENDING_CODE_KEY);
  } catch {
    // Ignore: a stale code only means one extra link attempt next launch.
  }
}
