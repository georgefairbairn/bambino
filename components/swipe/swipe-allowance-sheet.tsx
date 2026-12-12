import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from 'convex/react';
import * as Sentry from '@sentry/react-native';
import { api } from '@/convex/_generated/api';
import { AnimatedBottomSheet } from '@/components/ui/animated-bottom-sheet';
import { GradientButton } from '@/components/ui/gradient-button';
import { Paywall } from '@/components/paywall';
import { BUTTON_TEXT, Fonts } from '@/constants/theme';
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

/** A full-width choice row: icon, title and one line of detail, with a chevron. */
function ChoiceRow({
  icon,
  title,
  detail,
  iconColor,
  iconBackground,
  onPress,
  testID,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  detail: string;
  iconColor: string;
  iconBackground: string;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.choice, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}`}
      testID={testID}
    >
      <View style={[styles.choiceIcon, { backgroundColor: iconBackground }]}>
        <Ionicons name={icon} size={22} color={iconColor} />
      </View>
      <View style={styles.choiceText}>
        <Text style={styles.choiceTitle}>{title}</Text>
        <Text style={styles.choiceDetail}>{detail}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color="#A89BB5" />
    </Pressable>
  );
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

  const partnerName = partnerInfo?.partner?.name;

  return (
    <>
      <AnimatedBottomSheet
        visible={visible && !showPaywall}
        onClose={handleDismiss}
        style={{ paddingHorizontal: 24, paddingTop: 20, paddingBottom: 36 }}
      >
        <View style={styles.header} testID="swipe-allowance-sheet">
          <View style={[styles.timerPill, { backgroundColor: colors.primaryLight }]}>
            <Ionicons name="hourglass-outline" size={15} color={colors.tabActive} />
            <Text style={[styles.timerText, { color: colors.tabActive }]}>
              Free swipes reset in {countdown}
            </Text>
          </View>
          <Text style={styles.headline}>Swipe limit reached</Text>
          <Text style={styles.subcopy}>
            {isLinked
              ? `You've used today's free swipes. Premium removes the limit for you and ${partnerName ?? 'your partner'}, and either of you can buy it.`
              : `You've used today's ${allowance} free swipes. To keep going now:`}
          </Text>
        </View>

        {isLinked ? (
          <View style={styles.buttonWrap}>
            <GradientButton title="See Premium" onPress={handleSeePremium} shimmer />
          </View>
        ) : (
          <View style={styles.choices}>
            {isSharing ? (
              <View style={styles.choiceLoading}>
                <ActivityIndicator size="small" color={colors.primary} />
              </View>
            ) : (
              <ChoiceRow
                icon="share-outline"
                title="Invite your partner"
                detail={`You'll each get ${LINK_BONUS_SWIPES} extra swipes`}
                iconColor={colors.tabActive}
                iconBackground={colors.primaryLight}
                onPress={handleInvite}
              />
            )}
            <ChoiceRow
              icon="sparkles-outline"
              title="Go unlimited"
              detail="One payment covers you both"
              iconColor="#B45309"
              iconBackground="#FEF3C7"
              onPress={handleSeePremium}
              testID="swipe-allowance-premium"
            />
          </View>
        )}

        <Pressable
          style={({ pressed }) => [styles.notNow, pressed && styles.pressed]}
          onPress={handleDismiss}
          accessibilityRole="button"
          accessibilityLabel="Not Now"
        >
          <Text style={styles.notNowText}>Not Now</Text>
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
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#E4DDEC',
    backgroundColor: '#fff',
  },
  choiceLoading: {
    height: 76,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceText: {
    flex: 1,
  },
  choiceTitle: {
    fontSize: 16,
    fontFamily: Fonts?.sans,
    fontWeight: '700',
    color: '#2D1B4E',
  },
  choiceDetail: {
    fontSize: 15,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    marginTop: 2,
  },
  buttonWrap: {
    marginBottom: 12,
  },
  notNow: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E4DDEC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notNowText: {
    ...BUTTON_TEXT.cta,
    color: '#6B5B7B',
  },
  pressed: {
    opacity: 0.7,
  },
});
