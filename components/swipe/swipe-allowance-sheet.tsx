import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from 'convex/react';
import * as Sentry from '@sentry/react-native';
import { api } from '@/convex/_generated/api';
import { AnimatedBottomSheet } from '@/components/ui/animated-bottom-sheet';
import { GradientButton } from '@/components/ui/gradient-button';
import { ShareCodeDisplay } from '@/components/partner/share-code-display';
import { Paywall } from '@/components/paywall';
import { BUTTON_TEXT, Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { buildInviteMessage } from '@/constants/links';
import { Events, trackEvent } from '@/lib/analytics';
import { formatCountdown, msUntilLocalMidnight } from '@/lib/local-day';
import { FREE_DAILY_SWIPES } from '@/constants/purchases';

interface SwipeAllowanceSheetProps {
  visible: boolean;
  onClose: () => void;
}

/** Ticks once a minute so the refill countdown stays current while open. */
function useMidnightCountdown(active: boolean): string {
  const [ms, setMs] = useState(() => msUntilLocalMidnight());
  useEffect(() => {
    if (!active) return;
    setMs(msUntilLocalMidnight());
    const id = setInterval(() => setMs(msUntilLocalMidnight()), 30_000);
    return () => clearInterval(id);
  }, [active]);
  return formatCountdown(ms);
}

/**
 * Shown when a free user without a partner runs out of today's swipes (#394).
 * Two ways forward: link a partner (free, and lifts the limit for good) or
 * unlock Premium. Linking leads first because it also feeds matching.
 */
export function SwipeAllowanceSheet({ visible, onClose }: SwipeAllowanceSheetProps) {
  const { colors } = useTheme();
  const router = useRouter();
  const partnerInfo = useQuery(api.partners.getPartnerInfo);
  const [isSharing, setIsSharing] = useState(false);
  const [showPaywall, setShowPaywall] = useState(false);
  const countdown = useMidnightCountdown(visible);
  const allowance = FREE_DAILY_SWIPES;

  useEffect(() => {
    if (visible) trackEvent(Events.SWIPE_ALLOWANCE_REACHED, { allowance });
  }, [visible, allowance]);

  const handleShare = async () => {
    if (!partnerInfo?.shareCode) return;
    setIsSharing(true);
    try {
      await Share.share({ message: buildInviteMessage(partnerInfo.shareCode) });
      trackEvent(Events.PARTNER_CODE_SHARED, { source: 'swipe_allowance' });
    } catch (error) {
      Sentry.captureException(error);
    } finally {
      setIsSharing(false);
    }
  };

  const handleEnterCode = () => {
    trackEvent(Events.SWIPE_ALLOWANCE_ACTION, { action: 'enter_code' });
    onClose();
    router.push('/(tabs)/profile');
  };

  const handleUnlock = () => {
    trackEvent(Events.SWIPE_ALLOWANCE_ACTION, { action: 'unlock' });
    setShowPaywall(true);
  };

  const handleDismiss = () => {
    trackEvent(Events.SWIPE_ALLOWANCE_ACTION, { action: 'dismiss' });
    onClose();
  };

  return (
    <>
      <AnimatedBottomSheet
        visible={visible && !showPaywall}
        onClose={handleDismiss}
        style={{ paddingHorizontal: 24, paddingTop: 24, paddingBottom: 40 }}
      >
        <View style={styles.header} testID="swipe-allowance-sheet">
          <Text style={styles.headline}>That&apos;s {allowance} names for today</Text>
          <View style={[styles.timerPill, { backgroundColor: `${colors.primary}1A` }]}>
            <Text style={[styles.timerText, { color: colors.primary }]}>
              Free swipes refill in {countdown}
            </Text>
          </View>
          <Text style={styles.subcopy}>
            Link your partner to keep swiping as much as you like, free. Or unlock Premium.
          </Text>
        </View>

        {partnerInfo?.shareCode && (
          <View style={styles.codeWrap}>
            <ShareCodeDisplay code={partnerInfo.shareCode} source="swipe_allowance" />
          </View>
        )}

        <View style={styles.buttonWrap}>
          {isSharing ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <GradientButton title="Invite Your Partner" onPress={handleShare} />
          )}
        </View>
        <View style={styles.buttonWrap}>
          <GradientButton title="Unlock Premium" variant="secondary" onPress={handleUnlock} />
        </View>

        <Pressable
          style={styles.linkButton}
          onPress={handleEnterCode}
          accessibilityRole="button"
          accessibilityLabel="Enter your partner's code"
        >
          <Text style={[styles.linkText, { color: colors.primary }]}>
            Have your partner&apos;s code? Enter it
          </Text>
        </Pressable>
        <Pressable
          style={styles.linkButton}
          onPress={handleDismiss}
          accessibilityRole="button"
          accessibilityLabel="Not now"
        >
          <Text style={[styles.linkText, styles.dismissText]}>Not now</Text>
        </Pressable>
      </AnimatedBottomSheet>

      <Paywall
        visible={showPaywall}
        trigger="swipe_allowance"
        onClose={() => {
          setShowPaywall(false);
          onClose();
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    alignItems: 'center',
    marginBottom: 16,
  },
  headline: {
    fontSize: 22,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    color: '#2D1B4E',
    textAlign: 'center',
    marginBottom: 10,
  },
  timerPill: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 6,
    marginBottom: 12,
  },
  timerText: {
    fontSize: 14,
    fontFamily: Fonts?.sans,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  subcopy: {
    fontSize: 15,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    textAlign: 'center',
    lineHeight: 22,
  },
  codeWrap: {
    marginBottom: 16,
  },
  buttonWrap: {
    marginBottom: 10,
  },
  linkButton: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  linkText: {
    ...BUTTON_TEXT.link,
  },
  dismissText: {
    color: '#A89BB5',
  },
});
