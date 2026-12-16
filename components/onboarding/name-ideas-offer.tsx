import { useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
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
const SUBJECT = 'Baby names for 2027: the names on the rise';
const PREVIEW = [
  {
    name: 'Luca',
    say: 'LOO-kah · Boy or girl',
    meaning: 'The Italian form of Luke, from the Latin Lucas.',
    rank: '#4',
    where: 'in the UK',
  },
  {
    name: 'Lainey',
    say: 'LAY-nee · Girl',
    meaning: 'A nickname form of Elaine, meaning bright or shining light.',
    rank: '#30',
    where: 'in the US',
  },
  {
    name: 'Theodore',
    say: 'THEE-oh-dor · Boy',
    meaning: 'From the Greek Theodoros, meaning gift of God.',
    rank: '#3',
    where: 'in Australia',
  },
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
        <Text style={styles.title}>Name ideas in your email inbox</Text>
        <Text style={styles.subtitle}>A few names to consider each week.</Text>

        <View style={styles.mail} accessible accessibilityLabel="Example email from Bambino">
          <View style={styles.mailHeader}>
            <View style={styles.headerRow}>
              <Text style={styles.headerKey}>From</Text>
              <Text style={styles.headerValue}>Bambino</Text>
            </View>
            <View style={styles.headerRow}>
              <Text style={styles.headerKey}>Subject</Text>
              <Text style={styles.headerValue}>{SUBJECT}</Text>
            </View>
          </View>
          <View style={styles.mailBody}>
            <View style={styles.lockup}>
              <Image
                source={require('@/assets/images/icon.png')}
                style={styles.logo}
                contentFit="cover"
              />
              <Text style={styles.wordmark}>bambino</Text>
            </View>
            <Text style={styles.eyebrow}>THIS WEEK&apos;S NAME IDEAS</Text>
            {PREVIEW.map((row) => (
              <View key={row.name} style={styles.nameRow}>
                <View style={styles.nameText}>
                  <Text style={styles.name}>{row.name}</Text>
                  <Text style={styles.say}>{row.say}</Text>
                  <Text style={styles.meaning}>{row.meaning}</Text>
                </View>
                <View style={styles.rankCol}>
                  <Text style={styles.rank}>{row.rank}</Text>
                  <Text style={styles.where}>{row.where}</Text>
                </View>
              </View>
            ))}
          </View>
          {/* The email carries on below the fold. */}
          <LinearGradient
            colors={['rgba(255,255,255,0)', '#FFFFFF']}
            style={styles.fade}
            pointerEvents="none"
          />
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
          <Text style={styles.fine}>Unsubscribe any time.</Text>
        </View>
      </View>
    </GradientBackground>
  );
}

const INK = '#2D1B4E';
const INK_SOFT = '#6B5B7B';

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
  // Fills the space between the copy and the buttons; the bottom fades out.
  mail: {
    flex: 1,
    marginTop: 20,
    marginBottom: 20,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#059669',
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  mailHeader: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: '#E7ECE9',
  },
  headerRow: {
    flexDirection: 'row',
    paddingVertical: 5,
  },
  headerKey: {
    width: 58,
    fontFamily: Fonts?.sans,
    fontSize: 13,
    lineHeight: 18,
    color: '#A89BB5',
  },
  headerValue: {
    flex: 1,
    fontFamily: Fonts?.sans,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '700',
    color: INK,
  },
  mailBody: {
    paddingHorizontal: 16,
    paddingTop: 14,
  },
  lockup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  logo: {
    width: 22,
    height: 22,
    borderRadius: 6,
  },
  wordmark: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 18,
    color: '#059669',
  },
  eyebrow: {
    fontFamily: Fonts?.sans,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8,
    color: '#059669',
    marginTop: 10,
    marginBottom: 4,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: '#DDEFE5',
    paddingVertical: 10,
  },
  nameText: {
    flex: 1,
  },
  name: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 18,
    color: INK,
  },
  say: {
    fontFamily: Fonts?.sans,
    fontSize: 11,
    color: INK_SOFT,
    marginTop: 1,
  },
  meaning: {
    fontFamily: Fonts?.sans,
    fontSize: 12.5,
    lineHeight: 17,
    color: '#4B3B5E',
    marginTop: 3,
  },
  rankCol: {
    alignItems: 'flex-end',
  },
  rank: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 16,
    color: INK,
  },
  where: {
    fontFamily: Fonts?.sans,
    fontSize: 10,
    color: INK_SOFT,
  },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 64,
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
