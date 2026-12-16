import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Extrapolation,
  FadeIn,
  ZoomIn,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { BUTTON_TEXT, Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { GradientButton } from '@/components/ui/gradient-button';
import { PlainButton } from '@/components/ui/plain-button';
import { ShimmerText } from '@/components/ui/shimmer-text';
import { Sparkle, SPARKLES } from '@/components/ui/premium-badge';
import { ChoiceRow } from '@/components/ui/choice-row';
import { BlurView } from 'expo-blur';
import { CoupleAvatars } from '@/components/ui/couple-avatars';
import { Paywall } from '@/components/paywall';
import { Events, trackEvent } from '@/lib/analytics';
import { useA11yPreferences } from '@/hooks/use-a11y-preferences';

export type LinkedModalAction = 'tour_done' | 'tour_skipped' | 'start_swiping';

interface PartnerLinkedModalProps {
  visible: boolean;
  /** 'celebration' starts on the "You're linked" screen; 'tour' replays just the tour. */
  mode: 'celebration' | 'tour';
  me?: Person;
  partnerName?: string | null;
  partnerImageUrl?: string | null;
  /** Extra swipes this user got from the link; the gift row only shows when > 0. */
  bonusSwipes?: number;
  partnerHasPremium?: boolean;
  /** Free couples see one match; the Matches step says so honestly. */
  isPremium: boolean;
  /** An escape if the wrong person linked (a mistyped or leaked code). */
  onWrongPerson?: () => void;
  onClose: (action: LinkedModalAction) => void;
}

const TOUR_STEPS = 3;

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

function BenefitRow({
  icon,
  title,
  detail,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  detail: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.row, { borderColor: colors.primaryLight }]}>
      <View style={[styles.rowIcon, { backgroundColor: colors.primaryLight }]}>
        <Ionicons name={icon} size={20} color={colors.tabActive} />
      </View>
      <View style={styles.rowText}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.rowDetail}>{detail}</Text>
      </View>
    </View>
  );
}

const SAMPLE_MATCHES = [
  { name: 'Hazel', origin: 'English' },
  { name: 'Theodore', origin: 'Greek' },
];
const noop = () => {};

/** One row of the sample match list; `locked` blurs it, as on the Matches tab. */
function SampleMatchRow({
  name,
  origin,
  locked,
  first,
}: {
  name: string;
  origin: string;
  locked?: boolean;
  first?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.sampleRow, !first && styles.sampleDivider]}>
      <View style={styles.sampleText}>
        <Text style={styles.sampleName}>{name}</Text>
        <View style={styles.sampleMeta}>
          <View style={[styles.sampleChip, { backgroundColor: colors.primaryLight }]}>
            <Text style={[styles.sampleChipText, { color: colors.tabActive }]}>{origin}</Text>
          </View>
          <Text style={styles.sampleAgo}>{locked ? 'Matched recently' : 'Matched just now'}</Text>
        </View>
        {locked && <BlurView intensity={18} tint="light" style={StyleSheet.absoluteFill} />}
      </View>
      {locked ? (
        <View style={[styles.sampleLock, { backgroundColor: colors.primaryLight }]}>
          <Ionicons name="lock-closed" size={15} color={colors.tabActive} />
        </View>
      ) : (
        <View style={[styles.sampleBadge, { backgroundColor: colors.primaryLight }]}>
          <Ionicons name="heart" size={13} color={colors.tabActive} />
          <Text style={[styles.sampleBadgeText, { color: colors.tabActive }]}>Match</Text>
        </View>
      )}
    </View>
  );
}

/** Free couples see what they'll really see: one match, then a locked one. */
function MatchesIllustration({ isPremium }: { isPremium: boolean }) {
  return (
    <View style={styles.sampleCard} pointerEvents="none">
      <SampleMatchRow {...SAMPLE_MATCHES[0]!} first />
      <SampleMatchRow {...SAMPLE_MATCHES[1]!} locked={!isPremium} />
    </View>
  );
}

