import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { useA11yPreferences } from '@/hooks/use-a11y-preferences';
import { MatchCard } from '@/components/matches/match-card';
import { LockedMatchRows } from '@/components/matches/locked-match-rows';

/**
 * The "Find a name you both love" story (#674): a looping demo of the whole
 * Matches flow, built from the real Matches tab pieces. Free couples see one
 * match and a locked one, which unlock; Propose is tapped, a note types itself,
 * the proposal is accepted and the name is chosen. Premium couples start with
 * everything unlocked. A one-line caption under it changes with each scene.
 *
 * Timings are in "story seconds". The clock runs in "loop seconds", which
 * warp() turns into story seconds: it holds on "Found the one?" before the
 * Propose tap and plays the tap in slow motion, so it reads clearly (George,
 * build 31). SPEED stretches loop seconds to real time; one loop is ~24s.
 * Reduce Motion shows the final scene still, with the captions as a list.
 */
const STORY_END = 14;
const SPEED = 1.5;
// Hold at story 4.3 for HOLD, then play 4.3-5.0 at half speed.
const HOLD_AT = 4.3;
const HOLD = 1.0;
const SLOW_END = 5.0;
const SLOW = 2;
const EXTRA = HOLD + (SLOW_END - HOLD_AT) * (SLOW - 1);
const LOOP = STORY_END + EXTRA;

/** Loop seconds to story seconds. */
function warp(r: number) {
  'worklet';
  if (r < HOLD_AT) return r;
  if (r < HOLD_AT + HOLD) return HOLD_AT;
  const slowReal = (SLOW_END - HOLD_AT) * SLOW;
  if (r < HOLD_AT + HOLD + slowReal) return HOLD_AT + (r - HOLD_AT - HOLD) / SLOW;
  return r - EXTRA;
}
const NOTE = 'I keep coming back to this one';

const noop = () => {};
const DAY = 24 * 60 * 60 * 1000;

type SampleMatch = Parameters<typeof MatchCard>[0]['match'];
// Stand-ins for the real MatchCard. Cast: the card only reads these fields.
function sample(id: string, name: string, gender: string, origin: string, ago: number) {
  return {
    _id: id,
    nameId: id,
    matchedAt: Date.now() - ago,
    name: { _id: id, name, gender, origin },
  } as unknown as SampleMatch;
}
const HAZEL = sample('story-hazel', 'Hazel', 'female', 'English', 0);
const ALEXANDER = sample('story-alexander', 'Alexander', 'male', 'Greek', 2 * DAY);

function clamp01(x: number) {
  'worklet';
  return Math.max(0, Math.min(1, x));
}
/** 0 before a, 1 after b. */
function ramp(t: number, a: number, b: number) {
  'worklet';
  return clamp01((t - a) / (b - a));
}
/** Fades in over a..b and out over c..d. */
function win(t: number, a: number, b: number, c: number, d: number) {
  'worklet';
  return Math.min(ramp(t, a, b), 1 - ramp(t, c, d));
}

function proposeLine(partner: string) {
  const to = partner === 'Your partner' ? 'your partner' : partner;
  return `Found the one? Propose it to ${to}.`;
}

export function storyCaptions(partner: string, unlocked: boolean) {
  return unlocked
    ? [
        'Every name you both like, in one place.',
        proposeLine(partner),
        'Add a note to say why.',
        `${partner} can accept or decline.`,
      ]
    : [
        'Your first match is free.',
        'Premium shows every name you both like.',
        proposeLine(partner),
        'Add a note to say why.',
        `${partner} can accept or decline.`,
      ];
}

