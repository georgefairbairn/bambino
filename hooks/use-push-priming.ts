import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import * as Sentry from '@sentry/react-native';
import { useCallback, useRef } from 'react';

import type { PushPrimingReason } from '@/components/push/push-priming-sheet';
import { pushPlatform } from '@/hooks/use-push-registration';

const STATE_KEY = 'bambino_push_priming_state';
// How long to wait before re-priming after a "Not now", so a match, an invite
// and the swipe limit in one week don't each ask. Linking is the exception: it
// happens once and changes what notifications are for.
const DISMISS_COOLDOWN_MS = 7 * 24 * 60 * 60 * 1000;

type State = {
  // True when the user tapped Allow (whether or not iOS granted) — never re-ask.
  asked: boolean;
  // Timestamp of the most recent "Not now" tap.
  dismissedAt: number | null;
};

const DEFAULT_STATE: State = { asked: false, dismissedAt: null };

async function loadState(): Promise<State> {
  try {
    const raw = await AsyncStorage.getItem(STATE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<State>;
    return {
      asked: parsed.asked === true,
      dismissedAt: typeof parsed.dismissedAt === 'number' ? parsed.dismissedAt : null,
    };
  } catch (error) {
    Sentry.captureException(error);
    return DEFAULT_STATE;
  }
}

async function saveState(state: State): Promise<void> {
  try {
    await AsyncStorage.setItem(STATE_KEY, JSON.stringify(state));
  } catch (error) {
    Sentry.captureException(error);
  }
}

export function usePushPriming() {
  const stateRef = useRef<Promise<State> | null>(null);

  // Callers wait for the stored state rather than being told no while it
  // loads: the ask after onboarding runs as the tabs mount, and was being
  // dropped every time (#822).
  const getState = useCallback(() => {
    stateRef.current ??= loadState();
    return stateRef.current;
  }, []);

  const update = useCallback(
    async (patch: Partial<State>) => {
      const next = { ...(await getState()), ...patch };
      stateRef.current = Promise.resolve(next);
      await saveState(next);
    },
    [getState],
  );

  const shouldPrime = useCallback(
    async (reason: PushPrimingReason) => {
      if (!pushPlatform()) return false;
      const { asked, dismissedAt } = await getState();
      if (asked) return false;
      const coolingDown = !!dismissedAt && Date.now() - dismissedAt < DISMISS_COOLDOWN_MS;
      if (coolingDown && reason !== 'linked') return false;
      try {
        const { status } = await Notifications.getPermissionsAsync();
        // Only show if the system hasn't decided yet. On iOS granted/denied are
        // permanent; Android below 13 grants without asking.
        return status === Notifications.PermissionStatus.UNDETERMINED;
      } catch (error) {
        Sentry.captureException(error);
        return false;
      }
    },
    [getState],
  );

  const markAsked = useCallback(() => update({ asked: true }), [update]);
  const markDismissed = useCallback(() => update({ dismissedAt: Date.now() }), [update]);

  return {
    shouldPrime,
    markAsked,
    markDismissed,
  };
}
