import { useEffect, useState } from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { GradientButton } from '@/components/ui/gradient-button';
import { PlainButton } from '@/components/ui/plain-button';
import { ShimmerText } from '@/components/ui/shimmer-text';
import { Sparkle, SPARKLES } from '@/components/ui/premium-badge';
import { CoupleAvatars } from '@/components/ui/couple-avatars';
import { PremiumStoryScreen, UnlockedStoryScreen } from '@/components/premium-story';
import { Events, trackEvent } from '@/lib/analytics';

export type LinkedModalAction = 'tour_done' | 'start_swiping' | 'purchased';

interface PartnerLinkedModalProps {
  visible: boolean;
  /**
   * 'celebration' starts on the "You're linked" screen; 'tour' opens straight
   * on the "Find a name you both love" story (from Settings).
   */
  mode: 'celebration' | 'tour';
  me?: Person;
  partnerName?: string | null;
  partnerImageUrl?: string | null;
  /** Extra swipes this user got from the link; the gift row only shows when > 0. */
  bonusSwipes?: number;
  partnerHasPremium?: boolean;
  /** Free couples get the story with Unlock / Continue With Free. */
  isPremium: boolean;
  onClose: (action: LinkedModalAction) => void;
}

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

/**
 * Shown to both partners once they link (#674): a "You're linked" screen in
 * the same style as the Premium purchase screen, then, if they want, the
 * animated "Find a name you both love" story of matches, proposing and
 * choosing. Free couples see it with the Premium offer; Premium couples see
 * it unlocked. Settings can replay it (mode 'tour').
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
  onClose,
}: PartnerLinkedModalProps) {
  const { colors } = useTheme();
  const [showStory, setShowStory] = useState(mode === 'tour');
  // Bought on the story: show it unlocked before Premium status catches up.
  const [justBought, setJustBought] = useState(false);
  const partner = firstName(partnerName) ?? 'your partner';
  const Partner = firstName(partnerName) ?? 'Your partner';

  useEffect(() => {
    if (!visible) return;
    setShowStory(mode === 'tour');
    setJustBought(false);
    if (mode === 'celebration') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  }, [visible, mode]);

  useEffect(() => {
    if (visible && showStory) trackEvent(Events.LINK_TOUR_STEP, { step: 1, mode });
  }, [visible, showStory, mode]);

  const close = (action: LinkedModalAction) => {
    trackEvent(Events.LINK_CELEBRATION_ACTION, { action, mode });
    onClose(action);
  };

  const unlocked = isPremium || justBought;

  return (
    <Modal visible={visible} animationType="fade" statusBarTranslucent onRequestClose={() => {}}>
      {!showStory ? (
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
                <GradientButton title="See How It Works" onPress={() => setShowStory(true)} />
                <PlainButton title="Start Swiping" onPress={() => close('start_swiping')} />
              </Animated.View>
            </ScrollView>
          </SafeAreaView>
        </View>
      ) : unlocked ? (
        <UnlockedStoryScreen
          partnerName={partnerName}
          buttonLabel={mode === 'tour' ? 'Done' : 'Start Swiping'}
          onDone={() => close(justBought ? 'purchased' : 'tour_done')}
        />
      ) : (
        <PremiumStoryScreen
          trigger="link_story"
          onPurchased={() => setJustBought(true)}
          onContinueFree={() => close('start_swiping')}
        />
      )}
    </Modal>
  );
}

const AVATAR = 96;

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
  // MatchCard and LockedMatchRows carry their own 16pt side margins.
});