/** A still of the Propose sheet (propose-sheet.tsx), which can't be embedded itself. */
const SAMPLE_NOTE = 'I keep coming back to this one';

/**
 * Types the sample note out letter by letter, with a blinking caret, then
 * starts again: it reads as a demo, not as a field to tap. Shows the whole
 * note at once under Reduce Motion.
 */
function TypingNote() {
  const { colors } = useTheme();
  const { reduceMotion } = useA11yPreferences();
  const [count, setCount] = useState(reduceMotion ? SAMPLE_NOTE.length : 0);
  const [caretOn, setCaretOn] = useState(true);

  useEffect(() => {
    if (reduceMotion) {
      setCount(SAMPLE_NOTE.length);
      return;
    }
    // Wait, type, hold the finished note, then clear and go again.
    const delay = count === 0 ? 700 : count < SAMPLE_NOTE.length ? 70 : 2600;
    const t = setTimeout(() => setCount(count < SAMPLE_NOTE.length ? count + 1 : 0), delay);
    return () => clearTimeout(t);
  }, [count, reduceMotion]);

  useEffect(() => {
    if (reduceMotion) return;
    const t = setInterval(() => setCaretOn((on) => !on), 500);
    return () => clearInterval(t);
  }, [reduceMotion]);

  return (
    <View style={[styles.sheetInput, { borderColor: colors.primaryLight }]}>
      <Text style={styles.sheetInputText}>
        {SAMPLE_NOTE.slice(0, count)}
        {!reduceMotion && (
          <Text style={{ color: caretOn ? colors.primary : 'transparent' }}>|</Text>
        )}
      </Text>
    </View>
  );
}

function ProposeIllustration() {
  return (
    <View style={styles.sheet} pointerEvents="none">
      <Text style={styles.sheetName}>Hazel</Text>
      <TypingNote />
      <View style={styles.stretch}>
        <GradientButton title="Propose" onPress={noop} />
      </View>
    </View>
  );
}

// Accept-to-Chosen loop, paced like the onboarding "It's a match" animation:
// proposal in | Accept pressed | proposal out, Chosen pops in | hold ~2.5s |
// fade | rest. Reduce Motion holds the Chosen frame.
const DECIDE_LOOP = 6500;
const DECIDE_STATIC = 0.6;

function DecideIllustration({ partner }: { partner: string }) {
  const { colors } = useTheme();
  const { reduceMotion } = useA11yPreferences();
  const p = useSharedValue(0);

  useEffect(() => {
    if (reduceMotion) {
      p.value = DECIDE_STATIC;
      return;
    }
    p.value = 0;
    p.value = withRepeat(withTiming(1, { duration: DECIDE_LOOP }), -1, false);
  }, [reduceMotion]); // eslint-disable-line react-hooks/exhaustive-deps

  const proposalStyle = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0, 0.06, 0.34, 0.42, 1], [0, 1, 1, 0, 0], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(p.value, [0.34, 0.42], [1, 0.94], Extrapolation.CLAMP) }],
  }));
  const acceptStyle = useAnimatedStyle(() => ({
    transform: [
      {
        scale: interpolate(p.value, [0.2, 0.24, 0.29], [1, 0.9, 1], Extrapolation.CLAMP),
      },
    ],
  }));
  const tapStyle = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0.19, 0.23, 0.31], [0, 0.45, 0], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(p.value, [0.19, 0.31], [0.4, 1.7], Extrapolation.CLAMP) }],
  }));
  const chosenStyle = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0.4, 0.46, 0.84, 0.92], [0, 1, 1, 0], Extrapolation.CLAMP),
    transform: [
      {
        scale: interpolate(
          p.value,
          [0.4, 0.46, 0.5, 0.84, 0.92],
          [0.6, 1.08, 1, 1, 0.96],
          Extrapolation.CLAMP,
        ),
      },
    ],
  }));

  return (
    <View style={styles.decideStage} pointerEvents="none">
      {/* Same look as ProposalBanner on the Matches tab. */}
      <Animated.View
        style={[
          styles.proposal,
          { backgroundColor: colors.primaryLight, borderColor: colors.primary },
          proposalStyle,
        ]}
      >
        <View style={styles.proposalTop}>
          <Ionicons name="hand-left" size={20} color={colors.primary} />
          <View style={styles.flex}>
            <Text style={[styles.proposalText, { color: colors.tabActive }]}>
              {partner} proposed <Text style={styles.chosenName}>Hazel</Text>
            </Text>
            <Text style={styles.proposalNote}>&ldquo;{SAMPLE_NOTE}&rdquo;</Text>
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
      </Animated.View>

      {/* Same look as the Chosen banner on the Matches tab. */}
      <Animated.View
        style={[
          styles.chosen,
          { backgroundColor: colors.secondaryLight, borderColor: colors.secondary },
          chosenStyle,
        ]}
      >
        <Ionicons name="star" size={22} color={colors.primary} />
        <Text style={[styles.chosenText, { color: colors.tabActive }]}>
          Chosen: <Text style={styles.chosenName}>Hazel</Text>
        </Text>
      </Animated.View>
    </View>
  );
}

