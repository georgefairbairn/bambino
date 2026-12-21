import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import { useQuery } from 'convex/react';
import * as Notifications from 'expo-notifications';
import * as Sentry from '@sentry/react-native';

import { api } from '@/convex/_generated/api';
import { PushPrimingSheet, type PushPrimingReason } from '@/components/push/push-priming-sheet';
import { useEffectivePremium } from '@/hooks/use-effective-premium';
import { useLatestRef } from '@/hooks/use-latest-ref';
import { usePushPriming } from '@/hooks/use-push-priming';
import { usePushRequestPermission } from '@/hooks/use-push-registration';
import { Events, trackEvent } from '@/lib/analytics';
import {
  cancelSwipesReminder,
  cancelSwipesReminderIfBack,
  scheduleSwipesReminder,
} from '@/lib/swipes-reminder';

// Give a just-closed native share sheet or bottom sheet time to finish
// animating out. iOS drops a modal presented mid-dismissal.
const PRESENT_DELAY_MS = 600;

interface PushPrimingContextValue {
  /** Show the priming sheet if this user hasn't been asked yet (or the cooldown is up). */
  promptForPush: (reason: PushPrimingReason, partnerName?: string | null) => Promise<void>;
  /**
   * Out of free swipes: remind them when they're back. Asks for permission
   * first if needed; never for Premium, or with notifications switched off.
   */
  offerSwipesReminder: () => Promise<void>;
  /** Whether to ask now, for a screen that draws its own ask (the linked flow). */
  shouldPrime: (reason: PushPrimingReason) => Promise<boolean>;
  /** The answer to an ask: opens the system prompt, or records the "Not Now". */
  allowPush: (reason: PushPrimingReason) => Promise<void>;
  declinePush: (reason: PushPrimingReason) => Promise<void>;
  /** The sheet is up, on its way, or just closing: don't present another modal. */
  isSheetBusy: boolean;
  /** Another full-screen flow is up: drop sheet asks until it's gone. */
  holdSheet: (held: boolean) => void;
}

const PushPrimingContext = createContext<PushPrimingContextValue | undefined>(undefined);

/**
 * Owns the single push-priming sheet for the tab tree, so any screen can ask
 * at the moment notifications become valuable: a fresh match, right after
 * sharing a partner code (we'll tell them when their partner joins), or when
 * they run out of free swipes. The linked flow asks on a step of its own
 * (PartnerLinkedModal) but shares the state here.
 *
 * Mount inside the Convex provider — the Allow button registers the token.
 */
export function PushPrimingProvider({ children }: { children: React.ReactNode }) {
  const { shouldPrime, markAsked, markDismissed } = usePushPriming();
  const requestPermission = usePushRequestPermission();
  const user = useQuery(api.users.getCurrentUser);
  const { isPremium } = useEffectivePremium();
  const switchedOff = user?.pushNotificationsEnabled === false;
  const wantsReminderRef = useLatestRef(!isPremium && !switchedOff);

  const [reason, setReason] = useState<PushPrimingReason | null>(null);
  const [partnerName, setPartnerName] = useState<string | null>(null);
  const [isSheetBusy, setIsSheetBusy] = useState(false);
  const heldRef = useRef(false);
  const holdSheet = useCallback((held: boolean) => {
    heldRef.current = held;
  }, []);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  // The reminder is only true for someone on the free allowance who hasn't
  // come back yet.
  useEffect(() => {
    if (isPremium || switchedOff) cancelSwipesReminder();
  }, [isPremium, switchedOff]);
  useEffect(() => {
    cancelSwipesReminderIfBack();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') cancelSwipesReminderIfBack();
    });
    return () => sub.remove();
  }, []);

  const promptForPush = useCallback(
    async (next: PushPrimingReason, name?: string | null) => {
      if (!(await shouldPrime(next)) || heldRef.current) return;
      setIsSheetBusy(true);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        if (heldRef.current) {
          setIsSheetBusy(false);
          return;
        }
        setPartnerName(name ?? null);
        setReason(next);
        trackEvent(Events.PUSH_PROMPT_SHOWN, { reason: next });
      }, PRESENT_DELAY_MS);
    },
    [shouldPrime],
  );

  const offerSwipesReminder = useCallback(async () => {
    if (!wantsReminderRef.current) return;
    try {
      const { status } = await Notifications.getPermissionsAsync();
      if (status === Notifications.PermissionStatus.GRANTED) {
        await scheduleSwipesReminder();
        return;
      }
    } catch (error) {
      Sentry.captureException(error);
      return;
    }
    await promptForPush('swipes');
  }, [promptForPush, wantsReminderRef]);

  const allowPush = useCallback(
    async (from: PushPrimingReason) => {
      const status = await requestPermission(from);
      await markAsked();
      if (from === 'swipes' && status === Notifications.PermissionStatus.GRANTED) {
        await scheduleSwipesReminder();
      }
    },
    [requestPermission, markAsked],
  );

  const declinePush = useCallback(
    async (from: PushPrimingReason) => {
      trackEvent(Events.PUSH_PROMPT_DISMISSED, { reason: from });
      await markDismissed();
    },
    [markDismissed],
  );

  const closeSheet = () => {
    setReason(null);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => setIsSheetBusy(false), PRESENT_DELAY_MS);
  };

  const value = useMemo(
    () => ({
      promptForPush,
      offerSwipesReminder,
      shouldPrime,
      allowPush,
      declinePush,
      isSheetBusy,
      holdSheet,
    }),
    [
      promptForPush,
      offerSwipesReminder,
      shouldPrime,
      allowPush,
      declinePush,
      isSheetBusy,
      holdSheet,
    ],
  );

  return (
    <PushPrimingContext.Provider value={value}>
      {children}
      <PushPrimingSheet
        visible={reason !== null}
        reason={reason ?? 'match'}
        partnerName={partnerName}
        onAllow={async () => {
          await allowPush(reason ?? 'match');
          closeSheet();
        }}
        onDismiss={async () => {
          await declinePush(reason ?? 'match');
          closeSheet();
        }}
      />
    </PushPrimingContext.Provider>
  );
}

export function usePushPrimingContext() {
  const context = useContext(PushPrimingContext);
  if (!context) {
    throw new Error('usePushPrimingContext must be used within a PushPrimingProvider');
  }
  return context;
}

export function usePushPrimingPrompt() {
  return usePushPrimingContext().promptForPush;
}
