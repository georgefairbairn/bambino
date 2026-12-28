import { useEffect } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { PartnerCodeBox } from '@/components/partner/partner-code-box';
import { GradientButton } from '@/components/ui/gradient-button';
import { PlainButton } from '@/components/ui/plain-button';
import { FREE_DAILY_SWIPES, LINK_BONUS_SWIPES } from '@/constants/purchases';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { usePushPrimingContext } from '@/contexts/push-priming-context';
import { useSwipesReminder } from '@/hooks/use-swipes-reminder';
import { Events, trackEvent } from '@/lib/analytics';
import { localDayKey } from '@/lib/local-day';
import { ResetPill } from './reset-pill';

// The screen remounts whenever Explore does, so count reaching the limit once
// a day per account, not every time it's drawn.
let lastCounted: string | null = null;

interface OutOfSwipesProps {
  onExplorePremium: () => void;
}

/**
 * Takes the place of the cards when a free user has no swipes left today
 * (#921). Without a partner it leads with their code, readable for a partner
 * sitting nearby and one tap from the invite. It goes away by itself: see
 * useOutOfSwipes.
 */
export function OutOfSwipes({ onExplorePremium }: OutOfSwipesProps) {
  const { colors } = useTheme();
  const partnerInfo = useQuery(api.partners.getPartnerInfo);
  const { promptForPush } = usePushPrimingContext();
  const { reminder, remindMe } = useSwipesReminder();

  const isLinked = !!partnerInfo?.partner;
  const shareCode = partnerInfo?.shareCode;

  useEffect(() => {
    if (!partnerInfo) return;
    const key = `${partnerInfo.shareCode}:${localDayKey()}`;
    if (lastCounted === key) return;
    lastCounted = key;
    trackEvent(Events.SWIPE_ALLOWANCE_REACHED, { allowance: FREE_DAILY_SWIPES, linked: isLinked });
  }, [partnerInfo, isLinked]);

  // Until we know whether they're linked, there's nothing right to say.
  if (partnerInfo === undefined) return null;

  const handlePremium = () => {
    trackEvent(Events.SWIPE_ALLOWANCE_ACTION, { action: 'premium' });
    onExplorePremium();
  };

  const handleRemind = () => {
    trackEvent(Events.SWIPE_ALLOWANCE_ACTION, { action: 'remind' });
    void remindMe();
  };

  let subcopy = `Come back tomorrow for ${FREE_DAILY_SWIPES} more, or keep swiping today with Premium.`;
  if (!isLinked) {
    subcopy = partnerInfo?.linkBonusAvailable
      ? `Link with your partner and you each get ${LINK_BONUS_SWIPES} more swipes today.`
      : `Come back tomorrow for ${FREE_DAILY_SWIPES} more. Any name you and your partner both like is a match.`;
  }

  return (
    <Animated.View entering={FadeIn.duration(300)} style={styles.fill} testID="out-of-swipes">
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ResetPill white />
        <Text style={styles.headline}>Swipe limit reached</Text>
        <Text style={styles.subcopy}>{subcopy}</Text>

        {!isLinked && shareCode ? (
          <PartnerCodeBox
            code={shareCode}
            source="swipe_allowance"
            white
            onSharePress={() => trackEvent(Events.SWIPE_ALLOWANCE_ACTION, { action: 'invite' })}
            // Without notifications they never hear that their partner joined (#725).
            onShared={() => promptForPush('invite')}
            shareTestID="out-of-swipes-share"
          />
        ) : null}

        {/* Opens the full Premium page, so it explores rather than buys. */}
        <GradientButton
          title="Explore Premium"
          onPress={handlePremium}
          shimmer
          testID="out-of-swipes-premium"
        />
        <Text style={styles.premiumDetail}>Unlimited swipes for you both and more</Text>

        {reminder === 'off' ? (
          <PlainButton
            title="Remind Me Tomorrow"
            icon="notifications"
            onPress={handleRemind}
            testID="out-of-swipes-remind"
          />
        ) : null}
        {reminder === 'set' ? (
          <View style={styles.reminderSet}>
            <Ionicons name="notifications" size={16} color={colors.tabActive} />
            <Text style={[styles.reminderText, { color: colors.tabActive }]}>
              We&apos;ll remind you at 10 AM tomorrow
            </Text>
          </View>
        ) : null}
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
    alignSelf: 'stretch',
  },
  // Centred when it fits, scrolls on small phones and large text sizes.
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    // On top of the margin the card column already has.
    paddingHorizontal: 8,
    paddingVertical: 16,
  },
  headline: {
    fontSize: 28,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    color: '#2D1B4E',
    textAlign: 'center',
    marginTop: 14,
    marginBottom: 8,
  },
  subcopy: {
    fontSize: 16,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    textAlign: 'center',
    lineHeight: 23,
    marginBottom: 20,
  },
  premiumDetail: {
    fontSize: 14,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    textAlign: 'center',
    marginTop: 7,
    marginBottom: 14,
  },
  // The height of the button it replaces, so nothing above it moves.
  reminderSet: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 50,
  },
  reminderText: {
    fontSize: 15,
    fontFamily: Fonts?.sans,
    fontWeight: '600',
  },
});
