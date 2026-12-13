import { useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { GradientBackground } from '@/components/ui/gradient-background';
import { GradientButton } from '@/components/ui/gradient-button';
import { PlainButton } from '@/components/ui/plain-button';
import { ReviewCarousel } from '@/components/ui/review-carousel';
import { Fonts, BUTTON_TEXT } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { usePurchases } from '@/hooks/use-purchases';
import { Events, trackEvent } from '@/lib/analytics';

const BENEFITS = ['Unlimited swipes', 'Every match, plus proposing a name'];

/**
 * Optional Premium offer at the end of onboarding for new users (#394). One
 * decision: buy for both of you, or carry on free. The price is only on the
 * button.
 */
export function PremiumOffer({ onDone }: { onDone: () => void }) {
  const { colors } = useTheme();
  const { packages, purchasePremium, restorePurchases, isLoading } = usePurchases();
  const [isPurchasing, setIsPurchasing] = useState(false);
  const price = packages[0]?.product.priceString;

  useEffect(() => {
    trackEvent(Events.PAYWALL_SHOWN, { trigger: 'onboarding' });
  }, []);

  const finish = (action: 'purchased' | 'free' | 'close' | 'restored') => {
    trackEvent(Events.ONBOARDING_OFFER_ACTION, { action });
    onDone();
  };

  const handlePurchase = async () => {
    setIsPurchasing(true);
    trackEvent(Events.PURCHASE_ATTEMPTED, { trigger: 'onboarding' });
    try {
      if (await purchasePremium()) {
        trackEvent(Events.PURCHASE_COMPLETED, { trigger: 'onboarding' });
        finish('purchased');
      } else {
        trackEvent(Events.PURCHASE_FAILED, {
          trigger: 'onboarding',
          reason: 'cancelled_or_failed',
        });
      }
    } finally {
      setIsPurchasing(false);
    }
  };

  const handleRestore = async () => {
    if (await restorePurchases()) {
      trackEvent(Events.PURCHASE_RESTORED);
      finish('restored');
    } else {
      Alert.alert('No purchase found', "We couldn't find an earlier purchase to restore.");
    }
  };

  return (
    <GradientBackground>
      <View style={styles.container}>
        <Pressable
          style={styles.close}
          onPress={() => finish('close')}
          accessibilityRole="button"
          accessibilityLabel="Close"
        >
          <Ionicons name="close" size={24} color="#6B5B7B" />
        </Pressable>

        <View style={[styles.iconCircle, { backgroundColor: colors.primaryLight }]}>
          <Ionicons name="people" size={34} color={colors.tabActive} />
        </View>
        <Text style={styles.title}>Premium for both of you</Text>
        <Text style={styles.subtitle}>Pay once and your partner gets it too.</Text>

        <View style={styles.benefits}>
          {BENEFITS.map((b) => (
            <View key={b} style={styles.benefit}>
              <Ionicons name="checkmark-circle" size={22} color={colors.tabActive} />
              <Text style={styles.benefitText}>{b}</Text>
            </View>
          ))}
        </View>

        <View style={styles.reviews}>
          <ReviewCarousel dotColor={colors.primary} />
        </View>

        <View style={styles.actions}>
          <Text style={styles.fine}>One-time purchase. No subscription.</Text>
          <GradientButton
            title={price ? `Unlock for ${price}` : 'Unlock'}
            onPress={handlePurchase}
            loading={isPurchasing}
            disabled={isPurchasing || isLoading || packages.length === 0}
            shimmer
          />
          <PlainButton title="Continue With Free" onPress={() => finish('free')} />
          <Pressable onPress={handleRestore} accessibilityRole="button" style={styles.restore}>
            <Text style={styles.restoreText}>Restore Purchase</Text>
          </Pressable>
        </View>
      </View>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 64,
    paddingBottom: 40,
  },
  close: {
    alignSelf: 'flex-end',
    padding: 8,
  },
  iconCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
    marginBottom: 20,
  },
  title: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 28,
    color: '#2D1B4E',
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontFamily: Fonts?.sans,
    fontSize: 17,
    color: '#6B5B7B',
    textAlign: 'center',
  },
  benefits: {
    alignSelf: 'stretch',
    marginTop: 28,
    gap: 14,
  },
  benefit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  benefitText: {
    fontFamily: Fonts?.sans,
    fontSize: 17,
    color: '#2D1B4E',
  },
  reviews: {
    alignSelf: 'stretch',
    marginTop: 28,
  },
  actions: {
    marginTop: 'auto',
    alignSelf: 'stretch',
    gap: 10,
  },
  fine: {
    fontFamily: Fonts?.sans,
    fontSize: 14,
    color: '#6B5B7B',
    textAlign: 'center',
  },
  restore: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  restoreText: {
    ...BUTTON_TEXT.link,
    color: '#6B5B7B',
  },
});
