import { useEffect, useState } from 'react';
import { AppState, Linking, View, Text, StyleSheet, Switch } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Sentry from '@sentry/react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery, useMutation } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { useTheme } from '@/contexts/theme-context';
import { Fonts } from '@/constants/theme';
import { useEffectivePremium } from '@/hooks/use-effective-premium';
import { usePushRequestPermission } from '@/hooks/use-push-registration';
import { Events, trackEvent } from '@/lib/analytics';

const { GRANTED, UNDETERMINED, DENIED } = Notifications.PermissionStatus;

async function readPermission() {
  try {
    return (await Notifications.getPermissionsAsync()).status;
  } catch (error) {
    Sentry.captureException(error);
    return null;
  }
}

/**
 * In-app push-notifications toggle (#229). Writes users.pushNotificationsEnabled;
 * absent/true = on, false = off (the send path checks this). Also reads the
 * phone's own permission, so it only shows on when notifications can arrive;
 * turning it on asks for that permission, or opens the phone's settings if it
 * was refused before.
 */
export function NotificationsSection() {
  const { colors } = useTheme();
  const { isPremium } = useEffectivePremium();
  const user = useQuery(api.users.getCurrentUser);
  const setEnabled = useMutation(api.users.setPushNotificationsEnabled);

  const serverEnabled = user?.pushNotificationsEnabled !== false;
  // Optimistic override so the switch flips instantly instead of waiting for the
  // Convex round-trip; cleared once the server value catches up, reverted on error.
  const [optimistic, setOptimistic] = useState<boolean | null>(null);
  const requestPermission = usePushRequestPermission();
  const [granted, setGranted] = useState(false);

  // Again on return, since it can change in the phone's settings.
  useEffect(() => {
    const refresh = () => readPermission().then((status) => setGranted(status === GRANTED));
    refresh();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => sub.remove();
  }, []);

  const enabled = granted && (optimistic ?? serverEnabled);

  if (optimistic !== null && serverEnabled === optimistic) setOptimistic(null);

  const handleToggle = async (value: boolean) => {
    trackEvent(Events.NOTIFICATIONS_TOGGLED, { enabled: value });
    if (value !== serverEnabled) {
      setOptimistic(value);
      setEnabled({ enabled: value }).catch(() => setOptimistic(null));
    }
    if (!value || granted) return;
    const status = await readPermission();
    if (status === UNDETERMINED) {
      setGranted((await requestPermission('settings')) === GRANTED);
    } else if (status === DENIED) {
      Linking.openSettings().catch((error) => Sentry.captureException(error));
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <Ionicons
          name="notifications-outline"
          size={22}
          color="#6B5B7B"
          style={{ marginRight: 12 }}
        />
        <View style={styles.textWrap}>
          <Text style={styles.title}>Notifications</Text>
          <Text style={styles.subtitle}>
            {isPremium ? 'Partner matches & proposals' : 'Matches, proposals and free swipes'}
          </Text>
        </View>
        <Switch
          value={enabled}
          onValueChange={handleToggle}
          disabled={user === undefined}
          trackColor={{ false: '#E5DDD0', true: colors.primary }}
          thumbColor="#FFFFFF"
          ios_backgroundColor="#E5DDD0"
          accessibilityLabel="Toggle notifications"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  textWrap: {
    flex: 1,
    marginRight: 12,
  },
  title: {
    fontSize: 18,
    fontFamily: Fonts?.sans,
    fontWeight: '600',
    color: '#2D1B4E',
  },
  subtitle: {
    fontSize: 14,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    marginTop: 2,
  },
});
