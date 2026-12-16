import { useState, useRef, useCallback, useEffect } from 'react';
import { View, Text, Pressable, StyleSheet, FlatList, Dimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { BUTTON_TEXT } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { Events, trackEvent } from '@/lib/analytics';
import { SwipeDemo } from './swipe-demo';
import { MultiplayerIntro } from './multiplayer-intro';
import { GradientButton } from '@/components/ui/gradient-button';
import { StepDots } from '@/components/ui/step-dots';
import { LinkedRow } from './linked-row';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface OnboardingScreensProps {
  onComplete: () => void;
  /**
   * 'new': ends on "Bambino works best with two" with Invite / Later.
   * 'joining': the partner who came with a code skips the invite slide (#394).
   */
  variant?: 'new' | 'joining';
  /** Opens the share sheet for the user's code; resolves when it closes. */
  onInvite?: () => Promise<void>;
  /** The user was invited and has their partner's code: open code entry. */
  onHaveCode?: () => void;
  /** Steps in the whole onboarding, for the dots (these slides come first). */
  stepCount: number;
  /** Linked (entered a code, or the partner did): the last slide says so. */
  linked?: boolean;
}

// The welcome splash was dropped (build 31 notes): the sign-in screen already
// shows the brand, so onboarding starts on how swiping works.
const ALL_SCREENS = [
  { id: 'swipe', component: SwipeDemo },
  { id: 'two', component: MultiplayerIntro },
];

export function OnboardingScreens({
  onComplete,
  variant = 'new',
  onInvite,
  onHaveCode,
  stepCount,
  linked = false,
}: OnboardingScreensProps) {
  const SCREENS = variant === 'joining' ? ALL_SCREENS.slice(0, 1) : ALL_SCREENS;
  const TOTAL_SCREENS = SCREENS.length;
  const [isInviting, setIsInviting] = useState(false);
  // Once they've sent an invite, the skip link becomes a plain Next.
  const [invited, setInvited] = useState(false);
  const { gradients } = useTheme();
  const [currentIndex, setCurrentIndex] = useState(0);
  const flatListRef = useRef<FlatList>(null);

  // Fire onboarding_started once when the carousel mounts
  useEffect(() => {
    trackEvent(Events.ONBOARDING_STARTED);
  }, []);

  const handleNext = useCallback(() => {
    if (currentIndex < TOTAL_SCREENS - 1) {
      const nextIndex = currentIndex + 1;
      flatListRef.current?.scrollToIndex({ index: nextIndex });
      setCurrentIndex(nextIndex);
      trackEvent(Events.ONBOARDING_SLIDE_ADVANCED, { slide_index: nextIndex });
    } else {
      trackEvent(Events.ONBOARDING_COMPLETED);
      onComplete();
    }
  }, [currentIndex, onComplete, TOTAL_SCREENS]);

  const isLastScreen = currentIndex === TOTAL_SCREENS - 1;

  const renderScreen = useCallback(
    ({ item, index }: { item: (typeof SCREENS)[number]; index: number }) => {
      const Screen = item.component;
      return (
        <View style={styles.screenWrapper}>
          <Screen isActive={index === currentIndex} />
        </View>
      );
    },
    [currentIndex],
  );

  return (
    <View style={styles.container}>
      {/* Background gradient */}
      <LinearGradient
        colors={[...gradients.screenBg]}
        style={StyleSheet.absoluteFill}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
      />

      {/* Screen carousel */}
      <FlatList
        ref={flatListRef}
        data={SCREENS}
        renderItem={renderScreen}
        keyExtractor={(item) => item.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        scrollEnabled={false}
        scrollEventThrottle={16}
      />

      {/* Bottom area: dots + button */}
      <View style={styles.bottomArea}>
        <StepDots count={stepCount} index={currentIndex} />

        {isLastScreen && variant === 'new' && linked ? (
          <View style={styles.actionStack}>
            <LinkedRow />
            <View style={styles.compactNext}>
              <GradientButton title="Next" onPress={handleNext} testID="onboarding-linked-next" />
            </View>
          </View>
        ) : isLastScreen && variant === 'new' ? (
          <View style={styles.actionStack}>
            <GradientButton
              title="Invite Your Partner"
              loading={isInviting}
              onPress={async () => {
                setIsInviting(true);
                try {
                  await onInvite?.();
                  setInvited(true);
                } finally {
                  setIsInviting(false);
                }
              }}
            />
            {/* Someone whose partner already invited them shouldn't be pushed to
                invite back, so give them a way in with the code here too. */}
            <GradientButton
              title="I Have a Code"
              variant="secondary"
              onPress={() => {
                trackEvent(Events.ONBOARDING_HAVE_CODE);
                onHaveCode?.();
              }}
              testID="onboarding-have-code"
            />
            <Pressable
              onPress={handleNext}
              accessibilityRole="button"
              accessibilityLabel={invited ? 'Next' : "I'll Do This Later"}
              style={styles.laterLink}
            >
              {/* NativeWind drops a Pressable style function, which left this
                  link uncentred; pressed feedback goes on the inner text. */}
              {({ pressed }) => (
                <Text style={[styles.laterText, pressed && styles.laterPressed]}>
                  {invited ? 'Next' : "I'll Do This Later"}
                </Text>
              )}
            </Pressable>
          </View>
        ) : (
          <Pressable onPress={handleNext}>
            <LinearGradient
              colors={[...gradients.buttonPrimary]}
              style={styles.ctaButton}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <Text style={styles.ctaText}>
                {!isLastScreen ? 'Next' : variant === 'joining' ? 'Continue' : 'Next'}
              </Text>
            </LinearGradient>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  screenWrapper: {
    width: SCREEN_WIDTH,
    flex: 1,
    overflow: 'hidden',
  },
  bottomArea: {
    position: 'absolute',
    bottom: 50,
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: 16,
  },
  actionStack: {
    alignSelf: 'stretch',
    paddingHorizontal: 24,
    gap: 10,
  },
  compactNext: {
    alignSelf: 'center',
    minWidth: 220,
    marginTop: 6,
  },
  ctaButton: {
    paddingVertical: 14,
    paddingHorizontal: 60,
    borderRadius: 14,
    minWidth: 220,
    alignItems: 'center',
  },
  laterLink: {
    alignSelf: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  laterPressed: {
    opacity: 0.6,
  },
  laterText: {
    ...BUTTON_TEXT.link,
    fontSize: 16,
    color: '#6B5B7B',
  },
  ctaText: {
    ...BUTTON_TEXT.cta,
    color: '#FFFFFF',
  },
});
