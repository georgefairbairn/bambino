import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, LayoutChangeEvent, Alert } from 'react-native';
import * as Speech from 'expo-speech';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  interpolate,
  interpolateColor,
  withTiming,
  withDelay,
  withSpring,
  withRepeat,
  withSequence,
  runOnJS,
  Extrapolation,
  cancelAnimation,
} from 'react-native-reanimated';
import { Gesture, GestureDetector, TouchableOpacity } from 'react-native-gesture-handler';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from 'convex/react';
import { Doc } from '@/convex/_generated/dataModel';
import { api } from '@/convex/_generated/api';
import { CountryChip } from '@/components/country/country-chip';
import { MiniSparkline } from './mini-sparkline';
import { useCardAnimation } from '@/hooks/use-card-animation';
import { useSwipeGesture } from '@/hooks/use-swipe-gesture';
import { useVoiceSettings } from '@/contexts/voice-settings-context';
import { CARD_WIDTH, CARD_HEIGHT_FULL, SWIPE_THRESHOLD, SWIPE_COLORS } from '@/constants/swipe';
import { Fonts } from '@/constants/theme';
import { getOriginFlag } from '@/constants/origins';
import { useTheme } from '@/contexts/theme-context';
import { GenderBadge } from '@/components/name-detail/gender-badge';
import * as Sentry from '@sentry/react-native';
import { nameLabel } from '@/convex/nameSpelling';

interface SwipeCardProps {
  name: Doc<'names'>;
  isTop: boolean;
  showSwipeHint?: boolean;
  onSwipeHintShown?: () => void;
  onSwipeHintReset?: () => void;
  onSwipeLeft?: () => void;
  onSwipeRight?: () => void;
  onSwipeComplete?: (direction: 'left' | 'right') => void;
  onDetailPress?: () => void;
  /** Fired when the user taps the Listen (pronounce) button to start speech.
   *  The parent uses this to show the one-time silent-mode hint. */
  onListenPress?: () => void;
  swipeEnabled?: boolean;
  detailOpen?: boolean;
  /** Override the default card height. Used when accessibility buttons need
   *  vertical space below the card. */
  cardHeight?: number;
  /** Pre-fetched popularity summary supplied by the parent (#174). When
   *  provided, the card skips its own query so the sparkline is already
   *  populated the moment the card becomes top — no per-swipe flash.
   *  Falls back to a self-query when undefined (e.g. detail modal usage). */
  popularitySummary?: PopularitySummary;
}

type PopularitySummary = {
  sparklinePoints: number[];
  trend: 'rising' | 'falling' | 'steady' | null;
  peakYear: number | null;
} | null;

// Gender-based underline colors
const UNDERLINE_COLORS = {
  male: '#7CB9E8', // sky blue
  female: '#FF8FAB', // candy pink
  neutral: '#C4A7E7', // soft purple
};

const GENDER_MAP: Record<string, 'boy' | 'girl' | 'unisex'> = {
  male: 'boy',
  female: 'girl',
  neutral: 'unisex',
};

const TREND_CONFIG = {
  rising: { label: 'Rising', arrow: '↑', color: '#4ADE80' },
  falling: { label: 'Falling', arrow: '↓', color: '#FF6B6B' },
  steady: { label: 'Steady', arrow: '→', color: '#A89BB5' },
};

function getNameFontSize(name: string): number {
  const len = name.length;
  if (len <= 8) return 56;
  if (len <= 11) return 46;
  if (len <= 14) return 42;
  return 32;
}

