import { useUser } from '@clerk/clerk-expo';
import { useMutation } from 'convex/react';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { Platform } from 'react-native';
import * as Sentry from '@sentry/react-native';

import { api } from '@/convex/_generated/api';
import { Events, trackEvent } from '@/lib/analytics';
import { notificationRoute } from '@/lib/notification-route';
import type { PushPrimingReason } from '@/components/push/push-priming-sheet';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

type PushPlatform = 'ios' | 'android';

/**
 * Push works on iOS, and on Android once the build has Firebase's
 * google-services.json (app.config.ts sets android.googleServicesFile, #573).
 * Not a flag in `extra`: extra is part of the iOS OTA fingerprint, while the
 * android section isn't, so this can't make iOS updates skip a store build.
 */
export function pushPlatform(): PushPlatform | null {
  if (Platform.OS === 'ios') return 'ios';
  if (Platform.OS === 'android' && Constants.expoConfig?.android?.googleServicesFile) {
    return 'android';
  }
  return null;
}

/**
 * Whether the system prompt can still appear. Android 13+ reports a phone
 * that was never asked as denied, not undetermined, so go by canAskAgain
 * there (#822). On iOS a refusal is permanent and canAskAgain is false.
 */
export function canAskForPush(permission: Notifications.NotificationPermissionsStatus): boolean {
  if (permission.granted) return false;
  return (
    permission.status === Notifications.PermissionStatus.UNDETERMINED || permission.canAskAgain
  );
}

/**
 * Android 8+ shows a notification only through a channel, and Android 13+
 * only shows the permission prompt once one exists. High importance so
 * match alerts pop up like they do on iOS. The server sends to this channel
 * (convex/notifications.ts).
 */
async function ensureAndroidChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('default', {
    name: 'Matches and partner updates',
    importance: AndroidImportance.HIGH,
  });
}

async function registerToken(
  setPushToken: (args: { token: string; platform: PushPlatform }) => Promise<unknown>,
  platform: PushPlatform,
) {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) return;
  await ensureAndroidChannel();
  const tokenResponse = await Notifications.getExpoPushTokenAsync({ projectId });
  await setPushToken({ token: tokenResponse.data, platform });
}

/**
 * On sign-in, registers the push token IF permission is already granted.
 * Never calls requestPermissionsAsync — that's handled by the priming
 * sheet via usePushRequestPermission, gated on a contextual moment.
 *
 * Mount once at the tabs layout level.
 */
export function usePushRegistration() {
  const { isSignedIn } = useUser();
  const setPushToken = useMutation(api.users.setPushToken);
  // No user-row existence guard here: the (tabs) layout gates rendering on
  // getCurrentUser, so this hook only mounts once the row exists (#167).

  useEffect(() => {
    if (!isSignedIn) return;
    const platform = pushPlatform();
    if (!platform) return;
    if (!Device.isDevice) return;

    const refresh = async () => {
      try {
        const { status } = await Notifications.getPermissionsAsync();
        if (status !== 'granted') return;
        await registerToken(setPushToken, platform);
      } catch (error) {
        Sentry.captureException(error);
      }
    };

    refresh();
  }, [isSignedIn, setPushToken]);
}

/**
 * Opens the screen a tapped notification is about (#990), and reports the tap
 * so we can see whether notifications bring people back.
 *
 * Mount inside the signed-in tabs: a tap while signed out, or one that starts
 * the app, waits natively until the tabs are up.
 */
export function useNotificationOpened() {
  const router = useRouter();
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!response) return;
    const type = response.notification.request.content.data?.type;
    trackEvent(Events.NOTIFICATION_OPENED, { type: String(type ?? 'unknown') });
    const route = notificationRoute(type);
    // dismissTo rather than navigate, which would open a second Explore on top
    // of Filters instead of going back to the one underneath.
    if (route) router.dismissTo(route);
    // Handled. Otherwise it's still there when the tabs remount, and would move
    // the person again. It also lets the swipes reminder, which reuses its
    // identifier, count as a new tap next time.
    Notifications.clearLastNotificationResponse();
  }, [response, router]);
}

/**
 * Returns a function that drives the system notification permission prompt
 * and registers the push token if granted. Use from the priming sheet's
 * Allow button, not from a useEffect.
 */
export function usePushRequestPermission() {
  const setPushToken = useMutation(api.users.setPushToken);

  return useCallback(
    async (
      reason: PushPrimingReason | 'settings' | 'swipes',
    ): Promise<Notifications.PermissionStatus> => {
      const platform = pushPlatform();
      if (!platform || !Device.isDevice) {
        return Notifications.PermissionStatus.DENIED;
      }
      try {
        trackEvent(Events.PUSH_PERMISSION_REQUESTED, { reason });
        await ensureAndroidChannel();
        const { status } = await Notifications.requestPermissionsAsync();
        trackEvent(
          status === 'granted' ? Events.PUSH_PERMISSION_GRANTED : Events.PUSH_PERMISSION_DENIED,
          { reason },
        );
        if (status === 'granted') {
          await registerToken(setPushToken, platform);
        }
        return status;
      } catch (error) {
        Sentry.captureException(error);
        return Notifications.PermissionStatus.DENIED;
      }
    },
    [setPushToken],
  );
}
