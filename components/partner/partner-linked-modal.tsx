import { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { GradientBackground } from '@/components/ui/gradient-background';
import { GradientButton } from '@/components/ui/gradient-button';
import { PlainButton } from '@/components/ui/plain-button';
import { ShimmerText } from '@/components/ui/shimmer-text';
import { Sparkle, SPARKLES } from '@/components/ui/premium-badge';
import { MatchCard } from '@/components/matches/match-card';
import { ProposalBanner } from '@/components/matches/proposal-banner';
import type { Doc, Id } from '@/convex/_generated/dataModel';
import { Events, trackEvent } from '@/lib/analytics';

export type LinkedModalAction = 'tour_done' | 'tour_skipped' | 'start_swiping';

interface PartnerLinkedModalProps {
  visible: boolean;
  /** 'celebration' starts on the "You're linked" screen; 'tour' replays just the tour. */
  mode: 'celebration' | 'tour';
  myName?: string | null;
  partnerName?: string | null;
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

function initial(name?: string | null) {
  return (name?.trim()[0] ?? '?').toUpperCase();
}

/** Two overlapping initials with a heart, and the Premium screen's sparkles around them. */
function PairBadge({ me, partner }: { me?: string | null; partner?: string | null }) {
  const { colors, gradients } = useTheme();
  return (
    <View style={styles.pairWrap} accessible accessibilityLabel="You and your partner">
      <View style={styles.sparkleField}>
        {SPARKLES.map((s, i) => (
          <Sparkle key={i} {...s} x={s.x * 1.25} color={colors.primary} />
        ))}
      </View>
      <Animated.View entering={ZoomIn.delay(150).duration(500).springify()} style={styles.pair}>
        <LinearGradient
          colors={[...gradients.buttonPrimary] as [string, string]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.avatar, { shadowColor: colors.primary }]}
        >
          <Text style={styles.avatarText}>{initial(me)}</Text>
        </LinearGradient>
        <LinearGradient
          colors={[colors.secondary, colors.tabActive]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.avatar, styles.avatarOverlap, { shadowColor: colors.primary }]}
        >
          <Text style={styles.avatarText}>{initial(partner)}</Text>
        </LinearGradient>
        <View style={styles.heart}>
          <Ionicons name="heart" size={18} color={colors.tabActive} />
        </View>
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

// Sample rows for the tour. Cast: MatchCard only reads these fields.
const now = Date.now();
function sampleMatch(i: number, name: string, gender: 'boy' | 'girl', origin: string) {
  return {
    _id: `tour-${i}` as Id<'matches'>,
    nameId: `tour-name-${i}` as Id<'names'>,
    matchedAt: now,
    name: { _id: `tour-name-${i}`, name, gender, origin } as unknown as Doc<'names'>,
  };
}
const SAMPLE_MATCHES = [
  sampleMatch(0, 'Hazel', 'girl', 'English'),
  sampleMatch(1, 'Theodore', 'boy', 'Greek'),
  sampleMatch(2, 'Juniper', 'girl', 'Latin'),
];
const noop = () => {};

function MatchesIllustration() {
  return (
    <View pointerEvents="none">
      {SAMPLE_MATCHES.map((m) => (
        <MatchCard key={m._id} match={m} onPress={noop} onPropose={noop} />
      ))}
    </View>
  );
}

/** A still of the Propose sheet (propose-sheet.tsx), which can't be embedded itself. */
function ProposeIllustration() {
  const { colors } = useTheme();
  return (
    <View style={styles.sheet} pointerEvents="none">
      <Text style={styles.sheetTitle}>Propose This Name?</Text>
      <Text style={styles.sheetName}>Hazel</Text>
      <Text style={styles.sheetSubtitle}>Your partner will be asked to accept or decline.</Text>
      <View style={[styles.sheetInput, { borderColor: colors.primaryLight }]}>
        <Text style={styles.sheetInputText}>I keep coming back to this one</Text>
      </View>
      <GradientButton title="Propose" onPress={noop} />
    </View>
  );
}

function DecideIllustration({ partner }: { partner: string }) {
  const { colors } = useTheme();
  return (
    <View pointerEvents="none">
      <ProposalBanner
        proposerName={partner}
        nameName="Hazel"
        message="I keep coming back to this one"
        isCurrentUserProposer={false}
        onAccept={noop}
        onDecline={noop}
        onWithdraw={noop}
        onReport={noop}
      />
      <View style={styles.arrow}>
        <Ionicons name="arrow-down" size={18} color="#8C7F9A" />
      </View>
      {/* Same look as the Chosen banner on the Matches tab. */}
      <View
        style={[
          styles.chosen,
          { backgroundColor: colors.secondaryLight, borderColor: colors.secondary },
        ]}
      >
        <Ionicons name="star" size={20} color={colors.primary} />
        <Text style={[styles.chosenText, { color: colors.tabActive }]}>
          Chosen: <Text style={styles.chosenName}>Hazel</Text>
        </Text>
      </View>
    </View>
  );
}

function Dots({ step }: { step: number }) {
  return (
    <View style={styles.dots}>
      {Array.from({ length: TOUR_STEPS }, (_, i) => (
        <View key={i} style={[styles.dot, i === step && styles.dotOn]} />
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
  myName,
  partnerName,
  bonusSwipes = 0,
  partnerHasPremium = false,
  isPremium,
  onWrongPerson,
  onClose,
}: PartnerLinkedModalProps) {
  // -1 is the "You're linked" screen; 0..2 are tour steps.
  const { colors } = useTheme();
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

  const close = (action: LinkedModalAction) => {
    trackEvent(Events.LINK_CELEBRATION_ACTION, { action, mode, step: step + 1 });
    onClose(action);
  };

  const steps = [
    {
      title: 'Names you both like become matches',
      body: `You and ${partner} swipe on your own. When you both swipe right on a name, it appears in Matches.`,
      art: <MatchesIllustration />,
    },
    {
      title: 'Propose your favourite',
      body: `When one name stands out, tap Propose on it and add a note if you like. ${Partner} is asked to accept or decline.`,
      art: <ProposeIllustration />,
    },
    {
      title: 'Choose it together',
      body: 'Accept a proposal and it becomes your chosen name. Decline with a note, and either of you can propose another.',
      art: <DecideIllustration partner={Partner} />,
    },
  ];

  return (
    <Modal visible={visible} animationType="fade" statusBarTranslucent onRequestClose={noop}>
      {step < 0 ? (
        <View style={styles.solid}>
          <SafeAreaView style={styles.flex}>
            <ScrollView contentContainerStyle={styles.page} bounces={false}>
              <PairBadge me={myName} partner={partnerName} />
              <Animated.View entering={FadeIn.delay(300).duration(500)} style={styles.titleWrap}>
                <ShimmerText style={styles.title} shimmerColor={colors.primary}>
                  {`You're linked\nwith ${partner}`}
                </ShimmerText>
              </Animated.View>
              <Animated.Text entering={FadeIn.delay(500).duration(400)} style={styles.subtitle}>
                Swipe through baby names and find matches with your partner.
              </Animated.Text>
              <Animated.View entering={FadeIn.delay(700).duration(400)} style={styles.rows}>
                <BenefitRow
                  icon="heart"
                  title="Matches"
                  detail="Names you both like show up in Matches"
                />
                <BenefitRow
                  icon="star"
                  title="Proposals"
                  detail={`Propose a favourite and ${partner} can accept it`}
                />
                {bonusSwipes > 0 && (
                  <BenefitRow
                    icon="gift"
                    title={`${bonusSwipes} extra swipes each`}
                    detail={`Added for you and ${partner}`}
                  />
                )}
                {partnerHasPremium && (
                  <BenefitRow
                    icon="sparkles"
                    title="Premium for you too"
                    detail={`${Partner} has Premium, so you have it as well`}
                  />
                )}
              </Animated.View>
              <Animated.View entering={FadeIn.delay(900).duration(400)} style={styles.actions}>
                <GradientButton title="See How It Works" onPress={() => setStep(0)} />
                <PlainButton title="Start Swiping" onPress={() => close('start_swiping')} />
                {onWrongPerson && (
                  <PlainButton
                    compact
                    title={`Not ${partner}? Unlink`}
                    onPress={() => {
                      trackEvent(Events.LINK_CELEBRATION_ACTION, { action: 'wrong_person' });
                      onWrongPerson();
                    }}
                  />
                )}
              </Animated.View>
            </ScrollView>
          </SafeAreaView>
        </View>
      ) : (
        <GradientBackground>
          <SafeAreaView style={styles.flex}>
            <ScrollView contentContainerStyle={styles.page} bounces={false}>
              <Dots step={step} />
              <Animated.View key={step} entering={FadeIn.duration(300)} style={styles.tourBody}>
                <View style={styles.stage}>{steps[step]!.art}</View>
                <Text style={styles.stepTitle}>{steps[step]!.title}</Text>
                <Text style={styles.subtitle}>{steps[step]!.body}</Text>
                {step === 0 && !isPremium && (
                  <Text style={styles.note}>
                    Free shows your first match. Premium shows every match, for both of you.
                  </Text>
                )}
              </Animated.View>
              <View style={styles.actions}>
                {step < TOUR_STEPS - 1 ? (
                  <>
                    <GradientButton title="Next" onPress={() => setStep(step + 1)} />
                    <PlainButton title="Skip Tour" onPress={() => close('tour_skipped')} />
                  </>
                ) : (
                  <GradientButton
                    title={mode === 'tour' ? 'Done' : 'Start Swiping'}
                    onPress={() => close('tour_done')}
                  />
                )}
              </View>
            </ScrollView>
          </SafeAreaView>
        </GradientBackground>
      )}
    </Modal>
  );
}

const AVATAR = 104;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  solid: { flex: 1, backgroundColor: '#fff' },
  page: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 24,
  },
  pairWrap: {
    width: AVATAR * 2 - 40,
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
    left: (AVATAR * 2 - 40 - 112) / 2,
    top: (AVATAR + 20 - 112) / 2,
  },
  pair: { flexDirection: 'row' },
  avatar: {
    width: AVATAR,
    height: AVATAR,
    borderRadius: AVATAR / 2,
    borderWidth: 4,
    borderColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.3,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  avatarOverlap: { marginLeft: -40 },
  avatarText: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 42,
    color: '#fff',
  },
  heart: {
    position: 'absolute',
    bottom: -8,
    left: (AVATAR * 2 - 40) / 2 - 18,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  titleWrap: { marginBottom: 10 },
  title: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 36,
    lineHeight: 40,
    color: '#2D1B4E',
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: Fonts?.sans,
    fontSize: 16,
    lineHeight: 23,
    color: '#6B5B7B',
    textAlign: 'center',
  },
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
  dots: { flexDirection: 'row', gap: 6, marginTop: 8, marginBottom: 20 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#CFC8D8' },
  dotOn: { width: 24, backgroundColor: '#2D1B4E' },
  tourBody: { alignSelf: 'stretch', alignItems: 'center', marginBottom: 24 },
  stage: {
    alignSelf: 'stretch',
    minHeight: 280,
    justifyContent: 'center',
    padding: 14,
    marginBottom: 24,
    borderRadius: 26,
    backgroundColor: 'rgba(255,255,255,0.55)',
  },
  stepTitle: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 28,
    lineHeight: 32,
    color: '#2D1B4E',
    textAlign: 'center',
    marginBottom: 10,
  },
  note: {
    fontFamily: Fonts?.sans,
    fontSize: 14,
    lineHeight: 20,
    color: '#6B5B7B',
    textAlign: 'center',
    marginTop: 12,
  },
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
  sheetTitle: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 18,
    color: '#2D1B4E',
  },
  sheetName: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 38,
    color: '#2D1B4E',
    marginVertical: 4,
  },
  sheetSubtitle: {
    fontFamily: Fonts?.sans,
    fontSize: 14,
    color: '#6B5B7B',
    textAlign: 'center',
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
  arrow: { alignItems: 'center', marginVertical: 6 },
  chosen: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
  },
  chosenText: { fontSize: 15, fontFamily: Fonts?.sans },
  chosenName: { fontFamily: Fonts?.title || 'Gabarito_800ExtraBold' },
});
