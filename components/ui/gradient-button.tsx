import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  useSharedValue,
  useAnimatedStyle,
  withDelay,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { BUTTON_TEXT, Gradients as DefaultGradients } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { useA11yPreferences } from '@/hooks/use-a11y-preferences';

type ButtonVariant = 'primary' | 'secondary' | 'danger';

interface GradientButtonProps {
  title: string;
  onPress: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  /** A soft light sweep across the button every few seconds (purchase CTAs). */
  shimmer?: boolean;
  /** Secondary only: a shorter button that sizes to its label, for inline use. */
  compact?: boolean;
  testID?: string;
}

const SHIMMER_WIDTH = 90;

/**
 * A diagonal band of light that crosses the button, rests, and repeats. Kept
 * subtle on purpose: it should draw the eye to a purchase button, not flash.
 * Off under Reduce Motion.
 */
function Shimmer() {
  const { reduceMotion } = useA11yPreferences();
  const [width, setWidth] = useState(0);
  const x = useSharedValue(-SHIMMER_WIDTH);

  useEffect(() => {
    if (reduceMotion || width === 0) return;
    x.value = -SHIMMER_WIDTH;
    x.value = withRepeat(
      withDelay(
        1400,
        withTiming(width + SHIMMER_WIDTH, { duration: 1100, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      false,
    );
  }, [reduceMotion, width]); // eslint-disable-line react-hooks/exhaustive-deps

  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }, { skewX: '-20deg' }],
  }));

  if (reduceMotion) return null;
  return (
    <View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.shimmerClip]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      <Animated.View style={[styles.shimmerBand, style]}>
        <LinearGradient
          colors={['rgba(255,255,255,0)', 'rgba(255,255,255,0.45)', 'rgba(255,255,255,0)']}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function GradientButton({
  title,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  icon,
  shimmer = false,
  compact = false,
  testID,
}: GradientButtonProps) {
  const scale = useSharedValue(1);
  const { colors, gradients } = useTheme();

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    scale.value = withSpring(0.97, { damping: 15, stiffness: 300 });
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 15, stiffness: 300 });
  };

  if (variant === 'secondary') {
    return (
      <AnimatedPressable
        style={[
          animatedStyle,
          styles.secondaryButton,
          compact && styles.secondaryCompact,
          { borderColor: colors.primary },
          disabled && styles.disabled,
        ]}
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={disabled || loading}
        accessibilityRole="button"
        accessibilityLabel={title}
        testID={testID}
      >
        {loading ? (
          <ActivityIndicator size="small" color={colors.primary} />
        ) : (
          <View style={styles.contentRow}>
            {icon && <Ionicons name={icon} size={20} color={colors.primary} />}
            <Text style={[styles.secondaryText, { color: colors.primary }]}>{title}</Text>
          </View>
        )}
      </AnimatedPressable>
    );
  }

  const gradientColors =
    variant === 'danger' ? DefaultGradients.buttonDanger : gradients.buttonPrimary;

  const shadowColor = variant === 'danger' ? '#FF6B6B' : colors.primary;

  return (
    <AnimatedPressable
      style={[animatedStyle, disabled && styles.disabled]}
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={title}
      testID={testID}
    >
      <LinearGradient colors={[...gradientColors]} style={[styles.gradient, { shadowColor }]}>
        {shimmer && !loading && !disabled && <Shimmer />}
        {loading ? (
          <ActivityIndicator size="small" color="#ffffff" />
        ) : (
          <View style={styles.contentRow}>
            {icon && <Ionicons name={icon} size={20} color="#fff" />}
            <Text style={styles.gradientText}>{title}</Text>
          </View>
        )}
      </LinearGradient>
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  gradient: {
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  gradientText: {
    ...BUTTON_TEXT.cta,
    color: '#ffffff',
  },
  secondaryButton: {
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderWidth: 1.5,
  },
  secondaryCompact: {
    paddingVertical: 9,
    paddingHorizontal: 18,
  },
  secondaryText: BUTTON_TEXT.cta,
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  disabled: {
    opacity: 0.6,
  },
  shimmerClip: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  shimmerBand: {
    position: 'absolute',
    top: -10,
    bottom: -10,
    width: SHIMMER_WIDTH,
  },
});
