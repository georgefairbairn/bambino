import { ActivityIndicator, Platform, Pressable, StyleSheet, Text } from 'react-native';
import { BUTTON_TEXT, Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { GradientButton } from '@/components/ui/gradient-button';
import type { usePaywallActions } from '@/hooks/use-paywall-actions';

type PaywallActions = ReturnType<typeof usePaywallActions>;

/** The purchase button with the store's price, or why there isn't one. */
export function UnlockButton({ actions }: { actions: PaywallActions }) {
  if (!actions.hasPackages && !actions.isLoading) {
    return <Text style={styles.small}>Couldn&apos;t load the price. Check your connection.</Text>;
  }
  return (
    <GradientButton
      testID="story-unlock"
      title={actions.ctaLabel}
      onPress={actions.purchase}
      loading={actions.isPurchasing}
      disabled={actions.busy || actions.isLoading}
      shimmer
    />
  );
}

// Apple offer codes; Google Play has its own promo codes, so iOS only.
export const HAS_DISCOUNT_LINK = Platform.OS === 'ios';

export function DiscountLink({ actions }: { actions: PaywallActions }) {
  const { colors } = useTheme();
  if (!HAS_DISCOUNT_LINK) return null;
  return (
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
  );
}

const styles = StyleSheet.create({
  small: { fontFamily: Fonts?.sans, fontSize: 13, color: '#6B5B7B', textAlign: 'center' },
  link: { padding: 8, alignSelf: 'center' },
  linkText: { ...BUTTON_TEXT.link },
});
