import { useEffect, useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { GradientButton } from '@/components/ui/gradient-button';
import { StepDots } from '@/components/ui/step-dots';
import { Sparkle, SPARKLES } from '@/components/ui/premium-badge';
import { CoupleAvatars } from '@/components/ui/couple-avatars';
import { LinkedPushStep } from './linked-push-step';
import { PremiumStoryScreen, UnlockedStoryScreen } from '@/components/premium-story';
import { PremiumCelebration } from '@/components/premium-celebration';
import { Events, trackEvent } from '@/lib/analytics';

export type LinkedModalAction = 'start_swiping' | 'purchased';

interface PartnerLinkedModalProps {
  visible: boolean;
  me?: Person;
  partnerName?: string | null;
  partnerImageUrl?: string | null;
  /** Free couples get the story with Unlock / Not Now. */
  isPremium: boolean;
  /** Include the notifications step. Must not change while open. */
  askForPush: boolean;
  onPushShown: () => void;
  onAllowPush: () => Promise<void>;
  onDeclinePush: () => Promise<void>;
  onClose: (action: LinkedModalAction) => void;
}

function firstName(name?: string | null) {
  return name?.trim().split(/\s+/)[0] || null;
}

interface Person {
  name?: string | null;
  imageUrl?: string | null;
}

/** The couple's avatars (photos or initials, as on the Premium page) with the Premium screen's sparkles. */
function PairBadge({ me, partner }: { me: Person; partner: Person }) {
  const { colors } = useTheme();
  return (
    <View style={styles.pairWrap} accessible accessibilityLabel="You and your partner">
      <View style={styles.sparkleField}>
        {SPARKLES.map((s, i) => (
          <Sparkle key={i} {...s} x={s.x * 1.3} color={colors.primary} />
        ))}
      </View>
      <Animated.View entering={ZoomIn.delay(150).duration(500).springify()}>
        <CoupleAvatars me={me} partner={partner} size={AVATAR} />
      </Animated.View>
    </View>
  );
}

/**
 * Shown to both partners once they link (#674): "You're linked with Sam" (the
 * avatars and a plain title, like the Premium purchase screen), the
 * notifications ask unless they've already answered it (#822), then the
 * animated "Find a name you both love" story, which makes clear that proposing
 * needs Premium. Free couples see it with Unlock / Not Now; Premium couples
 * see it unlocked.
 */
export function PartnerLinkedModal({
  visible,
  me,
  partnerName,
  partnerImageUrl,
  isPremium,
  askForPush,
  onPushShown,
  onAllowPush,
  onDeclinePush,
  onClose,
}: PartnerLinkedModalProps) {
  const [step, setStep] = useState<'linked' | 'push' | 'story'>('linked');
  // Bought on the story: the one Premium confirmation, then close (#686).
  const [celebrating, setCelebrating] = useState(false);
  const partner = firstName(partnerName) ?? 'your partner';

  // Start from the first step each time it opens.
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setStep('linked');
      setCelebrating(false);
    }
  }

  useEffect(() => {
    if (visible) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, [visible]);

  useEffect(() => {
    // The push step reports itself as push_prompt_shown; 1 and 2 keep their
    // meaning from before it existed.
    if (visible && step !== 'push')
      trackEvent(Events.LINK_TOUR_STEP, { step: step === 'story' ? 2 : 1 });
  }, [visible, step]);

  const close = (action: LinkedModalAction) => {
    trackEvent(Events.LINK_CELEBRATION_ACTION, { action });
    onClose(action);
  };

  const steps = askForPush ? 3 : 2;
  const progress = { count: steps, index: steps - 1 };

  return (
    <>
      <Modal
        visible={visible && !celebrating}
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {}}
      >
        {step === 'linked' ? (
          <View style={styles.solid}>
            <SafeAreaView style={styles.page}>
              <View style={styles.center}>
                <PairBadge
                  me={me ?? {}}
                  partner={{ name: partnerName, imageUrl: partnerImageUrl }}
                />
                <Animated.Text
                  entering={FadeIn.delay(300).duration(500)}
                  style={styles.title}
                  accessibilityRole="header"
                >
                  {`You're linked\nwith ${partner}`}
                </Animated.Text>
              </View>
              <Animated.View entering={FadeIn.delay(700).duration(400)} style={styles.actions}>
                <StepDots count={steps} index={0} />
                <View style={styles.compact}>
                  <GradientButton
                    testID="linked-next"
                    title="Next"
                    onPress={() => {
                      if (askForPush) onPushShown();
                      setStep(askForPush ? 'push' : 'story');
                    }}
                  />
                </View>
              </Animated.View>
            </SafeAreaView>
          </View>
        ) : step === 'push' ? (
          <LinkedPushStep
            partner={partner}
            progress={{ count: steps, index: 1 }}
            onAllow={async () => {
              await onAllowPush();
              setStep('story');
            }}
            onDecline={() => {
              onDeclinePush();
              setStep('story');
            }}
          />
        ) : isPremium && !celebrating ? (
          <UnlockedStoryScreen
            partnerName={partnerName}
            buttonLabel="Start Swiping"
            progress={progress}
            onDone={() => close('start_swiping')}
          />
        ) : (
          <PremiumStoryScreen
            trigger="link_story"
            progress={progress}
            onPurchased={() => setCelebrating(true)}
            onContinueFree={() => close('start_swiping')}
          />
        )}
      </Modal>
      <PremiumCelebration visible={visible && celebrating} onClose={() => close('purchased')} />
    </>
  );
}

const AVATAR = 96;

const styles = StyleSheet.create({
  solid: { flex: 1, backgroundColor: '#fff' },
  page: { flex: 1, paddingHorizontal: 24, paddingBottom: 16 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  pairWrap: {
    width: AVATAR * 2,
    height: AVATAR + 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  sparkleField: {
    position: 'absolute',
    width: 112,
    height: 112,
    left: (AVATAR * 2 - 112) / 2,
    top: (AVATAR + 20 - 112) / 2,
  },
  title: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 36,
    lineHeight: 40,
    color: '#2D1B4E',
    textAlign: 'center',
  },
  actions: { alignItems: 'center', gap: 16, paddingBottom: 18 },
  compact: { minWidth: 220 },
});