export function MatchStory({
  partnerName,
  unlocked,
}: {
  /** First name, or "Your partner". */
  partnerName: string;
  /** Premium couples: nothing locked, and the loop skips the unlock scene. */
  unlocked: boolean;
}) {
  const { colors } = useTheme();
  const { reduceMotion } = useA11yPreferences();
  // Premium couples start after the unlock (story second 2.8).
  const start = unlocked ? 2.8 : 0;
  const clock = useSharedValue(reduceMotion ? 12 + EXTRA : start);
  // Story time: every scene below is timed against this.
  const t = useDerivedValue(() => warp(clock.value));
  const [typed, setTyped] = useState(0);
  const [caretOn, setCaretOn] = useState(true);
  const captions = storyCaptions(partnerName, unlocked);

  useEffect(() => {
    if (reduceMotion) {
      clock.set(12 + EXTRA);
      return;
    }
    clock.set(start);
    clock.set(
      withRepeat(
        withTiming(LOOP, { duration: (LOOP - start) * SPEED * 1000, easing: Easing.linear }),
        -1,
        false,
      ),
    );
  }, [reduceMotion, start]); // eslint-disable-line react-hooks/exhaustive-deps

  // The note types out letter by letter: only the count crosses to JS.
  useAnimatedReaction(
    () => Math.floor(clamp01((t.value - 5.4) / 2.2) * NOTE.length),
    (n, prev) => {
      if (n !== prev) runOnJS(setTyped)(n);
    },
  );
  useEffect(() => {
    if (reduceMotion) return;
    const id = setInterval(() => setCaretOn((on) => !on), 500);
    return () => clearInterval(id);
  }, [reduceMotion]);

  // 0 = locked, 1 = unlocked. Free couples lock again for the next loop.
  const unlock = (v: number) => {
    'worklet';
    return unlocked ? 1 : v >= 13 ? 0 : ramp(v, 2.0, 2.8);
  };

  const rowsStyle = useAnimatedStyle(() => ({
    opacity: Math.max(win(t.value, -1, 0, 4.6, 5.0), ramp(t.value, 13.4, 14)),
  }));
  const hazelLockedStyle = useAnimatedStyle(() => ({ opacity: 1 - unlock(t.value) }));
  const hazelOpenStyle = useAnimatedStyle(() => ({
    opacity: unlock(t.value),
    transform: [{ scale: 1 - 0.02 * win(t.value, 4.32, 4.42, 4.5, 4.6) }],
  }));
  // A touch dot settles on Propose during the hold, presses, and ripples out.
  const touchStyle = useAnimatedStyle(() => ({
    opacity: 0.9 * win(t.value, 4.05, 4.25, 4.55, 4.7),
    transform: [{ scale: 1 - 0.25 * win(t.value, 4.32, 4.42, 4.5, 4.6) }],
  }));
  const touchRippleStyle = useAnimatedStyle(() => {
    const p = ramp(t.value, 4.4, 4.75);
    return {
      opacity: p > 0 && p < 1 ? 0.5 * (1 - p) : 0,
      transform: [{ scale: 0.6 + 1.6 * p }],
    };
  });
  const secondFade = (v: number) => {
    'worklet';
    return 1 - ramp(v, 4.4, 4.8) + ramp(v, 13.4, 14);
  };
  const lockedRowStyle = useAnimatedStyle(() => ({
    opacity: (1 - unlock(t.value)) * clamp01(secondFade(t.value)),
  }));
  const openRowStyle = useAnimatedStyle(() => ({
    opacity: unlock(t.value) * clamp01(secondFade(t.value)),
  }));
  const sheetStyle = useAnimatedStyle(() => ({ opacity: win(t.value, 4.8, 5.2, 8.4, 8.8) }));
  const proposalStyle = useAnimatedStyle(() => ({
    opacity: win(t.value, 8.8, 9.2, 10.4, 10.8),
  }));
  const acceptStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - 0.1 * win(t.value, 9.8, 9.95, 10.1, 10.25) }],
  }));
  const tapStyle = useAnimatedStyle(() => {
    const p = ramp(t.value, 9.8, 10.3);
    return { opacity: p > 0 && p < 1 ? 0.45 * (1 - p) : 0, transform: [{ scale: 0.4 + 1.3 * p }] };
  });
  const chosenStyle = useAnimatedStyle(() => {
    const pop = ramp(t.value, 10.8, 11.3);
    return {
      opacity: win(t.value, 10.8, 11.3, 13.0, 13.4),
      transform: [{ scale: 0.85 + 0.15 * pop + 0.04 * Math.sin(pop * Math.PI) }],
    };
  });
  const confetti = [-10, -14, 10, 12].map((dy) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useAnimatedStyle(() => ({
      transform: [{ translateY: dy * ramp(t.value, 10.8, 11.5) }],
    })),
  );

  // Caption windows, in the order of storyCaptions.
  const capWindows = unlocked
    ? [
        [-1, 0, 3.8, 4.0, 13.5, 14],
        [4.0, 4.3, 4.9, 5.1],
        [5.0, 5.3, 8.5, 8.8],
        [8.8, 9.1, 10.5, 10.8],
      ]
    : [
        [-1, 0, 1.8, 2.1, 13.5, 14],
        [2.0, 2.3, 3.8, 4.0],
        [4.0, 4.3, 4.9, 5.1],
        [5.0, 5.3, 8.5, 8.8],
        [8.8, 9.1, 10.5, 10.8],
      ];
  const capStyles = [0, 1, 2, 3, 4].map((i) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useAnimatedStyle(() => {
      const w = capWindows[i];
      if (!w) return { opacity: 0 };
      const main = win(t.value, w[0]!, w[1]!, w[2]!, w[3]!);
      const again = w.length > 4 ? ramp(t.value, w[4]!, w[5]!) : 0;
      return { opacity: Math.max(main, again) };
    }),
  );

  return (
    <View>
      <View style={styles.stage} pointerEvents="none" accessible={false}>
        {/* Scene 1-3: the Matches list. */}
        <Animated.View style={[styles.layer, rowsStyle]}>
          <View>
            <Animated.View style={hazelLockedStyle}>
              <MatchCard match={HAZEL} onPress={noop} onPropose={noop} proposeLocked />
            </Animated.View>
            <Animated.View style={[styles.overlay, hazelOpenStyle]}>
              <MatchCard match={HAZEL} onPress={noop} onPropose={noop} />
              <Animated.View style={[styles.touchRipple, touchRippleStyle]} />
              <Animated.View style={[styles.touch, touchStyle]} />
            </Animated.View>
          </View>
          <View>
            <Animated.View style={lockedRowStyle}>
              <LockedMatchRows count={1} onPress={noop} />
            </Animated.View>
            <Animated.View style={[styles.overlay, openRowStyle]}>
              <MatchCard match={ALEXANDER} onPress={noop} onPropose={noop} />
            </Animated.View>
          </View>
        </Animated.View>

        {/* Scene 4: the Propose sheet, typing a note. */}
        <Animated.View style={[styles.layer, styles.pad, sheetStyle]}>
          <View style={styles.sheet}>
            <Text style={styles.sheetName}>Hazel</Text>
            <View style={[styles.sheetInput, { borderColor: colors.primaryLight }]}>
              <Text style={styles.sheetInputText} numberOfLines={1}>
                {reduceMotion ? NOTE : NOTE.slice(0, typed)}
                <Text style={{ color: caretOn ? colors.primary : 'transparent' }}>|</Text>
              </Text>
            </View>
            <View style={[styles.fakeButton, { backgroundColor: colors.primary }]}>
              <Text style={styles.fakeButtonText}>Propose</Text>
            </View>
          </View>
        </Animated.View>

        {/* Scene 5: the proposal arrives and is accepted. */}
        <Animated.View style={[styles.layer, styles.pad, styles.center, proposalStyle]}>
          <View
            style={[
              styles.proposal,
              { backgroundColor: colors.primaryLight, borderColor: colors.primary },
            ]}
          >
            <View style={styles.proposalTop}>
              <Ionicons name="hand-left" size={20} color={colors.primary} />
              <View style={styles.flex}>
                <Text style={[styles.proposalText, { color: colors.tabActive }]}>
                  You proposed <Text style={styles.bold}>Hazel</Text>
                </Text>
                <Text style={styles.proposalNote}>&ldquo;{NOTE}&rdquo;</Text>
              </View>
            </View>
            <View style={styles.proposalActions}>
              <Animated.View
                style={[styles.acceptButton, { backgroundColor: colors.primary }, acceptStyle]}
              >
                <Text style={styles.acceptText}>Accept</Text>
                <Animated.View style={[styles.tap, tapStyle]} />
              </Animated.View>
              <View style={styles.declineButton}>
                <Text style={styles.declineText}>Decline</Text>
              </View>
            </View>
          </View>
        </Animated.View>

        {/* Scene 6: chosen, with confetti. No caption. */}
        <Animated.View style={[styles.layer, styles.pad, styles.center, chosenStyle]}>
          <View style={styles.chosen}>
            <Ionicons name="star" size={30} color="#FFB86C" />
            <Text style={styles.chosenLabel}>You both chose</Text>
            <Text style={styles.chosenName}>Hazel</Text>
          </View>
          <Animated.Text style={[styles.confetti, { left: 24, top: 6 }, confetti[0]]}>
            🎉
          </Animated.Text>
          <Animated.Text style={[styles.confetti, { right: 28, top: 12 }, confetti[1]]}>
            ✨
          </Animated.Text>
          <Animated.Text style={[styles.confetti, { left: 56, bottom: 6 }, confetti[2]]}>
            ✨
          </Animated.Text>
          <Animated.Text style={[styles.confetti, { right: 44, bottom: 10 }, confetti[3]]}>
            🎊
          </Animated.Text>
        </Animated.View>
      </View>

      {reduceMotion ? (
        <View style={styles.captionList}>
          {captions.map((c) => (
            <Text key={c} style={styles.captionListItem}>
              {c}
            </Text>
          ))}
        </View>
      ) : (
        <View style={styles.captions} accessibilityLiveRegion="polite">
          {captions.map((c, i) => (
            <Animated.Text key={c} style={[styles.caption, capStyles[i]]}>
              {c}
            </Animated.Text>
          ))}
        </View>
      )}
    </View>
  );
}

