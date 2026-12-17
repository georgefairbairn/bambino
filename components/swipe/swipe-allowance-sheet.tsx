import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Sentry from '@sentry/react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { AnimatedBottomSheet } from '@/components/ui/animated-bottom-sheet';
import { GradientButton } from '@/components/ui/gradient-button';
import { ShareCodeDisplay } from '@/components/partner/share-code-display';
import { PlainButton } from '@/components/ui/plain-button';
import { Paywall } from '@/components/paywall';
import { BUTTON_TEXT, Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { shareInvite } from '@/lib/share-invite';
import { usePushPrimingPrompt } from '@/contexts/push-priming-context';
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
 * Shown when a free user runs out of today's swipes (#394). Without a partner
 * it leads with their code (#735): the same code, Copy and Share as Settings,
 * in a green box, so a partner sitting next to them can type it straight in
 * and a remote one gets the invite. Premium sits under it. With a partner,
 * the only way on today is Premium, which opens the full Premium page.
 */
export function SwipeAllowanceSheet({ visible, onClose }: SwipeAllowanceSheetProps) {
  const { colors } = useTheme();
  const partnerInfo = useQuery(api.partners.getPartnerInfo);
  const [isSharing, setIsSharing] = useState(false);
  const promptForPush = usePushPrimingPrompt();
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
    const shared = await shareInvite(partnerInfo.shareCode, 'swipe_allowance');
    setIsSharing(false);
    // Without notifications they never hear that their partner joined (#725).
    if (shared) await promptForPush('invite');
  };

  const handleCopy = async () => {
    if (!partnerInfo?.shareCode) return;
    try {
      await Clipboard.setStringAsync(partnerInfo.shareCode);
      trackEvent(Events.PARTNER_CODE_COPIED, { source: 'swipe_allowance' });
      Alert.alert('Code copied');
    } catch (err) {
      // Don't claim success when nothing landed on the clipboard (#223).
      Sentry.captureException(err, { tags: { flow: 'copy_share_code' } });
      Alert.alert("Couldn't copy", 'Tap and hold the code to copy it manually.');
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
            Link with your partner and you each get {LINK_BONUS_SWIPES} more swipes today.
          </Text>
        </View>

        {partnerInfo?.shareCode ? (
          <View style={[styles.codeBox, { backgroundColor: colors.primaryLight }]}>
            <ShareCodeDisplay code={partnerInfo.shareCode} source="swipe_allowance" />
            <View style={styles.codeActions}>
              <Pressable
                onPress={handleCopy}
                accessibilityRole="button"
                accessibilityLabel="Copy"
                style={styles.codeActionWrap}
              >
                {({ pressed }) => (
                  <View style={[styles.codeAction, pressed && styles.pressed]}>
                    <Ionicons name="copy-outline" size={16} color={colors.primary} />
                    <Text style={[styles.codeActionText, { color: colors.primary }]}>Copy</Text>
                  </View>
                )}
              </Pressable>
              <Pressable
                onPress={handleInvite}
                disabled={isSharing}
                accessibilityRole="button"
                accessibilityLabel="Share"
                testID="swipe-allowance-share"
                style={styles.codeActionWrap}
              >
                {({ pressed }) => (
                  <View style={[styles.codeAction, pressed && styles.pressed]}>
                    {isSharing ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                      <>
                        <Ionicons name="share-outline" size={16} color={colors.primary} />
                        <Text style={[styles.codeActionText, { color: colors.primary }]}>
                          Share
                        </Text>
                      </>
                    )}
                  </View>
                )}
              </Pressable>
            </View>
            <Text style={styles.codeHint}>
              Partner next to you? They can enter this code in Bambino.
            </Text>
          </View>
        ) : null}

        <View style={styles.choices}>
          {/* Opens the full Premium page, so it explores rather than buys. */}
          <GradientButton
            title="Explore Premium"
            onPress={handleSeePremium}
            shimmer
            testID="swipe-allowance-premium"
          />
          <Text style={styles.premiumDetail}>Unlimited swipes for you both and more</Text>
        </View>

        <PlainButton title="Not Now" onPress={handleDismiss} />
      </AnimatedBottomSheet>

      {/* Linked couples skip the sheet: Premium is their only way on today,
          so they go straight to the upgrade screen, timer on top (#686). */}
      <Paywall
        visible={showPaywall || (visible && isLinked)}
        trigger="swipe_allowance"
        notNow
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
  codeBox: {
    borderRadius: 18,
    paddingTop: 14,
    paddingHorizontal: 14,
    paddingBottom: 14,
    marginBottom: 12,
  },
  codeActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  codeActionWrap: {
    flex: 1,
  },
  // Settings' Copy/Share pills, white so they stand out on the green box.
  codeAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  codeActionText: BUTTON_TEXT.pill,
  codeHint: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    textAlign: 'center',
    marginTop: 10,
  },
  pressed: {
    opacity: 0.7,
  },
  premiumDetail: {
    fontSize: 14,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    textAlign: 'center',
  },
  choices: {
    gap: 6,
    marginBottom: 12,
  },
});
