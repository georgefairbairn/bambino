import { useEffect } from 'react';
import { View, StyleSheet, Modal, Share } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { Fonts } from '@/constants/theme';
import { Confetti } from '@/components/ui/confetti';
import * as Haptics from 'expo-haptics';
import * as Sentry from '@sentry/react-native';
import { GradientButton } from '@/components/ui/gradient-button';
import { PlainButton } from '@/components/ui/plain-button';
import { PremiumBadge } from '@/components/ui/premium-badge';
import { ShimmerText } from '@/components/ui/shimmer-text';
import { useTheme } from '@/contexts/theme-context';
import { buildChosenNameShare } from '@/constants/links';
import { Events, trackEvent } from '@/lib/analytics';

interface CelebrationModalProps {
  visible: boolean;
  onClose: () => void;
  /** Match-acceptance API: when set (and `title` is not), the headline shows the name and subtitle defaults to "You both chose {nameName}". */
  nameName?: string;
  /** Names the user has swiped, shown on the chosen-name share card (#625). */
  swipeCount?: number;
  /** Generalized headline. Falls back to `nameName` for the match-acceptance flow. */
  title?: string;
  /** Generalized subtitle. Falls back to `You both chose ${nameName}`. */
  subtitle?: string;
  /** Primary CTA label. Defaults to "Share with Family" (which triggers Share). */
  primaryButtonLabel?: string;
  /** Primary CTA handler. Defaults to opening the system share sheet for the chosen name. */
  onPrimaryPress?: () => void;
  /** Secondary CTA label. Defaults to "Done". */
  secondaryButtonLabel?: string;
  /** Hide the share button styling/Share-sheet default, e.g. for the Premium celebration. */
  hideShare?: boolean;
  /**
   * 'premium' (#534): the purchase confirmation. A Premium badge with
   * twinkling sparkles instead of confetti, a shimmering title, and only the
   * primary button.
   */
  variant?: 'match' | 'premium';
}

export function CelebrationModal({
  visible,
  onClose,
  nameName,
  swipeCount,
  title,
  subtitle,
  primaryButtonLabel,
  onPrimaryPress,
  secondaryButtonLabel = 'Done',
  hideShare = false,
  variant = 'match',
}: CelebrationModalProps) {
  const { colors } = useTheme();
  const isPremium = variant === 'premium';
  useEffect(() => {
    if (visible) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  }, [visible]);

  const handleShare = async () => {
    if (!nameName) return;
    try {
      const result = await Share.share({
        message: buildChosenNameShare(nameName, swipeCount),
        title: "We've chosen a name",
      });
      trackEvent(Events.NAMES_SHARED, {
        source: 'chosen_name',
        card: 'name',
        count: 1,
        completed: result.action === Share.sharedAction,
      });
    } catch (err: unknown) {
      // RN Share resolves (not throws) on user cancel — any throw here is a
      // real failure (no share extension on simulator, sandbox/asset errors),
      // so report it instead of swallowing silently (#206).
      Sentry.captureException(err, { tags: { flow: 'share_match' } });
    }
  };

  const headline = title ?? nameName ?? '';
  const subtitleText = subtitle ?? (nameName ? `You both chose ${nameName}` : '');
  const resolvedPrimaryLabel = primaryButtonLabel ?? (hideShare ? 'Continue' : 'Share with Family');
  const resolvedPrimaryPress = onPrimaryPress ?? (hideShare ? onClose : handleShare);

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      {!isPremium && <Confetti visible={visible} />}
      <View style={[styles.overlay, isPremium && styles.overlaySolid]}>
        <Animated.View entering={FadeIn.duration(400)} style={styles.content}>
          {isPremium ? (
            <>
              <PremiumBadge />
              <Animated.View entering={FadeIn.delay(300).duration(500)} style={styles.titleWrap}>
                <ShimmerText style={[styles.name, styles.nameInWrap]} shimmerColor={colors.primary}>
                  {headline}
                </ShimmerText>
              </Animated.View>
            </>
          ) : (
            <Animated.Text
              entering={ZoomIn.delay(200).duration(500).springify()}
              style={styles.name}
            >
              {headline}
            </Animated.Text>
          )}

          {subtitleText.length > 0 && (
            <Animated.Text entering={FadeIn.delay(500).duration(400)} style={styles.subtitle}>
              {subtitleText}
            </Animated.Text>
          )}

          <Animated.View entering={FadeIn.delay(800).duration(400)} style={styles.buttons}>
            <GradientButton title={resolvedPrimaryLabel} onPress={resolvedPrimaryPress} />
            {!isPremium && <PlainButton title={secondaryButtonLabel} onPress={onClose} />}
          </Animated.View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  // The purchase screen stands on its own, like the mockup: no app showing through.
  overlaySolid: {
    backgroundColor: '#fff',
  },
  content: {
    alignItems: 'center',
    width: '100%',
  },
  name: {
    fontSize: 52,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    color: '#2D1B4E',
    textAlign: 'center',
    marginBottom: 16,
  },
  titleWrap: {
    marginBottom: 16,
  },
  nameInWrap: {
    marginBottom: 0,
    fontSize: 46,
    lineHeight: 50,
  },
  subtitle: {
    fontSize: 18,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    textAlign: 'center',
    marginBottom: 48,
  },
  buttons: {
    width: '100%',
    gap: 12,
  },
});
