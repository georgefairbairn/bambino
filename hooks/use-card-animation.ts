import { useCallback } from 'react';
import {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  runOnJS,
  interpolate,
  Extrapolation,
} from 'react-native-reanimated';
import { MAX_ROTATION, EXIT_X, EXIT_Y, SPRING_CONFIG, TIMING_CONFIG } from '@/constants/swipe';

export type SwipeDirection = 'left' | 'right';

interface UseCardAnimationOptions {
  onSwipeComplete?: (direction: SwipeDirection) => void;
}

export function useCardAnimation(options: UseCardAnimationOptions = {}) {
  const { onSwipeComplete } = options;

  // Shared values for card position
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);

  // Derived rotation from X position
  const rotation = useSharedValue(0);

  // Update position during drag
  const updatePosition = useCallback(
    (x: number, y: number) => {
      'worklet';
      translateX.set(x);
      translateY.set(y);
      rotation.set(
        interpolate(x, [-200, 0, 200], [MAX_ROTATION, 0, -MAX_ROTATION], Extrapolation.CLAMP),
      );
    },
    [translateX, translateY, rotation],
  );

  // Reset card to center position
  const resetPosition = useCallback(() => {
    'worklet';
    translateX.set(withSpring(0, SPRING_CONFIG));
    translateY.set(withSpring(0, SPRING_CONFIG));
    rotation.set(withSpring(0, SPRING_CONFIG));
  }, [translateX, translateY, rotation]);

  // Animate card exit to the left
  const swipeLeft = useCallback(() => {
    'worklet';
    translateX.set(
      withTiming(-EXIT_X, TIMING_CONFIG, (finished) => {
        if (finished && onSwipeComplete) {
          runOnJS(onSwipeComplete)('left');
        }
      }),
    );
    translateY.set(withTiming(EXIT_Y, TIMING_CONFIG));
    rotation.set(withTiming(MAX_ROTATION, TIMING_CONFIG));
  }, [translateX, translateY, rotation, onSwipeComplete]);

  // Animate card exit to the right
  const swipeRight = useCallback(() => {
    'worklet';
    translateX.set(
      withTiming(EXIT_X, TIMING_CONFIG, (finished) => {
        if (finished && onSwipeComplete) {
          runOnJS(onSwipeComplete)('right');
        }
      }),
    );
    translateY.set(withTiming(EXIT_Y, TIMING_CONFIG));
    rotation.set(withTiming(-MAX_ROTATION, TIMING_CONFIG));
  }, [translateX, translateY, rotation, onSwipeComplete]);

  // Animated style for the card transform
  const cardAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value * -0.3 }, // dampen vertical, bias upward
      { rotate: `${rotation.value}deg` },
    ],
  }));

  return {
    translateX,
    translateY,
    rotation,
    updatePosition,
    resetPosition,
    swipeLeft,
    swipeRight,
    cardAnimatedStyle,
  };
}
