import { useCallback, useEffect, useState } from 'react';
import { AppState, Linking } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Sentry from '@sentry/react-native';
import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { usePushPrimingContext } from '@/contexts/push-priming-context';
import { canAskForPush, pushPlatform } from '@/hooks/use-push-registration';
import { scheduleSwipesReminder } from '@/lib/swipes-reminder';

/** hidden: can't or shouldn't offer it. off: offer it. set: it's scheduled. */
type ReminderState = 'hidden' | 'off' | 'set';

/**
 * The "your swipes are back" reminder for the out-of-swipes screen (#822,
 * #921). Anyone who already allows notifications gets it without asking.
 * Hidden for people who switched notifications off in Settings.
 */
export function useSwipesReminder(): {
  reminder: ReminderState;
  remindMe: () => Promise<void>;
} {
  const user = useQuery(api.users.getCurrentUser);
  const { requestSwipesReminder } = usePushPrimingContext();
  const available = !!pushPlatform() && !!user && user.pushNotificationsEnabled !== false;
  const [reminder, setReminder] = useState<ReminderState>('hidden');

  const setIfAllowed = useCallback(async () => {
    try {
      const { granted } = await Notifications.getPermissionsAsync();
      if (granted) await scheduleSwipesReminder();
      setReminder(granted ? 'set' : 'off');
    } catch (error) {
      Sentry.captureException(error, { tags: { flow: 'swipes_reminder' } });
    }
  }, []);

  // Again on return, since permission can change in the phone's settings.
  useEffect(() => {
    if (!available) return;
    void setIfAllowed();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void setIfAllowed();
    });
    return () => sub.remove();
  }, [available, setIfAllowed]);

  const remindMe = useCallback(async () => {
    try {
      const permission = await Notifications.getPermissionsAsync();
      if (!permission.granted && !canAskForPush(permission)) {
        // Refused before: only the phone's settings can change it now.
        await Linking.openSettings();
        return;
      }
      if (permission.granted || (await requestSwipesReminder())) await setIfAllowed();
    } catch (error) {
      Sentry.captureException(error, { tags: { flow: 'swipes_reminder' } });
    }
  }, [requestSwipesReminder, setIfAllowed]);

  return { reminder: available ? reminder : 'hidden', remindMe };
}
