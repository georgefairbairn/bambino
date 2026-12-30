import { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Image } from 'expo-image';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DiscountLink, UnlockButton } from '@/components/paywall-buttons';
import type { StoryProgress } from '@/components/premium-story';
import { GradientBackground } from '@/components/ui/gradient-background';
import { PlainButton } from '@/components/ui/plain-button';
import { LAUNCH_REVIEW, ReviewLine } from '@/components/ui/review-line';
import { StepDots } from '@/components/ui/step-dots';
import { FREE_DAILY_SWIPES } from '@/constants/purchases';
import { BUTTON_TEXT, Fonts } from '@/constants/theme';
import { usePaywallActions } from '@/hooks/use-paywall-actions';
import { Events, trackEvent } from '@/lib/analytics';

const TRIGGER = 'onboarding';

const ROWS = [
  { label: 'Swipes', free: `${FREE_DAILY_SWIPES} per day`, premium: 'Unlimited' },
  { label: 'Matches', free: '1', premium: 'All' },
  { label: 'Propose a name', free: 'No', premium: 'Yes' },
];

/** The Premium offer at the end of onboarding (#955): Free next to Premium. */
export function PremiumOfferTable({
  progress,
  onPurchased,
  onContinueFree,
  onLearnMore,
}: {
  progress?: StoryProgress;
  onPurchased: () => void;
  onContinueFree: () => void;
  onLearnMore: () => void;
}) {
  // Small phones (iPhone SE, 360-wide Androids) get tighter spacing and type, so
  // it all fits without scrolling.
  const { width, height } = useWindowDimensions();
  const compact = height < 740 || width < 375;
  const actions = usePaywallActions({ trigger: TRIGGER, onPurchased, onRestored: onPurchased });

  useEffect(() => {
    trackEvent(Events.PAYWALL_SHOWN, {
      trigger: TRIGGER,
      layout: 'table',
      review: LAUNCH_REVIEW?.author ?? 'none',
    });
  }, []);

  const leave = (via: 'not_now' | 'learn_more', then: () => void) => {
    trackEvent(Events.PAYWALL_DISMISSED, { trigger: TRIGGER, via, ...actions.priceStats() });
    then();
  };

  return (
    <GradientBackground animateEntrance={false}>
      <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.body}
          alwaysBounceVertical={false}
        >
          <View style={styles.header}>
            <View style={[styles.iconShadow, compact && styles.iconCompact]}>
              <Image
                source={require('@/assets/images/icon.png')}
                style={compact ? styles.iconCompact : styles.icon}
                contentFit="cover"
                accessible={false}
              />
            </View>
            <Text
              style={[styles.title, compact && styles.titleCompact]}
              accessibilityRole="header"
              accessibilityLabel="Bambino Premium"
            >
              {'Bambino\nPremium'}
            </Text>
          </View>
          <Text style={[styles.subtitle, compact && styles.subtitleCompact]}>
            {'One purchase for you and your partner.\nFor life.'}
          </Text>

          <View style={[styles.table, compact && styles.tableCompact]}>
            {/* Each row reads out its own columns, so the headings are visual only. */}
            <View
              style={styles.row}
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
            >
              <View style={styles.labelCol} />
              <Text style={[styles.cell, styles.heading]}>Free</Text>
              <Text style={[styles.cell, styles.heading, styles.premium]}>Premium</Text>
            </View>
            {ROWS.map((row) => (
              <View
                key={row.label}
                style={[styles.row, styles.divider, compact ? styles.padCompact : styles.pad]}
                accessible
                accessibilityLabel={`${row.label}. Free: ${row.free}. Premium: ${row.premium}.`}
              >
                <Text style={[styles.labelCol, styles.label, compact && styles.textCompact]}>
                  {row.label}
                </Text>
                <Text style={[styles.cell, styles.free, compact && styles.textCompact]}>
                  {row.free}
                </Text>
                <Text style={[styles.cell, styles.premium, compact && styles.textCompact]}>
                  {row.premium}
                </Text>
              </View>
            ))}
          </View>

          <Pressable
            testID="offer-learn-more"
            style={[styles.learnMore, compact && styles.learnMoreCompact]}
            onPress={() => leave('learn_more', onLearnMore)}
            disabled={actions.busy}
            accessibilityRole="button"
            hitSlop={8}
          >
            <Text style={styles.learnMoreText}>Learn More</Text>
          </Pressable>

          <ReviewLine stacked />
        </ScrollView>

        <View style={[styles.actions, compact && styles.actionsCompact]}>
          {progress && (
            <View style={styles.dots}>
              <StepDots {...progress} />
            </View>
          )}
          <UnlockButton actions={actions} />
          <PlainButton
            testID="story-free"
            title="Not Now"
            onPress={() => leave('not_now', onContinueFree)}
          />
          <DiscountLink actions={actions} />
        </View>
      </SafeAreaView>
    </GradientBackground>
  );
}

const ICON = { width: 72, height: 72, borderRadius: 17 };
const ICON_COMPACT = { width: 60, height: 60, borderRadius: 14 };

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { flexGrow: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 12 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  icon: ICON,
  iconCompact: ICON_COMPACT,
  iconShadow: {
    ...ICON,
    backgroundColor: '#D1FAE5',
    shadowColor: '#34D399',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
  },
  title: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 33,
    lineHeight: 35,
    color: '#2D1B4E',
    flexShrink: 1,
  },
  titleCompact: { fontSize: 27, lineHeight: 29 },
  subtitle: {
    fontFamily: Fonts?.sans,
    fontSize: 17,
    lineHeight: 24,
    color: '#4B3B5E',
    textAlign: 'center',
    marginTop: 16,
  },
  subtitleCompact: { fontSize: 16, lineHeight: 22, marginTop: 10 },
  table: {
    marginTop: 20,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 4,
    borderRadius: 18,
    backgroundColor: '#fff',
    shadowColor: '#34D399',
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  tableCompact: { marginTop: 12, paddingTop: 8, paddingBottom: 2 },
  row: { flexDirection: 'row', alignItems: 'center' },
  divider: { borderTopWidth: 1, borderTopColor: 'rgba(45,27,78,0.13)' },
  pad: { paddingVertical: 12 },
  padCompact: { paddingVertical: 7 },
  labelCol: { flex: 4 },
  label: { fontFamily: Fonts?.sans, fontSize: 16, fontWeight: '600', color: '#2D1B4E' },
  cell: { flex: 3, fontFamily: Fonts?.sans, fontSize: 16, textAlign: 'center' },
  // Keeps "Propose a name" and "100 per day" on one line on narrow phones.
  textCompact: { fontSize: 15 },
  heading: { fontSize: 14, fontWeight: '600', color: '#6B5B7B', paddingBottom: 6 },
  free: { color: '#6B5B7B' },
  premium: { fontWeight: '700', color: '#047857' },
  learnMore: {
    alignSelf: 'flex-end',
    paddingVertical: 8,
    paddingRight: 4,
    marginTop: 4,
    marginBottom: 18,
  },
  learnMoreCompact: { marginTop: 0, marginBottom: 8 },
  learnMoreText: { ...BUTTON_TEXT.link, color: '#6B5B7B' },
  actions: { paddingHorizontal: 24, paddingBottom: 16, gap: 10 },
  actionsCompact: { paddingBottom: 8, gap: 8 },
  dots: { marginBottom: 6 },
});
