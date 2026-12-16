import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  ZoomIn,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/contexts/theme-context';
import { useA11yPreferences } from '@/hooks/use-a11y-preferences';

const SIZE = 112;

// Where the sparkles sit around the badge, relative to its centre, and when
// each one starts twinkling so they never pulse together.
export const SPARKLES = [
  { x: -78, y: -48, size: 18, delay: 0 },
  { x: 74, y: -30, size: 14, delay: 500 },
  { x: -64, y: 52, size: 14, delay: 900 },
  { x: 70, y: 56, size: 20, delay: 300 },
  { x: 6, y: -82, size: 12, delay: 1200 },
];

export function Sparkle({
  x,
  y,
  size,
  delay,
  color,
}: {
  x: number;
  y: number;
  size: number;
  delay: number;
  color: string;
}) {
  const { reduceMotion } = useA11yPreferences();
  const t = useSharedValue(reduceMotion ? 1 : 0);

  useEffect(() => {
    if (reduceMotion) return;
    t.value = withDelay(
      600 + delay,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 700, easing: Easing.out(Easing.quad) }),
          withTiming(0.15, { duration: 900, easing: Easing.in(Easing.quad) }),
        ),
        -1,
        false,
      ),
    );
  }, [reduceMotion, delay]); // eslint-disable-line react-hooks/exhaustive-deps

  const style = useAnimatedStyle(() => ({
    opacity: t.value,
    transform: [{ scale: 0.6 + t.value * 0.5 }, { rotate: `${t.value * 25}deg` }],
  }));

  return (
    <Animated.View
      style={[
        styles.sparkle,
        { left: SIZE / 2 + x - size / 2, top: SIZE / 2 + y - size / 2 },
        style,
      ]}
    >
      <Ionicons name="sparkles" size={size} color={color} />
    </Animated.View>
  );
}

/**
 * The purchase confirmation's hero (#534): a green badge with a filled star
 * that pops in, with sparkles twinkling around it. Still under Reduce Motion.
 */
export function PremiumBadge() {
  const { colors, gradients } = useTheme();
  return (
    <View style={styles.wrap} accessible accessibilityLabel="Premium badge">
      {SPARKLES.map((s, i) => (
        <Sparkle key={i} {...s} color={colors.primary} />
      ))}
      <Animated.View entering={ZoomIn.delay(150).duration(500).springify()}>
        <LinearGradient
          colors={[...gradients.buttonPrimary] as [string, string]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.badge, { shadowColor: colors.primary }]}
        >
          <Ionicons name="star" size={52} color="#fff" />
        </LinearGradient>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: SIZE,
    height: SIZE,
    marginBottom: 28,
  },
  badge: {
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  sparkle: {
    position: 'absolute',
  },
});
