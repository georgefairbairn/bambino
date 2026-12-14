import { useEffect, useState } from 'react';
import { StyleSheet, Text, View, type TextStyle, type StyleProp } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useA11yPreferences } from '@/hooks/use-a11y-preferences';

const BAND = 70;

interface ShimmerTextProps {
  children: string;
  style?: StyleProp<TextStyle>;
  /** The colour the text turns as the light passes over it. */
  shimmerColor: string;
}

/**
 * Text with a band of colour that sweeps across it, rests, and repeats: the
 * text-sized cousin of the purchase button's shimmer. A copy of the text in
 * `shimmerColor` sits inside a narrow moving window that counter-moves its
 * content, so only the letters under the band change colour (no masked view
 * needed). Plain text under Reduce Motion.
 */
export function ShimmerText({ children, style, shimmerColor }: ShimmerTextProps) {
  const { reduceMotion } = useA11yPreferences();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const x = useSharedValue(-BAND);

  useEffect(() => {
    if (reduceMotion || size.width === 0) return;
    x.value = -BAND;
    x.value = withRepeat(
      withDelay(900, withTiming(size.width, { duration: 1500, easing: Easing.inOut(Easing.quad) })),
      -1,
      false,
    );
  }, [reduceMotion, size.width]); // eslint-disable-line react-hooks/exhaustive-deps

  const windowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const contentStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -x.value }] }));

  return (
    <View
      onLayout={(e) =>
        setSize({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })
      }
    >
      <Text style={style}>{children}</Text>
      {!reduceMotion && size.width > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[styles.window, { width: BAND, height: size.height }, windowStyle]}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <Animated.View style={[{ width: size.width, height: size.height }, contentStyle]}>
            <Text style={[style, { color: shimmerColor }]}>{children}</Text>
          </Animated.View>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  window: {
    position: 'absolute',
    top: 0,
    left: 0,
    overflow: 'hidden',
  },
});
