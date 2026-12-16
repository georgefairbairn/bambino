import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { useAuth } from '@clerk/clerk-expo';
import * as Sentry from '@sentry/react-native';
import { GradientBackground } from '@/components/ui/gradient-background';
import { GradientButton } from '@/components/ui/gradient-button';
import { PlainButton } from '@/components/ui/plain-button';
import { StepDots } from '@/components/ui/step-dots';
import { Fonts } from '@/constants/theme';
import { Events, trackEvent } from '@/lib/analytics';
import { setNameIdeasSubscribed } from '@/lib/name-ideas-email';

// A slice of a real issue ("Baby names for 2027"), so people see what they'd get.
const PREVIEW = [
  { name: 'Luca', meaning: 'The Italian form of Luke', rank: '#4' },
  { name: 'Lainey', meaning: 'A nickname form of Elaine', rank: '#30' },
  { name: 'Theodore', meaning: 'Greek, gift of God', rank: '#3' },
];

/**
 * Onboarding step for new users (#682), after "works best with two" and before
 * the Premium offer: the weekly name-ideas email, as a real choice (nothing
 * pre-ticked, per CASL). Yes subscribes the account's verified email.
 */
export function NameIdeasOffer({
  onDone,
  progress,
}: {
  onDone: () => void;
  progress?: { count: number; index: number };
}) {
  const { getToken } = useAuth();
  const [saving, setSaving] = useState(false);

  const handleYes = async () => {
    setSaving(true);
    try {
      await setNameIdeasSubscribed(getToken, true, 'app-onboarding');
      trackEvent(Events.NAME_IDEAS_EMAIL_CHOICE, { choice: 'yes' });
      onDone();
    } catch (error) {
      Sentry.captureException(error);
      trackEvent(Events.NAME_IDEAS_EMAIL_CHOICE, { choice: 'yes_failed' });
      Alert.alert(
        "Couldn't sign you up",
        'Something went wrong. You can switch the email on any time in Profile, under Settings.',
        [{ text: 'OK', onPress: onDone }],
      );
    } finally {
      setSaving(false);
    }
  };

  const handleNo = () => {
    trackEvent(Events.NAME_IDEAS_EMAIL_CHOICE, { choice: 'no' });
    onDone();
  };

  return (
    <GradientBackground>
      <View style={styles.container}>
        <Text style={styles.title}>Five name ideas every week</Text>
        <Text style={styles.subtitle}>
          A short email with five names, what they mean and how popular they are.
        </Text>

        <View style={styles.mail} accessible accessibilityLabel="Example email from Bambino">
          <View style={styles.mailHeader}>
            <Image
              source={require('@/assets/images/icon.png')}
              style={styles.logo}
              contentFit="cover"
            />
            <View style={styles.mailHeaderText}>
              <Text style={styles.from}>Bambino</Text>
              <Text style={styles.subject} numberOfLines={1}>
                Baby names for 2027: the names on the rise
              </Text>
            </View>
          </View>
          {PREVIEW.map((row, i) => (
            <View
              key={row.name}
              style={[styles.nameRow, i === PREVIEW.length - 1 && styles.fadedRow]}
            >
              <View style={styles.nameText}>
                <Text style={styles.name}>{row.name}</Text>
                <Text style={styles.meaning}>{row.meaning}</Text>
              </View>
              <Text style={styles.rank}>{row.rank}</Text>
            </View>
          ))}
        </View>

        <View style={styles.actions}>
          {progress && (
            <View style={styles.dots}>
              <StepDots {...progress} />
            </View>
          )}
          <GradientButton
            title="Yes, Send Them"
            onPress={handleYes}
            loading={saving}
            disabled={saving}
            testID="name-ideas-yes"
          />
          <PlainButton title="No Thanks" onPress={handleNo} />
          <Text style={styles.fine}>One email a week. Unsubscribe any time.</Text>
        </View>
      </View>
    </GradientBackground>
  );
}

const INK = '#2D1B4E';
const INK_SOFT = '#6B5B7B';
const LINE = 16;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 96,
    paddingBottom: 40,
  },
  title: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 30,
    lineHeight: 34,
    color: INK,
    textAlign: 'center',
    marginBottom: 10,
  },
  subtitle: {
    fontFamily: Fonts?.sans,
    fontSize: 17,
    lineHeight: 24,
    color: INK_SOFT,
    textAlign: 'center',
  },
  mail: {
    marginTop: 28,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 14,
    shadowColor: '#059669',
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  mailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 10,
  },
  // Exactly the height of the two lines beside it.
  logo: {
    width: LINE * 2,
    height: LINE * 2,
    borderRadius: 8,
  },
  mailHeaderText: {
    flex: 1,
  },
  from: {
    fontFamily: Fonts?.sans,
    fontSize: 13,
    lineHeight: LINE,
    fontWeight: '700',
    color: INK,
  },
  subject: {
    fontFamily: Fonts?.sans,
    fontSize: 13,
    lineHeight: LINE,
    color: INK_SOFT,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderTopWidth: 1,
    borderTopColor: '#D9F2E4',
    paddingVertical: 9,
  },
  fadedRow: {
    opacity: 0.45,
  },
  nameText: {
    flex: 1,
  },
  name: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 19,
    color: INK,
  },
  meaning: {
    fontFamily: Fonts?.sans,
    fontSize: 13,
    color: INK_SOFT,
    marginTop: 2,
  },
  rank: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 16,
    color: INK,
  },
  actions: {
    marginTop: 'auto',
    gap: 10,
  },
  dots: { marginBottom: 6 },
  // Small and light so it reads as fine print, not a text button.
  fine: {
    fontFamily: Fonts?.sans,
    fontSize: 12,
    color: '#A89BB5',
    textAlign: 'center',
    marginTop: 2,
  },
});
