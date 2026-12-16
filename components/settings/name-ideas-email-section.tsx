import { useEffect, useState } from 'react';
import { Alert, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '@clerk/clerk-expo';
import * as Sentry from '@sentry/react-native';
import { useTheme } from '@/contexts/theme-context';
import { Fonts } from '@/constants/theme';
import { Events, trackEvent } from '@/lib/analytics';
import { getNameIdeasSubscribed, setNameIdeasSubscribed } from '@/lib/name-ideas-email';

/**
 * Settings switch for the weekly name-ideas email (#682). Reads and writes
 * the subscription in Resend through the website, so an unsubscribe link in
 * an email shows here as off.
 */
export function NameIdeasEmailSection() {
  const { colors } = useTheme();
  const { getToken } = useAuth();
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    getNameIdeasSubscribed(getToken)
      .then((value) => live && setSubscribed(value))
      .catch((error) => {
        Sentry.captureException(error);
        if (live) setSubscribed(false);
      });
    return () => {
      live = false;
    };
  }, [getToken]);

  const handleToggle = async (value: boolean) => {
    const before = subscribed;
    setSubscribed(value);
    setSaving(true);
    trackEvent(Events.NAME_IDEAS_EMAIL_TOGGLED, { enabled: value });
    try {
      setSubscribed(await setNameIdeasSubscribed(getToken, value, 'app-settings'));
    } catch (error) {
      Sentry.captureException(error);
      setSubscribed(before);
      Alert.alert("Couldn't update", 'Please check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.row}>
        <Ionicons name="mail-outline" size={22} color="#6B5B7B" style={{ marginRight: 12 }} />
        <View style={styles.textWrap}>
          <Text style={styles.title}>Name ideas email</Text>
          <Text style={styles.subtitle}>A few names to consider each week</Text>
        </View>
        <Switch
          value={subscribed === true}
          onValueChange={handleToggle}
          disabled={subscribed === null || saving}
          trackColor={{ false: '#E5DDD0', true: colors.primary }}
          thumbColor="#FFFFFF"
          ios_backgroundColor="#E5DDD0"
          accessibilityLabel="Name ideas email"
          testID="name-ideas-switch"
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
