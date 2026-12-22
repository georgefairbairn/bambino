import { useEffect, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { BUTTON_TEXT, Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { GradientBackground } from '@/components/ui/gradient-background';
import { GradientButton } from '@/components/ui/gradient-button';
import { PlainButton } from '@/components/ui/plain-button';
import { CoupleAvatars } from '@/components/ui/couple-avatars';
import { MatchStory } from '@/components/matches/match-story';
import { StepDots } from '@/components/ui/step-dots';
import { LAUNCH_REVIEW, ReviewLine } from '@/components/ui/review-line';
import { trackEvent, Events } from '@/lib/analytics';
import { usePaywallActions } from '@/hooks/use-paywall-actions';

export const STORY_TITLE = 'Find a name you both love';

/** Where this screen sits in a multi-step flow, for the step dots. */
export type StoryProgress = { count: number; index: number };

function firstName(name?: string | null) {
  return name?.trim().split(/\s+/)[0] || null;
}

/**
 * "Find a name you both love" (#674): the animated Matches story with a way to
 * buy Premium under it. The only upgrade screen in the app:
 * - the paywall from the Matches tab (onClose: an X and the small print),
 * - after linking, at the end of onboarding and at the swipe limit
 *   (onContinueFree: "Not Now" instead of the X, plus the discount link).
 * Profile's Premium banner opens it the same way as the Matches tab.
 * No Modal here; callers present it.
 */
export function PremiumStoryScreen({
  trigger,
  onPurchased,
  onClose,
  onContinueFree,
  top,
  progress,
}: {
  trigger: string;
  onPurchased: () => void;
  onClose?: () => void;
  onContinueFree?: () => void;
  /** Shown above the title, e.g. the swipe limit's reset timer. */
  top?: ReactNode;
  progress?: StoryProgress;
}) {
  const { colors } = useTheme();
  const me = useQuery(api.users.getCurrentUser);
  const partnerInfo = useQuery(api.partners.getPartnerInfo);
  const partner = partnerInfo?.partner;
  const partnerFirst = firstName(partner?.name);
  const actions = usePaywallActions({
    trigger,
    onPurchased,
    onRestored: onPurchased,
  });

  // Every upgrade screen reports itself here, wherever it opened (#686),
  // with the launch's review so we can see if any quote converts better.
  useEffect(() => {
    trackEvent(Events.PAYWALL_SHOWN, { trigger, review: LAUNCH_REVIEW?.author ?? 'none' });
  }, [trigger]);

  const dismiss = (via: 'close' | 'not_now', then?: () => void) => {
    trackEvent(Events.PAYWALL_DISMISSED, { trigger, via, ...actions.priceStats() });
    then?.();
  };

  // Apple offer codes; Google Play has its own promo codes, so iOS only.
  const discountLink =
    Platform.OS === 'ios' ? (
      <Pressable
        style={styles.link}
        onPress={actions.redeemCode}
        disabled={actions.busy}
        accessibilityRole="link"
        hitSlop={8}
      >
        {actions.isCheckingCode ? (
          <ActivityIndicator size="small" color={colors.tabActive} />
        ) : (
          <Text style={[styles.linkText, { color: colors.tabActive }]}>Have a discount code?</Text>
        )}
      </Pressable>
    ) : null;

  return (
    <GradientBackground animateEntrance={false}>
      <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
        {onClose && !onContinueFree && (
          <Pressable
            style={styles.close}
            onPress={() => dismiss('close', onClose)}
            accessibilityLabel="Close"
            accessibilityRole="button"
            hitSlop={8}
          >
            <Ionicons name="close" size={24} color="#6B5B7B" />
          </Pressable>
        )}
        <View style={styles.body}>
          {top}
          <Text style={styles.title} accessibilityRole="header">
            {STORY_TITLE}
          </Text>
          <MatchStory partnerName={partnerFirst ?? 'Your partner'} unlocked={false} />
        </View>

        <View style={styles.actions}>
          <ReviewLine />
          {progress && (
            <View style={styles.dots}>
              <StepDots {...progress} />
            </View>
          )}
          <View style={[styles.banner, { borderColor: colors.secondary }]}>
            <CoupleAvatars
              size={30}
              me={{ name: me?.name, imageUrl: me?.imageUrl }}
              partner={{ name: partner?.name, imageUrl: partner?.imageUrl }}
            />
            <Text style={styles.bannerText}>
              Bambino Premium covers{' '}
              <Text style={styles.bold}>
                {partnerFirst ? `you and ${partnerFirst}` : 'you and your partner'}
              </Text>
              .
            </Text>
          </View>
          {!actions.hasPackages && !actions.isLoading ? (
            <Text style={styles.small}>Couldn&apos;t load the price. Check your connection.</Text>
          ) : (
            <GradientButton
              testID="story-unlock"
              title={actions.ctaLabel}
              onPress={actions.purchase}
              loading={actions.isPurchasing}
              disabled={actions.busy || actions.isLoading}
              shimmer
            />
          )}
          {onContinueFree ? (
            <>
              <PlainButton
                testID="story-free"
                title="Not Now"
                onPress={() => dismiss('not_now', onContinueFree)}
              />
              {/* Parent-group code holders mostly land here, in onboarding (#686). */}
              {discountLink && <View style={styles.linkRow}>{discountLink}</View>}
            </>
          ) : (
            <>
              <Text style={styles.small}>One-time purchase. No subscription.</Text>
              <View style={styles.linkRow}>
                <Pressable
                  style={styles.link}
                  onPress={actions.restore}
                  disabled={actions.busy}
                  accessibilityRole="button"
                  hitSlop={8}
                >
                  {actions.isRestoring ? (
                    <ActivityIndicator size="small" color="#6B5B7B" />
                  ) : (
                    <Text style={styles.linkText}>Restore Purchase</Text>
                  )}
                </Pressable>
                {discountLink && (
                  <>
                    <Text style={styles.dot}>·</Text>
                    {discountLink}
                  </>
                )}
              </View>
            </>
          )}
        </View>
      </SafeAreaView>
    </GradientBackground>
  );
}

/** The same story for a Premium couple: nothing locked, one button. */
export function UnlockedStoryScreen({
  partnerName,
  buttonLabel,
  onDone,
  progress,
}: {
  partnerName?: string | null;
  buttonLabel: string;
  onDone: () => void;
  progress?: StoryProgress;
}) {
  return (
    <GradientBackground animateEntrance={false}>
      <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
        <View style={styles.body}>
          <Text style={styles.title} accessibilityRole="header">
            {STORY_TITLE}
          </Text>
          <MatchStory partnerName={firstName(partnerName) ?? 'Your partner'} unlocked />
        </View>
        <View style={[styles.actions, styles.center]}>
          {progress && (
            <View style={styles.dots}>
              <StepDots {...progress} />
            </View>
          )}
          <View style={styles.compact}>
            <GradientButton testID="story-done" title={buttonLabel} onPress={onDone} />
          </View>
        </View>
      </SafeAreaView>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  close: { position: 'absolute', right: 20, top: 56, zIndex: 2, padding: 4 },
  body: { flex: 1, paddingHorizontal: 16 },
  title: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 28,
    color: '#2D1B4E',
    textAlign: 'center',
    marginTop: 52,
    marginBottom: 20,
    paddingHorizontal: 28,
  },
  actions: { paddingHorizontal: 24, paddingBottom: 16, gap: 10 },
  center: { alignItems: 'center' },
  dots: { marginBottom: 6 },
  compact: { minWidth: 220 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 6,
  },
  bannerText: { flex: 1, fontFamily: Fonts?.sans, fontSize: 15, color: '#4B3B5E' },
  bold: { fontWeight: '700', color: '#2D1B4E' },
  small: { fontFamily: Fonts?.sans, fontSize: 13, color: '#6B5B7B', textAlign: 'center' },
  linkRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  link: { padding: 8 },
  linkText: { ...BUTTON_TEXT.link, color: '#6B5B7B' },
  dot: { fontFamily: Fonts?.sans, fontSize: 14, color: '#B8AEC4' },
});