export function SwipeCard({
  name,
  isTop,
  showSwipeHint = true,
  onSwipeHintShown,
  onSwipeHintReset,
  onSwipeLeft,
  onSwipeRight,
  onSwipeComplete,
  onDetailPress,
  onListenPress,
  swipeEnabled = true,
  detailOpen = false,
  cardHeight,
  popularitySummary: prefetchedSummary,
}: SwipeCardProps) {
  const { colors } = useTheme();

  // Prefer the parent's prefetched summary (#174). Only self-query when the
  // parent didn't supply one AND this is the top card — the fallback keeps
  // standalone usages (detail modal) working without forcing them to fetch.
  const shouldSelfQuery = prefetchedSummary === undefined && isTop;
  const selfQueriedSummary = useQuery(
    api.popularity.getNamePopularitySummary,
    shouldSelfQuery ? { name: name.name, gender: name.gender } : 'skip',
  );
  const popularitySummary = prefetchedSummary ?? selfQueriedSummary;

  const {
    translateX,
    translateY,
    updatePosition,
    resetPosition,
    swipeLeft,
    swipeRight,
    cardAnimatedStyle,
  } = useCardAnimation({ onSwipeComplete });

  const { panGesture } = useSwipeGesture({
    translateX,
    translateY,
    updatePosition,
    resetPosition,
    swipeLeft,
    swipeRight,
    onSwipeLeft,
    onSwipeRight,
    enabled: isTop && swipeEnabled,
  });

  // Memoized so the popularity-row tap gesture isn't rebuilt every render (#213).
  const popularityTapGesture = useMemo(
    () =>
      Gesture.Tap().onEnd(() => {
        'worklet';
        if (onDetailPress) runOnJS(onDetailPress)();
      }),
    [onDetailPress],
  );

  // Animated style to fade content during swipe
  const contentOpacityStyle = useAnimatedStyle(() => {
    const progress = Math.abs(translateX.value) / SWIPE_THRESHOLD;
    return {
      opacity: interpolate(progress, [0, 0.5], [1, 0], Extrapolation.CLAMP),
    };
  });

  // Like overlay - only shows when swiping RIGHT (positive translateX)
  // Ramps fast: 85% opacity at 40% swipe so the label is readable early
  const likeOverlayStyle = useAnimatedStyle(() => {
    const progress = translateX.value / SWIPE_THRESHOLD;
    return {
      opacity: interpolate(progress, [0, 0.1, 0.25], [0, 0.5, 1], Extrapolation.CLAMP),
    };
  });

  // Like stamp icon bounce — scales up with a slight overshoot
  const likeStampStyle = useAnimatedStyle(() => {
    const progress = translateX.value / SWIPE_THRESHOLD;
    const scale = interpolate(
      progress,
      [0, 0.2, 0.5, 0.7],
      [0.6, 0.8, 1.2, 1],
      Extrapolation.CLAMP,
    );
    const rotate = interpolate(progress, [0, 0.3, 0.6], [0, -8, 0], Extrapolation.CLAMP);
    return {
      transform: [{ scale }, { rotate: `${rotate}deg` }],
    };
  });

  // Dislike overlay - only shows when swiping LEFT (negative translateX)
  // Same fast ramp as like overlay
  const dislikeOverlayStyle = useAnimatedStyle(() => {
    const progress = -translateX.value / SWIPE_THRESHOLD;
    return {
      opacity: interpolate(progress, [0, 0.1, 0.25], [0, 0.5, 1], Extrapolation.CLAMP),
    };
  });

  // Dislike stamp icon bounce — mirrors the like animation
  const dislikeStampStyle = useAnimatedStyle(() => {
    const progress = -translateX.value / SWIPE_THRESHOLD;
    const scale = interpolate(
      progress,
      [0, 0.2, 0.5, 0.7],
      [0.6, 0.8, 1.2, 1],
      Extrapolation.CLAMP,
    );
    const rotate = interpolate(progress, [0, 0.3, 0.6], [0, 8, 0], Extrapolation.CLAMP);
    return {
      transform: [{ scale }, { rotate: `${rotate}deg` }],
    };
  });

  // Animated border that fades out during swipe
  const cardBorderStyle = useAnimatedStyle(() => {
    const progress = Math.abs(translateX.value) / SWIPE_THRESHOLD;
    return {
      borderWidth: interpolate(progress, [0, 0.5], [5, 0], Extrapolation.CLAMP),
      borderColor: interpolateColor(progress, [0, 0.5], [colors.primary, 'transparent']),
    };
  });

  // Gradient backgrounds: fade in a top-to-bottom gradient based on swipe direction
  const likeGradientStyle = useAnimatedStyle(() => {
    const progress = translateX.value / SWIPE_THRESHOLD;
    return {
      opacity: interpolate(progress, [0, 0.3, 1], [0, 0.5, 1], Extrapolation.CLAMP),
    };
  });

  const nopeGradientStyle = useAnimatedStyle(() => {
    const progress = -translateX.value / SWIPE_THRESHOLD;
    return {
      opacity: interpolate(progress, [0, 0.3, 1], [0, 0.5, 1], Extrapolation.CLAMP),
    };
  });

  const underlineColor =
    UNDERLINE_COLORS[name.gender as keyof typeof UNDERLINE_COLORS] || UNDERLINE_COLORS.neutral;

  // Track name width for underline animation
  const [nameWidth, setNameWidth] = useState(0);
  const hasAnimated = useRef(false);

  const handleNameLayout = (event: LayoutChangeEvent) => {
    setNameWidth(event.nativeEvent.layout.width);
  };

  // Animated underline width for left-to-right reveal (runs only once)
  const underlineWidth = useSharedValue(0);

  // Staggered content entrance animations
  const originOpacity = useSharedValue(0);
  const originTranslateY = useSharedValue(12);
  const meaningOpacity = useSharedValue(0);
  const meaningTranslateY = useSharedValue(12);
  const popularityOpacity = useSharedValue(0);
  const popularityTranslateY = useSharedValue(12);

  useEffect(() => {
    if (isTop && nameWidth > 0 && !hasAnimated.current) {
      hasAnimated.current = true;
      underlineWidth.value = 0;
      underlineWidth.value = withTiming(nameWidth, { duration: 400 });

      // Stagger origin pill entrance
      originOpacity.value = withDelay(250, withTiming(1, { duration: 350 }));
      originTranslateY.value = withDelay(250, withSpring(0, { damping: 15, stiffness: 150 }));

      // Stagger meaning box entrance
      meaningOpacity.value = withDelay(400, withTiming(1, { duration: 350 }));
      meaningTranslateY.value = withDelay(400, withSpring(0, { damping: 15, stiffness: 150 }));

      // Stagger popularity row entrance
      popularityOpacity.value = withDelay(550, withTiming(1, { duration: 350 }));
      popularityTranslateY.value = withDelay(550, withSpring(0, { damping: 15, stiffness: 150 }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTop, nameWidth]);

  const underlineAnimatedStyle = useAnimatedStyle(() => ({
    width: underlineWidth.value,
  }));

  const originAnimatedStyle = useAnimatedStyle(() => ({
    opacity: originOpacity.value,
    transform: [{ translateY: originTranslateY.value }],
  }));

  const meaningAnimatedStyle = useAnimatedStyle(() => ({
    opacity: meaningOpacity.value,
    transform: [{ translateY: meaningTranslateY.value }],
  }));

  const popularityAnimatedStyle = useAnimatedStyle(() => ({
    opacity: popularityOpacity.value,
    transform: [{ translateY: popularityTranslateY.value }],
  }));

  // Swipe hint animation — appears after 10s of idle on top card
  const hintOpacity = useSharedValue(0);
  const hintTranslateX = useSharedValue(0);
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hintActivatedRef = useRef(false);

  // Reset hint when detail view opens so it doesn't show statically behind the modal
  useEffect(() => {
    if (detailOpen && hintActivatedRef.current) {
      cancelAnimation(hintOpacity);
      cancelAnimation(hintTranslateX);
      hintOpacity.value = 0;
      hintTranslateX.value = 0;
      hintActivatedRef.current = false;
      onSwipeHintReset?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detailOpen]);

  useEffect(() => {
    if (!isTop || !showSwipeHint || hintActivatedRef.current || detailOpen) return;

    hintTimerRef.current = setTimeout(() => {
      hintActivatedRef.current = true;
      hintOpacity.value = withTiming(1, { duration: 400 });
      hintTranslateX.value = withRepeat(
        withSequence(withTiming(-14, { duration: 600 }), withTiming(14, { duration: 600 })),
        -1,
        true,
      );
      onSwipeHintShown?.();
    }, 10000);

    // Cleanup only clears the pending timer. It must NOT cancel the hint
    // animations here: firing the hint calls onSwipeHintShown(), which flips
    // the parent's `showSwipeHint` to false (the once-only guard) and re-runs
    // this effect — cancelling in cleanup would kill the fade-in the instant
    // it starts, leaving the hint invisible. Animation teardown is owned by
    // the detail-open reset effect above and the unmount effect below.
    return () => {
      if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isTop, showSwipeHint, detailOpen]);

  // Cancel the hint animations on unmount so the infinite wiggle doesn't
  // outlive the card (e.g. once a swipe removes it from the stack).
  useEffect(
    () => () => {
      cancelAnimation(hintOpacity);
      cancelAnimation(hintTranslateX);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Hide hint as soon as user starts swiping
  const hintContainerStyle = useAnimatedStyle(() => {
    const swipeProgress = Math.abs(translateX.value) / SWIPE_THRESHOLD;
    return {
      opacity: interpolate(swipeProgress, [0, 0.05], [hintOpacity.value, 0], Extrapolation.CLAMP),
    };
  });

  const hintArrowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: hintTranslateX.value }],
  }));

  // Text-to-speech state and handler
  const [isSpeaking, setIsSpeaking] = useState(false);
  const { getBestVoice } = useVoiceSettings();

  const handleReadName = useCallback(async () => {
    try {
      const currentlySpeaking = await Speech.isSpeakingAsync();
      if (currentlySpeaking) {
        await Speech.stop();
        setIsSpeaking(false);
        return;
      }

      // First-listen silent-mode hint (parent shows it once, then persists).
      onListenPress?.();

      const voice = await getBestVoice();
      setIsSpeaking(true);
      Speech.speak(nameLabel(name), {
        voice,
        rate: 0.9,
        pitch: 1.0,
        onDone: () => setIsSpeaking(false),
        onStopped: () => setIsSpeaking(false),
        onError: () => setIsSpeaking(false),
      });
    } catch (error) {
      Sentry.captureException(error);
      setIsSpeaking(false);
      Alert.alert("Can't play this name", 'Try again in a moment.');
    }
  }, [name, getBestVoice, onListenPress]);

  return (
    <GestureDetector gesture={panGesture}>
      <Animated.View
        style={[
          styles.card,
          { borderColor: colors.primary },
          cardHeight !== undefined && { height: cardHeight },
          isTop && cardAnimatedStyle,
          isTop && cardBorderStyle,
          { zIndex: isTop ? 2 : 1 },
        ]}
      >
        {/* Gradient backgrounds — top-to-bottom color wash on swipe */}
        {isTop && (
          <Animated.View style={[StyleSheet.absoluteFill, likeGradientStyle]} pointerEvents="none">
            <LinearGradient
              colors={[SWIPE_COLORS.like, '#A3E4C4']}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
        )}
        {isTop && (
          <Animated.View style={[StyleSheet.absoluteFill, nopeGradientStyle]} pointerEvents="none">
            <LinearGradient
              colors={[SWIPE_COLORS.nope, '#FFB3C6']}
              style={StyleSheet.absoluteFill}
            />
          </Animated.View>
        )}

        {/* LIKE overlay - shows when swiping right */}
        <Animated.View
          style={[styles.overlay, styles.likeOverlay, likeOverlayStyle]}
          pointerEvents="none"
        >
          <Animated.View style={[styles.likeStamp, likeStampStyle]}>
            <Ionicons name="heart" size={24} color="#34C77B" />
            <Text style={styles.likeStampText}>LIKE</Text>
          </Animated.View>
        </Animated.View>

        {/* DISLIKE overlay - shows when swiping left */}
        <Animated.View
          style={[styles.overlay, styles.dislikeOverlay, dislikeOverlayStyle]}
          pointerEvents="none"
        >
          <Animated.View style={[styles.dislikeStamp, dislikeStampStyle]}>
            <Ionicons name="heart-dislike" size={24} color="#FF5C8A" />
            <Text style={styles.dislikeStampText}>NOPE</Text>
          </Animated.View>
        </Animated.View>

        {/* Card content - fades out during swipe */}
        <Animated.View style={[styles.content, isTop && contentOpacityStyle]}>
          {/* Gender badge */}
          <View style={styles.genderBadgeRow}>
            <GenderBadge gender={GENDER_MAP[name.gender] ?? 'unisex'} size="large" />
          </View>

          {/* Name */}
          <Text
            style={[styles.name, { fontSize: getNameFontSize(nameLabel(name)) }]}
            onLayout={handleNameLayout}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {nameLabel(name)}
          </Text>

          {/* Gender-based underline with animated reveal */}
          <Animated.View
            style={[styles.underline, { backgroundColor: underlineColor }, underlineAnimatedStyle]}
          />

          {/* Origin row with pill and speak button */}
          <Animated.View style={[styles.originRow, isTop && originAnimatedStyle]}>
            {name.origin && (
              <View style={[styles.originPill, { backgroundColor: colors.surfaceSubtle }]}>
                <Text style={styles.originText}>
                  {getOriginFlag(name.origin)} {name.origin}
                </Text>
              </View>
            )}
            <TouchableOpacity
              onPress={handleReadName}
              style={[styles.speakButton, { backgroundColor: colors.surfaceSubtle }]}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              activeOpacity={0.7}
              accessibilityLabel="Pronounce name"
              accessibilityRole="button"
            >
              <Ionicons
                name={isSpeaking ? 'volume-high' : 'volume-medium'}
                size={24}
                color={isSpeaking ? colors.primary : '#6B5B7B'}
              />
            </TouchableOpacity>
          </Animated.View>

          {/* Meaning box */}
          {name.meaning && (
            <Animated.View
              style={[
                styles.meaningBox,
                { backgroundColor: colors.surfaceSubtle },
                isTop && meaningAnimatedStyle,
              ]}
            >
              <ScrollView showsVerticalScrollIndicator nestedScrollEnabled bounces={false}>
                <Text style={styles.meaningText}>{name.meaning}</Text>
              </ScrollView>
            </Animated.View>
          )}

          {/* Accented names (#697): note the plain spelling records use */}
          {name.displayName && (
            <Animated.View style={isTop && meaningAnimatedStyle}>
              <Text style={styles.alsoWritten} testID="also-written">
                Also written <Text style={styles.alsoWrittenName}>{name.name}</Text>
              </Text>
            </Animated.View>
          )}

          {/* Swipe hint — vertically centered in the whitespace between content and rank row */}
          {isTop && (
            <Animated.View style={[styles.swipeHint, hintContainerStyle]} pointerEvents="none">
              <Animated.View style={[styles.swipeHintInner, hintArrowStyle]}>
                <Ionicons name="chevron-back" size={18} color="#A89BB5" />
                <Text style={styles.swipeHintText}>swipe</Text>
                <Ionicons name="chevron-forward" size={18} color="#A89BB5" />
              </Animated.View>
            </Animated.View>
          )}

          {/* Popularity row — pinned to bottom; tappable to open detail */}
          <GestureDetector gesture={popularityTapGesture}>
            <Animated.View
              style={[styles.popularityRow, isTop && popularityAnimatedStyle]}
              accessible
              accessibilityRole="button"
              accessibilityLabel="Popularity and ranking"
              accessibilityHint="Double tap to view name details"
            >
              {/* Rank tile */}
              <View style={[styles.statTile, { backgroundColor: colors.surfaceSubtle }]}>
                <Text style={styles.statLabel}>RANK</Text>
                {name.currentRank ? (
                  <Text style={styles.statValueRank}>#{name.currentRank}</Text>
                ) : (
                  <Text style={styles.statValueMuted}>Unranked</Text>
                )}
              </View>

              {name.meaning ? (
                // Two-tile layout: rank + sparkline
                <View style={[styles.sparklineTile, { backgroundColor: colors.surfaceSubtle }]}>
                  <View style={styles.trendHeader}>
                    <Text style={[styles.statLabel, styles.trendLabel]}>10 YEAR TREND</Text>
                    <CountryChip />
                  </View>
                  <View style={styles.sparklineRow}>
                    {popularitySummary && popularitySummary.sparklinePoints.length > 1 ? (
                      <>
                        <View style={styles.sparklineChart}>
                          <MiniSparkline
                            points={popularitySummary.sparklinePoints}
                            width={80}
                            height={28}
                            color={underlineColor}
                            strokeWidth={2}
                          />
                        </View>
                        {popularitySummary.trend && (
                          <Text
                            style={[
                              styles.trendArrow,
                              { color: TREND_CONFIG[popularitySummary.trend].color },
                            ]}
                          >
                            {TREND_CONFIG[popularitySummary.trend].arrow}
                          </Text>
                        )}
                      </>
                    ) : (
                      <Text style={styles.noTrendText}>No trend data</Text>
                    )}
                  </View>
                </View>
              ) : (
                // Three-tile fallback: rank + trend + peak (no meaning box shown)
                <>
                  <View style={[styles.statTile, { backgroundColor: colors.surfaceSubtle }]}>
                    <Text style={styles.statLabel}>TREND</Text>
                    {popularitySummary?.trend ? (
                      <Text
                        style={[
                          styles.statValueTrend,
                          { color: TREND_CONFIG[popularitySummary.trend].color },
                        ]}
                      >
                        {TREND_CONFIG[popularitySummary.trend].label}
                      </Text>
                    ) : (
                      <Text style={styles.statValueMuted}>—</Text>
                    )}
                  </View>
                  <View style={[styles.statTile, { backgroundColor: colors.surfaceSubtle }]}>
                    <Text style={styles.statLabel}>PEAK</Text>
                    {popularitySummary?.peakYear ? (
                      <Text style={styles.statValuePeak}>{popularitySummary.peakYear}</Text>
                    ) : (
                      <Text style={styles.statValueMuted}>—</Text>
                    )}
                  </View>
                </>
              )}
            </Animated.View>
          </GestureDetector>
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  card: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT_FULL,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 5,
    position: 'absolute',
    overflow: 'hidden',
  },
  overlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 10,
    borderRadius: 13,
  },
  likeOverlay: {
    backgroundColor: 'transparent',
    justifyContent: 'flex-start',
    alignItems: 'flex-start',
  },
  dislikeOverlay: {
    backgroundColor: 'transparent',
    justifyContent: 'flex-start',
    alignItems: 'flex-end',
  },
  likeStamp: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    margin: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 4,
    borderColor: '#34C77B',
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
  },
  dislikeStamp: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    margin: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 4,
    borderColor: '#FF5C8A',
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
  },
  likeStampText: {
    fontSize: 28,
    fontWeight: '800',
    color: '#34C77B',
    letterSpacing: 3,
  },
  dislikeStampText: {
    fontSize: 28,
    fontWeight: '800',
    color: '#FF5C8A',
    letterSpacing: 3,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 48,
    paddingBottom: 24,
  },
  genderBadgeRow: {
    marginBottom: 12,
  },
  name: {
    alignSelf: 'flex-start',
    fontSize: 56,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    color: '#2D1B4E',
    marginBottom: 12,
  },
  underline: {
    height: 6,
    borderRadius: 3,
    marginBottom: 12,
  },
  originRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  originPill: {
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  speakButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  originText: {
    fontSize: 17,
    fontFamily: Fonts?.sans,
    color: '#2D1B4E',
    fontWeight: '600',
  },
  meaningBox: {
    borderRadius: 8,
    padding: 16,
    marginBottom: 16,
    flexShrink: 1,
    minHeight: 0,
  },
  alsoWritten: {
    fontSize: 14,
    lineHeight: 20,
    color: '#6B5B7B',
    fontFamily: Fonts?.sans,
    marginTop: -6,
    marginBottom: 16,
  },
  alsoWrittenName: {
    fontWeight: '600',
    color: '#2D1B4E',
  },
  meaningText: {
    fontSize: 17,
    lineHeight: 26,
    color: '#2D1B4E',
    fontFamily: Fonts?.sans,
  },
  swipeHint: {
    // Fill the leftover space but bottom-align the hint so it parks just
    // above the rank/trend tiles, with the free space pooling above it
    // (rather than centering the hint in the middle of the gap). marginBottom
    // keeps a small, consistent gap above the tiles on every card.
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    marginBottom: 12,
  },
  popularityRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 'auto',
  },
  statTile: {
    flex: 1,
    borderRadius: 10,
    padding: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  trendHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  trendLabel: {
    flexShrink: 1,
  },
  sparklineTile: {
    flex: 2,
    borderRadius: 10,
    padding: 10,
    paddingHorizontal: 12,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#A89BB5',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  statValueRank: {
    fontSize: 17,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    color: '#2D1B4E',
  },
  statValueMuted: {
    fontSize: 14,
    fontFamily: Fonts?.sans,
    fontWeight: '600',
    color: '#A89BB5',
  },
  statValueTrend: {
    fontSize: 14,
    fontWeight: '700',
  },
  statValuePeak: {
    fontSize: 14,
    fontWeight: '700',
    color: '#2D1B4E',
  },
  sparklineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  sparklineChart: {
    flex: 1,
    height: 28,
  },
  trendArrow: {
    fontSize: 16,
    fontWeight: '700',
  },
  noTrendText: {
    fontSize: 10,
    fontFamily: Fonts?.sans,
    color: '#A89BB5',
    marginTop: 2,
  },
  swipeHintInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  swipeHintText: {
    fontSize: 14,
    fontFamily: Fonts?.sans,
    color: '#A89BB5',
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 2,
  },
});
