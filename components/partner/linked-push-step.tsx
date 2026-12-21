import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Fonts } from '@/constants/theme';
import { GradientBackground } from '@/components/ui/gradient-background';
import { GradientButton } from '@/components/ui/gradient-button';
import { PlainButton } from '@/components/ui/plain-button';
import { StepDots } from '@/components/ui/step-dots';

/**
 * The linked flow's notifications step (#822): what a match notification
 * looks like (the same words convex/selections.ts sends), then the ask.
 */
export function LinkedPushStep({
  partner,
  progress,
  onAllow,
  onDecline,
}: {
  /** First name, or "your partner". */
  partner: string;
  progress: { count: number; index: number };
  onAllow: () => Promise<void>;
  onDecline: () => void;
}) {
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
    <GradientBackground animateEntrance={false}>
      <SafeAreaView style={styles.page}>
        <Text style={styles.title} accessibilityRole="header">
          Know when you match
        </Text>
        <Text style={styles.subtitle}>
          {`We'll tell you when you and ${partner} like the same name.`}
        </Text>

        <View style={styles.middle}>
          <View style={styles.preview} accessible accessibilityLabel="Example match notification">
            <Image
              source={require('@/assets/images/icon.png')}
              style={styles.icon}
              contentFit="cover"
            />
            <View style={styles.previewText}>
              <View style={styles.previewTop}>
                <Text style={styles.previewTitle}>It&apos;s a match!</Text>
                <Text style={styles.previewTime}>now</Text>
              </View>
              <Text style={styles.previewBody}>{`You and ${partner} liked the same name.`}</Text>
            </View>
          </View>
        </View>

        <View style={styles.actions}>
          <View style={styles.dots}>
            <StepDots {...progress} />
          </View>
          <GradientButton
            testID="linked-push-allow"
            title="Allow Notifications"
            onPress={handleAllow}
            loading={isRequesting}
          />
          <PlainButton
            testID="linked-push-not-now"
            title="Not Now"
            onPress={onDecline}
            disabled={isRequesting}
          />
        </View>
      </SafeAreaView>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, paddingHorizontal: 24, paddingTop: 36, paddingBottom: 16 },
  title: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 30,
    lineHeight: 34,
    color: '#2D1B4E',
    textAlign: 'center',
    marginBottom: 10,
  },
  subtitle: {
    fontFamily: Fonts?.sans,
    fontSize: 17,
    lineHeight: 24,
    color: '#6B5B7B',
    textAlign: 'center',
  },
  middle: { flex: 1, justifyContent: 'center' },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 13,
    shadowColor: '#059669',
    shadowOpacity: 0.12,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  icon: { width: 40, height: 40, borderRadius: 9 },
  previewText: { flex: 1 },
  previewTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  previewTitle: {
    fontFamily: Fonts?.sans,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '700',
    color: '#2D1B4E',
  },
  previewTime: { fontFamily: Fonts?.sans, fontSize: 13, color: '#A89BB5' },
  previewBody: { fontFamily: Fonts?.sans, fontSize: 15, lineHeight: 20, color: '#2D1B4E' },
  actions: { gap: 12 },
  dots: { marginBottom: 6 },
});
