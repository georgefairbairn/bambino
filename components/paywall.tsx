import { useEffect, useState } from 'react';
import { ActivityIndicator, View, Text, Pressable, StyleSheet, Alert } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { usePurchases } from '@/hooks/use-purchases';
import { BUTTON_TEXT, Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { AnimatedBottomSheet } from '@/components/ui/animated-bottom-sheet';
import { GradientButton } from '@/components/ui/gradient-button';
import { CelebrationModal } from '@/components/matches/celebration-modal';
import { ReviewCarousel } from '@/components/ui/review-carousel';
import { trackEvent, Events } from '@/lib/analytics';
import { PlainButton } from '@/components/ui/plain-button';
import { isChosenClerkPhoto } from '@/convex/validation';

interface PaywallProps {
  visible: boolean;
  onClose: () => void;
  trigger?: 'match_limit' | 'swipe_allowance';
}

function pluralName(n: number) {
  return n === 1 ? 'name' : 'names';
}

/**
 * One half of the couple: their photo when they chose one (an upload, or their
 * Google/Apple picture), otherwise their initial on a themed gradient. Never
 * Clerk's generated default avatar, which would show most couples as two
 * identical grey circles.
 */
function Avatar({
  name,
  imageUrl,
  gradient,
}: {
  name?: string | null;
  imageUrl?: string | null;
  gradient: [string, string];
}) {
  if (imageUrl && isChosenClerkPhoto(imageUrl)) {
    return (
      <View style={styles.avatarRing}>
        <Image source={{ uri: imageUrl }} style={styles.avatar} contentFit="cover" />
      </View>
    );
  }
  // A partner who hasn't set a name yet gets a person glyph, not a "?" — the
  // question mark reads as an error rather than as someone.
  const initial = (name ?? '').trim().charAt(0).toUpperCase();
  return (
    <View style={styles.avatarRing}>
      <LinearGradient
        colors={gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.avatar}
      >
        {initial ? (
          <Text style={styles.avatarInitial}>{initial}</Text>
        ) : (
          <Ionicons name="person" size={28} color="#fff" />
        )}
      </LinearGradient>
    </View>
  );
}

function Benefit({
  icon,
  title,
  detail,
  color,
  background,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  detail: string;
  color: string;
  background: string;
}) {
  return (
    <View style={styles.benefit}>
      <View style={[styles.benefitIcon, { backgroundColor: background }]}>
        <Ionicons name={icon} size={20} color={color} />
      </View>
      <View style={styles.benefitText}>
        <Text style={styles.benefitTitle}>{title}</Text>
        <Text style={styles.benefitDetail}>{detail}</Text>
      </View>
    </View>
  );
}

export function Paywall({ visible, onClose, trigger = 'match_limit' }: PaywallProps) {
  const { colors, gradients } = useTheme();
  const { packages, purchasePremium, restorePurchases, isLoading } = usePurchases();
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [showCelebration, setShowCelebration] = useState(false);

  const matchAccess = useQuery(api.matches.getMatchAccess);
  const partnerInfo = useQuery(api.partners.getPartnerInfo);
  const currentUser = useQuery(api.users.getCurrentUser);

  const hasPackages = packages.length > 0;
  // No hardcoded fallback: priceString is region-localized (e.g. CA$9.99), so
  // show no price until the real one resolves. The price appears only on the
  // button, never repeated on the page.
  const price = packages[0]?.product.priceString;

  const locked = matchAccess?.locked ?? 0;
  const total = matchAccess?.total ?? 0;
  const hasLockedMatches = trigger === 'match_limit' && matchAccess !== undefined && locked > 0;

  const partnerName: string | undefined = partnerInfo?.partner?.name;
  const covers = partnerName ? `you and ${partnerName}` : 'you and your partner';

  // The page is the same for every trigger. From the Matches tab, the one
  // fact that matters (how many names you both liked) leads the subtitle.
  const subtitle = hasLockedMatches
    ? `${partnerName ? `You and ${partnerName}` : 'You and your partner'} both liked ${total} ${pluralName(total)}. One payment unlocks them all, for both of you.`
    : `One payment covers ${covers}.`;

  const ctaLabel = price ? `Unlock for ${price}` : 'Unlock';

  useEffect(() => {
    if (visible) trackEvent(Events.PAYWALL_SHOWN, { trigger });
  }, [visible, trigger]);

  const handlePurchase = async () => {
    setIsPurchasing(true);
    trackEvent(Events.PURCHASE_ATTEMPTED, { trigger });
    try {
      const success = await purchasePremium();
      if (success) {
        trackEvent(Events.PURCHASE_COMPLETED, { trigger });
        setShowCelebration(true);
      } else {
        trackEvent(Events.PURCHASE_FAILED, { trigger, reason: 'cancelled_or_failed' });
      }
    } finally {
      setIsPurchasing(false);
    }
  };

  const handleCelebrationClose = () => {
    setShowCelebration(false);
    onClose();
  };

  const handleRestore = async () => {
    setIsRestoring(true);
    try {
      const success = await restorePurchases();
      if (success) {
        trackEvent(Events.PURCHASE_RESTORED);
        onClose();
        Alert.alert('Purchase restored', 'Premium is back on.');
      } else {
        Alert.alert('No purchase found', "We couldn't find an earlier purchase to restore.");
      }
    } finally {
      setIsRestoring(false);
    }
  };

  const iconColor = colors.tabActive;
  const iconBackground = colors.primaryLight;

  return (
    <>
      <AnimatedBottomSheet
        visible={visible && !showCelebration}
        onClose={onClose}
        style={{ paddingHorizontal: 24, paddingTop: 12, paddingBottom: 36 }}
      >
        <View style={styles.topRow}>
          <Pressable
            style={styles.closeButton}
            onPress={onClose}
            accessibilityLabel="Close"
            accessibilityRole="button"
          >
            <Ionicons name="close" size={24} color="#6B5B7B" />
          </Pressable>
        </View>

        <View style={styles.avatarPair}>
          <Avatar
            name={currentUser?.name}
            imageUrl={currentUser?.imageUrl}
            gradient={gradients.buttonPrimary as [string, string]}
          />
          <View style={styles.avatarOverlap}>
            <Avatar
              name={partnerInfo?.partner?.name}
              imageUrl={partnerInfo?.partner?.imageUrl}
              // The partner gets the shared purple accent so the two people
              // read as two (the theme's own secondary is too close to primary).
              gradient={gradients.accent as unknown as [string, string]}
            />
          </View>
        </View>

        <View style={styles.header}>
          <Text style={styles.title}>Bambino Premium</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>

        <View style={styles.benefits}>
          <Benefit
            icon="heart"
            title="Unlimited swipes"
            detail="No daily limit, for either of you"
            color={iconColor}
            background={iconBackground}
          />
          <Benefit
            icon="people"
            title="Every match"
            detail="See all the names you both like"
            color={iconColor}
            background={iconBackground}
          />
          <Benefit
            icon="checkmark-circle"
            title="Propose a name"
            detail="Suggest a final pick to your partner"
            color={iconColor}
            background={iconBackground}
          />
        </View>

        <ReviewCarousel dotColor={colors.primary} />

        <View style={{ marginBottom: 8 }}>
          {!hasPackages && !isLoading ? (
            <View style={styles.errorState}>
              <Text style={styles.errorText}>
                Couldn&apos;t load the price. Check your connection.
              </Text>
              <PlainButton title="Dismiss" onPress={onClose} />
            </View>
          ) : (
            <GradientButton
              title={ctaLabel}
              onPress={handlePurchase}
              loading={isPurchasing}
              disabled={isPurchasing || isLoading}
              shimmer
            />
          )}
        </View>
        <Text style={styles.oneTime}>One-time purchase. No subscription.</Text>
        {/* A rare action, so a quiet text button at the bottom (#534). */}
        <Pressable
          style={styles.restoreButton}
          onPress={handleRestore}
          disabled={isPurchasing || isRestoring}
          accessibilityLabel="Restore Purchase"
          accessibilityRole="button"
          hitSlop={8}
        >
          {isRestoring ? (
            <ActivityIndicator size="small" color="#6B5B7B" />
          ) : (
            <Text style={styles.restoreButtonText}>Restore Purchase</Text>
          )}
        </Pressable>
      </AnimatedBottomSheet>

      <CelebrationModal
        visible={showCelebration}
        onClose={handleCelebrationClose}
        title="Bambino Premium"
        subtitle={`Premium is on for ${covers}.`}
        primaryButtonLabel="Start Exploring"
        onPrimaryPress={handleCelebrationClose}
        hideShare
        variant="premium"
      />
    </>
  );
}

const styles = StyleSheet.create({
  closeButton: {
    padding: 8,
  },
  avatarPair: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginBottom: 16,
  },
  avatarOverlap: {
    marginLeft: -18,
  },
  avatarRing: {
    borderWidth: 3,
    borderColor: '#fff',
    borderRadius: 36,
    overflow: 'hidden',
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    fontSize: 26,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    color: '#fff',
  },
  header: {
    alignItems: 'center',
    marginBottom: 18,
  },
  title: {
    fontSize: 24,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    color: '#2D1B4E',
    textAlign: 'center',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 16,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    textAlign: 'center',
    lineHeight: 23,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  benefits: {
    gap: 14,
    marginBottom: 18,
  },
  benefit: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  benefitIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  benefitText: {
    flex: 1,
  },
  benefitTitle: {
    fontSize: 16,
    fontFamily: Fonts?.sans,
    fontWeight: '700',
    color: '#2D1B4E',
  },
  benefitDetail: {
    fontSize: 15,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
  },
  oneTime: {
    fontSize: 13,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    textAlign: 'center',
  },
  restoreButton: {
    alignSelf: 'center',
    marginTop: 6,
    padding: 8,
  },
  restoreButtonText: {
    ...BUTTON_TEXT.link,
    color: '#6B5B7B',
  },
  errorState: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
  },
  errorText: {
    fontSize: 14,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    textAlign: 'center',
  },
});