function Dots({ step }: { step: number }) {
  return (
    <View
      style={styles.dots}
      accessibilityRole="progressbar"
      accessibilityLabel={`Page ${step + 1} of ${TOUR_STEPS}`}
    >
      {Array.from({ length: TOUR_STEPS }, (_, i) => (
        <View key={i} style={[styles.dot, i === step ? styles.dotOn : styles.dotOff]} />
      ))}
    </View>
  );
}

/**
 * Shown to both partners once they link (#674): a "You're linked" screen in
 * the same style as the Premium purchase screen, then an optional three-step
 * tour of matches, proposing and choosing. The tour can be replayed from
 * Settings (mode 'tour').
 */
export function PartnerLinkedModal({
  visible,
  mode,
  me,
  partnerName,
  partnerImageUrl,
  bonusSwipes = 0,
  partnerHasPremium = false,
  isPremium,
  onWrongPerson,
  onClose,
}: PartnerLinkedModalProps) {
  // -1 is the "You're linked" screen; 0..2 are tour steps.
  const { colors, gradients } = useTheme();
  const [step, setStep] = useState(mode === 'tour' ? 0 : -1);
  const partner = firstName(partnerName) ?? 'your partner';
  const Partner = firstName(partnerName) ?? 'Your partner';

  useEffect(() => {
    if (!visible) return;
    setStep(mode === 'tour' ? 0 : -1);
    if (mode === 'celebration') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  }, [visible, mode]);

  useEffect(() => {
    if (visible && step >= 0) trackEvent(Events.LINK_TOUR_STEP, { step: step + 1, mode });
  }, [visible, step, mode]);

  const [showPaywall, setShowPaywall] = useState(false);
  const openPaywall = () => {
    trackEvent(Events.LINK_CELEBRATION_ACTION, { action: 'see_every_match', mode });
    setShowPaywall(true);
  };

  const close = (action: LinkedModalAction) => {
    trackEvent(Events.LINK_CELEBRATION_ACTION, { action, mode, step: step + 1 });
    onClose(action);
  };

  const steps = [
    {
      title: 'Find matches',
      body: `Swipe right on names you like. If ${partner} likes one too, it's a match.`,
      art: <MatchesIllustration isPremium={isPremium} />,
    },
    {
      title: 'Suggest your final pick',
      body: `Tap Propose on a match and add a note. ${Partner} can accept or decline.`,
      art: <ProposeIllustration />,
    },
    {
      title: 'Agree on a name',
      body: 'When a proposal is accepted, it becomes your chosen name, shown at the top of Matches.',
      art: <DecideIllustration partner={Partner} />,
    },
  ];

  return (
    <Modal visible={visible} animationType="fade" statusBarTranslucent onRequestClose={noop}>
      {step < 0 ? (
        <View style={styles.solid}>
          <SafeAreaView style={styles.flex}>
            <ScrollView contentContainerStyle={styles.page} bounces={false}>
              <PairBadge me={me ?? {}} partner={{ name: partnerName, imageUrl: partnerImageUrl }} />
              <Animated.View entering={FadeIn.delay(300).duration(500)} style={styles.titleBlock}>
                <ShimmerText style={styles.title} shimmerColor={colors.primary}>
                  {`You're linked\nwith ${partner}`}
                </ShimmerText>
              </Animated.View>
              <Animated.View entering={FadeIn.delay(700).duration(400)} style={styles.rows}>
                <BenefitRow icon="heart" title="Matches" detail="Names you both like" />
                <BenefitRow
                  icon="checkmark-circle"
                  title="Propose a name"
                  detail={`Suggest a final pick to ${partner}`}
                />
                {bonusSwipes > 0 && (
                  <BenefitRow
                    icon="gift"
                    title={`${bonusSwipes} extra swipes each`}
                    detail={`For you and ${partner}`}
                  />
                )}
                {partnerHasPremium && (
                  <BenefitRow
                    icon="sparkles"
                    title="Premium"
                    detail={`Shared with you by ${Partner}`}
                  />
                )}
              </Animated.View>
              <Animated.View entering={FadeIn.delay(900).duration(400)} style={styles.actions}>
                <GradientButton title="See How It Works" onPress={() => setStep(0)} />
                <PlainButton title="Start Swiping" onPress={() => close('start_swiping')} />
                {onWrongPerson && (
                  <Pressable
                    onPress={() => {
                      trackEvent(Events.LINK_CELEBRATION_ACTION, { action: 'wrong_person' });
                      onWrongPerson();
                    }}
                    accessibilityRole="button"
                    hitSlop={8}
                    style={styles.unlink}
                  >
                    <Text style={styles.unlinkText}>{`Not ${partner}? Unlink`}</Text>
                  </Pressable>
                )}
              </Animated.View>
            </ScrollView>
          </SafeAreaView>
        </View>
      ) : (
        // Laid out like the new-user onboarding carousel (onboarding-screens.tsx
        // + multiplayer-intro.tsx): same gradient, title position and size,
        // body text, dots and compact Next button pinned near the bottom.
        <View style={styles.flex}>
          <LinearGradient
            colors={[...gradients.screenBg]}
            style={StyleSheet.absoluteFill}
            start={{ x: 0.2, y: 0 }}
            end={{ x: 0.8, y: 1 }}
          />
          <ScrollView contentContainerStyle={styles.tourPage} bounces={false}>
            <View key={step}>
              <Animated.Text entering={FadeIn.delay(200).duration(400)} style={styles.stepTitle}>
                {steps[step]!.title}
              </Animated.Text>
              <View style={styles.stage}>{steps[step]!.art}</View>
              <Animated.View entering={FadeIn.delay(500).duration(400)} style={styles.explainer}>
                <Text style={styles.stepBody}>{steps[step]!.body}</Text>
                {step === 0 && !isPremium && (
                  <ChoiceRow
                    icon="lock-closed"
                    title="Your first match is free"
                    detail={`Premium unlocks every match, for you and ${partner}`}
                    iconColor={colors.tabActive}
                    iconBackground={colors.primaryLight}
                    onPress={openPaywall}
                  />
                )}
              </Animated.View>
            </View>
          </ScrollView>
          <View style={styles.bottomArea}>
            <Dots step={step} />
            <Pressable
              testID={step < TOUR_STEPS - 1 ? 'tour-next' : 'tour-done'}
              accessibilityRole="button"
              onPress={() => (step < TOUR_STEPS - 1 ? setStep(step + 1) : close('tour_done'))}
            >
              <LinearGradient
                colors={[...gradients.buttonPrimary]}
                style={styles.ctaButton}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
              >
                <Text style={styles.ctaText}>
                  {step < TOUR_STEPS - 1 ? 'Next' : mode === 'tour' ? 'Done' : 'Start Swiping'}
                </Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      )}
      {/* Inside this Modal so it can present over it. */}
      <Paywall visible={showPaywall} onClose={() => setShowPaywall(false)} trigger="match_limit" />
    </Modal>
  );
}