const STAGE = 226;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stage: {
    height: STAGE,
    marginHorizontal: 8,
    paddingTop: 12,
    // No box: the cards sit on the page, like the Matches tab (George, build 31).
    overflow: 'hidden',
  },
  layer: { position: 'absolute', left: 0, right: 0, top: 12, bottom: 0 },
  overlay: { position: 'absolute', left: 0, right: 0, top: 0 },
  pad: { paddingHorizontal: 16 },
  center: { justifyContent: 'center', top: 0 },
  sheet: {
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 22,
    padding: 14,
    shadowColor: '#2D1B4E',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  sheetName: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 30,
    color: '#2D1B4E',
    marginBottom: 8,
  },
  sheetInput: {
    alignSelf: 'stretch',
    borderWidth: 1.5,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },
  sheetInputText: { fontFamily: Fonts?.sans, fontSize: 15, color: '#2D1B4E' },
  fakeButton: {
    alignSelf: 'stretch',
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 14,
  },
  fakeButtonText: { fontFamily: Fonts?.sans, fontSize: 16, fontWeight: '700', color: '#fff' },
  proposal: { borderRadius: 16, borderWidth: 1.5, padding: 16, gap: 12 },
  proposalTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  proposalText: { fontSize: 15, fontFamily: Fonts?.sans, lineHeight: 22 },
  bold: { fontFamily: Fonts?.title || 'Gabarito_800ExtraBold' },
  proposalNote: {
    fontSize: 13,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    fontStyle: 'italic',
    marginTop: 4,
  },
  proposalActions: { flexDirection: 'row', gap: 12 },
  acceptButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
  },
  acceptText: { fontSize: 15, fontFamily: Fonts?.sans, fontWeight: '600', color: '#fff' },
  // Over the Propose pill of the first card (MatchCard: 16pt margin + 16pt padding).
  touch: {
    position: 'absolute',
    right: 62,
    top: 30,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(45,27,78,0.28)',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.9)',
  },
  touchRipple: {
    position: 'absolute',
    right: 62,
    top: 30,
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 3,
    borderColor: '#fff',
  },
  tap: { position: 'absolute', width: 56, height: 56, borderRadius: 28, backgroundColor: '#fff' },
  declineButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#FF6B6B',
  },
  declineText: { fontSize: 15, fontFamily: Fonts?.sans, fontWeight: '500', color: '#FF6B6B' },
  // Same colours as a chosen MatchCard.
  chosen: {
    alignItems: 'center',
    backgroundColor: '#FFF5EB',
    borderColor: '#FFB86C',
    borderWidth: 2,
    borderRadius: 18,
    paddingVertical: 16,
  },
  chosenLabel: { fontFamily: Fonts?.sans, fontSize: 14, color: '#6B5B7B', marginTop: 4 },
  chosenName: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 36,
    color: '#2D1B4E',
  },
  confetti: { position: 'absolute', fontSize: 20 },
  captions: { height: 48, marginTop: 14, marginHorizontal: 24 },
  caption: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    fontFamily: Fonts?.sans,
    fontSize: 17,
    fontWeight: '600',
    lineHeight: 23,
    color: '#2D1B4E',
  },
  captionList: { marginTop: 14, marginHorizontal: 24, gap: 6 },
  captionListItem: {
    textAlign: 'center',
    fontFamily: Fonts?.sans,
    fontSize: 15,
    lineHeight: 21,
    color: '#2D1B4E',
  },
});
