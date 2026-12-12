import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { APP_REVIEWS } from '@/constants/app-reviews';
import { useA11yPreferences } from '@/hooks/use-a11y-preferences';

const SHOW_MS = 6000;
const FADE_MS = 250;

/**
 * Real App Store reviews, one at a time. Fades to the next every few seconds
 * (tap to skip ahead). Holds still for screen readers so VoiceOver isn't
 * interrupted mid-quote.
 */
export function ReviewCarousel({ dotColor }: { dotColor: string }) {
  const { screenReader } = useA11yPreferences();
  const [index, setIndex] = useState(() => Math.floor(Math.random() * APP_REVIEWS.length));
  const opacity = useSharedValue(1);
  const count = APP_REVIEWS.length;

  const showNext = useCallback(() => {
    setIndex((i) => (i + 1) % count);
    opacity.value = withTiming(1, { duration: FADE_MS });
  }, [count, opacity]);

  const advance = useCallback(() => {
    if (count < 2) return;
    opacity.value = withTiming(0, { duration: FADE_MS }, (finished) => {
      if (finished) runOnJS(showNext)();
    });
  }, [count, opacity, showNext]);

  useEffect(() => {
    if (screenReader || count < 2) return;
    const timer = setTimeout(advance, SHOW_MS);
    return () => clearTimeout(timer);
  }, [index, screenReader, count, advance]);

  const fadeStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const review = APP_REVIEWS[index] ?? APP_REVIEWS[0]!;

  return (
    <Pressable
      onPress={advance}
      accessibilityRole="text"
      accessibilityLabel={`5 star App Store review from ${review.author}: ${review.text}`}
    >
      <View style={styles.card}>
        <View style={styles.stars}>
          {[0, 1, 2, 3, 4].map((i) => (
            <Ionicons key={i} name="star" size={14} color="#F59E0B" />
          ))}
        </View>
        <Animated.View style={[styles.body, fadeStyle]}>
          <Text style={styles.quote}>“{review.text}”</Text>
          <Text style={styles.source}>{review.author}, App Store review</Text>
        </Animated.View>
        {count > 1 && (
          <View style={styles.dots}>
            {APP_REVIEWS.map((r, i) => (
              <View
                key={r.author}
                style={[styles.dot, { backgroundColor: i === index ? dotColor : '#E4DDEC' }]}
              />
            ))}
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#F9F7FB',
    borderRadius: 16,
    padding: 14,
    marginBottom: 18,
  },
  stars: {
    flexDirection: 'row',
    gap: 2,
    marginBottom: 6,
  },
  // Room for the longest quote (four lines) so the sheet doesn't jump.
  body: {
    minHeight: 108,
  },
  quote: {
    fontSize: 15,
    fontFamily: Fonts?.sans,
    color: '#2D1B4E',
    lineHeight: 21,
  },
  source: {
    fontSize: 13,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    marginTop: 4,
  },
  dots: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginTop: 8,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});
