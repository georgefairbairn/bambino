import { useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FREE_DAILY_SWIPES } from '@/constants/purchases';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { AnimatedBottomSheet } from '@/components/ui/animated-bottom-sheet';
import { GradientButton } from '@/components/ui/gradient-button';
import { PlainButton } from '@/components/ui/plain-button';

export type PushPrimingReason = 'match' | 'invite' | 'linked' | 'swipes';

const COPY: Record<
  PushPrimingReason,
  { icon: keyof typeof Ionicons.glyphMap; title: string; subtitle: string; allow?: string }
> = {
  match: {
    icon: 'heart',
    title: "Don't miss a match",
    subtitle: 'Get a notification the moment you and your partner like the same name.',
  },
  invite: {
    icon: 'people',
    title: 'Know when they join',
    subtitle: "We'll let you know as soon as your partner links up, and every time you match.",
  },
  linked: {
    icon: 'heart',
    title: "You're linked",
    subtitle: "Turn on notifications and we'll tell you the moment you both like the same name.",
  },
  swipes: {
    icon: 'notifications',
    title: 'Swipe again tomorrow',
    subtitle: `We'll let you know when your ${FREE_DAILY_SWIPES} free swipes are back.`,
    allow: 'Notify Me',
  },
};

interface PushPrimingSheetProps {
  visible: boolean;
  reason: PushPrimingReason;
  /** Partner's first name, for the 'linked' title ("You're linked with Alex"). */
  partnerName?: string | null;
  onAllow: () => Promise<void>;
  onDismiss: () => void;
}

export function PushPrimingSheet({
  visible,
  reason,
  partnerName,
  onAllow,
  onDismiss,
}: PushPrimingSheetProps) {
  const { colors } = useTheme();
  const copy = COPY[reason];
  const title =
    reason === 'linked' && partnerName ? `You're linked with ${partnerName}` : copy.title;
  const [isRequesting, setIsRequesting] = useState(false);

  const handleAllow = async () => {
    setIsRequesting(true);
    try {
      await onAllow();
    } finally {
      setIsRequesting(false);
    }
  };

  return (
    <AnimatedBottomSheet visible={visible} onClose={onDismiss} maxHeight="50%">
      <View style={styles.content}>
        <View style={[styles.iconCircle, { backgroundColor: colors.primaryLight }]}>
          <Ionicons name={copy.icon} size={32} color={colors.primary} />
        </View>

        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{copy.subtitle}</Text>

        <View style={styles.buttons}>
          <GradientButton
            title={copy.allow ?? 'Allow Notifications'}
            onPress={handleAllow}
            loading={isRequesting}
          />
          <PlainButton
            testID="push-not-now"
            title="Not Now"
            onPress={onDismiss}
            disabled={isRequesting}
          />
        </View>
      </View>
    </AnimatedBottomSheet>
  );
}

const styles = StyleSheet.create({
  content: {
    alignItems: 'center',
    paddingBottom: 36,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 22,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    color: '#2D1B4E',
    textAlign: 'center',
    marginBottom: 8,
    paddingHorizontal: 24,
  },
  subtitle: {
    fontSize: 14,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    textAlign: 'center',
    marginBottom: 24,
    paddingHorizontal: 24,
    lineHeight: 20,
  },
  buttons: {
    width: '100%',
    paddingHorizontal: 24,
    gap: 12,
  },
});