const AVATAR = 96;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stretch: { alignSelf: 'stretch' },
  solid: { flex: 1, backgroundColor: '#fff' },
  page: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 24,
  },
  pairWrap: {
    width: AVATAR * 2,
    height: AVATAR + 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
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

  titleBlock: { marginBottom: 4 },
  rows: { alignSelf: 'stretch', gap: 9, marginTop: 22, marginBottom: 24 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    backgroundColor: '#fff',
  },
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1 },
  rowTitle: { fontFamily: Fonts?.sans, fontSize: 16, fontWeight: '700', color: '#2D1B4E' },
  rowDetail: { fontFamily: Fonts?.sans, fontSize: 14, color: '#6B5B7B', marginTop: 1 },
  actions: { alignSelf: 'stretch', gap: 10, marginTop: 'auto' },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { height: 6, borderRadius: 3, backgroundColor: '#2D1B4E' },
  dotOn: { width: 20, opacity: 1 },
  dotOff: { width: 6, opacity: 0.25 },
  tourPage: { flexGrow: 1, paddingBottom: 170 },
  explainer: { paddingHorizontal: 28, marginTop: 20, gap: 18 },
  stepBody: {
    fontFamily: Fonts?.sans,
    fontSize: 17,
    lineHeight: 24,
    color: '#6B5B7B',
    textAlign: 'center',
  },
  bottomArea: {
    position: 'absolute',
    bottom: 50,
    left: 0,
    right: 0,
    alignItems: 'center',
    gap: 16,
  },
  ctaButton: {
    paddingVertical: 14,
    paddingHorizontal: 60,
    borderRadius: 14,
    minWidth: 220,
    alignItems: 'center',
  },
  ctaText: { ...BUTTON_TEXT.cta, color: '#FFFFFF' },
  stage: { marginTop: 28, paddingHorizontal: 24, minHeight: 200, justifyContent: 'center' },

  stepTitle: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 28,
    color: '#2D1B4E',
    textAlign: 'center',
    marginTop: 76,
    paddingHorizontal: 24,
  },

  sampleCard: {
    backgroundColor: '#fff',
    borderRadius: 22,
    overflow: 'hidden',
    shadowColor: '#2D1B4E',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  sampleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  sampleDivider: { borderTopWidth: 1, borderTopColor: '#EEF2F0' },
  sampleText: { flex: 1 },
  sampleName: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 22,
    color: '#2D1B4E',
  },
  sampleMeta: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  sampleChip: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  sampleChipText: { fontFamily: Fonts?.sans, fontSize: 12 },
  sampleAgo: { fontFamily: Fonts?.sans, fontSize: 12, color: '#8C7F9A' },
  sampleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  sampleBadgeText: { fontFamily: Fonts?.sans, fontSize: 13, fontWeight: '700' },
  sampleLock: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unlink: { alignSelf: 'center', paddingVertical: 4 },
  unlinkText: { fontFamily: Fonts?.sans, fontSize: 14, color: '#8C7F9A' },
  sheet: {
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 22,
    padding: 18,
    shadowColor: '#2D1B4E',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  sheetName: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 38,
    color: '#2D1B4E',
    marginBottom: 12,
  },
  sheetInput: {
    alignSelf: 'stretch',
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
  },
  sheetInputText: { fontFamily: Fonts?.sans, fontSize: 15, color: '#2D1B4E' },
  decideStage: { height: 190, justifyContent: 'center' },
  proposal: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 16,
    gap: 12,
  },
  proposalTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  proposalText: { fontSize: 15, fontFamily: Fonts?.sans, lineHeight: 22 },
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
  tap: {
    position: 'absolute',
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#fff',
  },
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
  chosen: {
    position: 'absolute',
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  chosenText: { fontSize: 18, fontFamily: Fonts?.sans },
  chosenName: { fontFamily: Fonts?.title || 'Gabarito_800ExtraBold' },
});
