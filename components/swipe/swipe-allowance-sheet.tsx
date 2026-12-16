import { useEffect, useState } from 'react';
import { ActivityIndicator, Share, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from 'convex/react';
import * as Sentry from '@sentry/react-native';
import { api } from '@/convex/_generated/api';
import { AnimatedBottomSheet } from '@/components/ui/animated-bottom-sheet';
import { ChoiceRow } from '@/components/ui/choice-row';
import { PlainButton } from '@/components/ui/plain-button';
import { Paywall } from '@/components/paywall';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { buildInviteMessage } from '@/constants/links';
import { Events, trackEvent } from '@/lib/analytics';
import { formatCountdown, msUntilLocalMidnight } from '@/lib/local-day';
import { FREE_DAILY_SWIPES, LINK_BONUS_SWIPES } from '@/constants/purchases';

interface SwipeAllowanceSheetProps {
  visible: boolean;
  onClose: () => void;
}

/** Ticks every 30s so the reset countdown stays current while open. */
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
 * Shown when a free user runs out of today's swipes (#394). One decision at a
 * time: without a partner, choose between inviting them (both get a one-off
 * bonus) and Premium; with a partner, the only way on today is Premium, which
 * opens the full Premium page.
 */
export function SwipeAllowanceSheet({ visible, onClose }: SwipeAllowanceSheetProps) {
  const { colors } = useTheme();
  const partnerInfo = useQuery(api.partners.getPartnerInfo);
  const [isSharing, setIsSharing] = useState(false);
  const [showPaywall, setShowPaywall] = useState(false);
  const countdown = useMidnightCountdown(visible);
  const allowance = FREE_DAILY_SWIPES;
  const isLinked = !!partnerInfo?.partner;

  useEffect(() => {
    if (visible) trackEvent(Events.SWIPE_ALLOWANCE_REACHED, { allowance, linked: isLinked });
  }, [visible, allowance, isLinked]);

  const handleInvite = async () => {
    if (!partnerInfo?.shareCode) return;
    trackEvent(Events.SWIPE_ALLOWANCE_ACTION, { action: 'invite' });
    setIsSharing(true);
    try {
      const result = await Share.share({ message: buildInviteMessage(partnerInfo.shareCode) });
      if (result.action === Share.sharedAction) {
        trackEvent(Events.PARTNER_CODE_SHARED, { source: 'swipe_allowance' });
      }
    } catch (error) {
      Sentry.captureException(error);
    } finally {
      setIsSharing(false);
    }
  };

  const handleSeePremium = () => {
    trackEvent(Events.SWIPE_ALLOWANCE_ACTION, { action: 'premium' });
    setShowPaywall(true);
  };

  const handleDismiss = () => {
    trackEvent(Events.SWIPE_ALLOWANCE_ACTION, { action: 'dismiss' });
    onClose();
  };

  return (
    <>
      <AnimatedBottomSheet
        visible={visible && !isLinked && !showPaywall}
        onClose={handleDismiss}
        style={{ paddingHorizontal: 24, paddingTop: 20, paddingBottom: 36 }}
      >
        <View style={styles.header} testID="swipe-allowance-sheet">
          <View style={[styles.timerPill, { backgroundColor: colors.primaryLight }]}>
            <Ionicons name="hourglass" size={15} color={colors.tabActive} />
            <Text style={[styles.timerText, { color: colors.tabActive }]}>
              Free swipes reset in {countdown}
            </Text>
          </View>
          <Text style={styles.headline}>Swipe limit reached</Text>
          <Text style={styles.subcopy}>
            You&apos;ve used today&apos;s {allowance} free swipes. To keep going now:
          </Text>
        </View>

        <View style={styles.choices}>
          {isSharing ? (
            <View style={styles.choiceLoading}>
              <ActivityIndicator size="small" color={colors.primary} />
            </View>
          ) : (
            <ChoiceRow
              icon="share-social"
              title="Invite your partner"
              detail={`You'll each get ${LINK_BONUS_SWIPES} extra swipes`}
              iconColor={colors.tabActive}
              iconBackground={colors.primaryLight}
              onPress={handleInvite}
            />
          )}
          <ChoiceRow
            icon="sparkles"
            title="Get Premium"
            detail="Unlimited swipes and more, for you and your partner"
            iconColor="#B45309"
            iconBackground="#FEF3C7"
            onPress={handleSeePremium}
            testID="swipe-allowance-premium"
          />
        </View>

        <PlainButton title="Not Now" onPress={handleDismiss} />
      </AnimatedBottomSheet>

      {/* Linked couples skip the sheet: Premium is their only way on today,
          so they go straight to the upgrade screen, timer on top (#686). */}
      <Paywall
        visible={showPaywall || (visible && isLinked)}
        trigger="swipe_allowance"
        dismissLabel="Not Now"
        top={
          <View
            style={[styles.timerPill, styles.storyPill, { backgroundColor: colors.primaryLight }]}
          >
            <Ionicons name="hourglass" size={15} color={colors.tabActive} />
            <Text style={[styles.timerText, { color: colors.tabActive }]}>
              Free swipes reset in {countdown}
            </Text>
          </View>
        }
        onClose={() => {
          if (isLinked) trackEvent(Events.SWIPE_ALLOWANCE_ACTION, { action: 'dismiss' });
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
    marginBottom: 18,
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 14,
  },
  storyPill: {
    alignSelf: 'center',
    marginTop: 8,
    marginBottom: 0,
  },
  timerText: {
    fontSize: 14,
    fontFamily: Fonts?.sans,
    fontWeight: '600',
  },
  headline: {
    fontSize: 24,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    color: '#2D1B4E',
    textAlign: 'center',
    marginBottom: 8,
  },
  subcopy: {
    fontSize: 16,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    textAlign: 'center',
    lineHeight: 23,
  },
  choices: {
    gap: 10,
    marginBottom: 12,
  },
  choiceLoading: {
    height: 76,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
