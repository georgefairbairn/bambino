import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';

import { GradientBackground } from '@/components/ui/gradient-background';
import { ChoiceRow } from '@/components/ui/choice-row';
import { GradientButton } from '@/components/ui/gradient-button';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { trackEvent, Events } from '@/lib/analytics';

/**
 * First screen on a phone that has never signed in (#394). Asks one question
 * before any email is needed: starting fresh, or joining a partner. Returning
 * users go straight to sign-in instead (see app/index.tsx).
 */
export default function Welcome() {
  const router = useRouter();
  const { colors } = useTheme();

  const choose = (path: 'new' | 'joining') => {
    trackEvent(Events.WELCOME_PATH_CHOSEN, { path });
    router.push(path === 'new' ? '/(auth)/sign-up' : '/(auth)/join');
  };

  return (
    <GradientBackground variant="auth">
      <View style={styles.container}>
        <Animated.Text
          entering={FadeInDown.duration(500).springify()}
          style={[styles.brand, { color: colors.primary }]}
        >
          bambino
        </Animated.Text>
        <Animated.View entering={FadeInDown.delay(100).duration(400)}>
          <Text style={styles.title}>Find a name you both love</Text>
          <Text style={styles.subtitle}>
            You and your partner swipe separately. The names you both like become matches.
          </Text>
        </Animated.View>

        <Animated.View entering={FadeInUp.delay(200).duration(400)} style={styles.choices}>
          <ChoiceRow
            icon="sparkles"
            title="Start on my own"
            detail="Swipe now, invite your partner whenever you like"
            iconColor={colors.tabActive}
            iconBackground={colors.primaryLight}
            onPress={() => choose('new')}
            testID="welcome-start"
          />
          <ChoiceRow
            icon="people"
            title="My partner sent me a code"
            detail="Join them and start matching"
            iconColor="#7C3AED"
            iconBackground="#F5F3FF"
            onPress={() => choose('joining')}
            testID="welcome-join"
          />
        </Animated.View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>Already have an account?</Text>
          <GradientButton
            title="Log In"
            variant="secondary"
            compact
            onPress={() => router.push('/(auth)/sign-in')}
          />
        </View>
      </View>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 110,
    paddingBottom: 48,
  },
  brand: {
    fontFamily: Fonts?.display || 'AlfaSlabOne_400Regular',
    fontSize: 40,
    textAlign: 'center',
    marginBottom: 36,
  },
  title: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 28,
    color: '#2D1B4E',
    textAlign: 'center',
    marginBottom: 10,
  },
  subtitle: {
    fontFamily: Fonts?.sans,
    fontSize: 17,
    lineHeight: 24,
    color: '#6B5B7B',
    textAlign: 'center',
  },
  choices: {
    gap: 12,
    marginTop: 32,
  },
  footer: {
    marginTop: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  footerText: {
    fontFamily: Fonts?.sans,
    fontSize: 15,
    color: '#6B5B7B',
  },
});
