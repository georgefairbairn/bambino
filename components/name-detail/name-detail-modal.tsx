import { useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { Doc } from '@/convex/_generated/dataModel';
import { LinearGradient } from 'expo-linear-gradient';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { useSkinTone } from '@/contexts/skin-tone-context';
import { getGenderEmoji } from '@/constants/skin-tone';
import { getPopularityTier } from '@/constants/popularity';
import { GenderBadge } from './gender-badge';
import { QuickActionButtons } from './quick-action-buttons';
import { RankBadge, PopularityChart } from '@/components/popularity';
import { AnimatedBottomSheet } from '@/components/ui/animated-bottom-sheet';
import { usePopularityCountry } from '@/hooks/use-popularity-country';
import { CountryPicker } from '@/components/popularity/country-picker';
import { supportedCountry, type PopularityCountry } from '@/constants/countries';
import { GradientButton } from '@/components/ui/gradient-button';
import { useLastDefined } from '@/hooks/use-last-defined';
import { nameLabel } from '@/convex/nameSpelling';
import { trackEvent, Events } from '@/lib/analytics';

function ordinalSuffix(n: number): string {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return 'th';
  switch (n % 10) {
    case 1:
      return 'st';
    case 2:
      return 'nd';
    case 3:
      return 'rd';
    default:
      return 'th';
  }
}

const GENDER_TOGGLE_CONFIG = {
  male: { activeBg: '#E3F0FF', text: '#7CB9E8', label: 'Boy' },
  female: { activeBg: '#FFE4EC', text: '#FF8FAB', label: 'Girl' },
} as const;

function GenderPillToggle({
  selected,
  onSelect,
}: {
  selected: 'male' | 'female';
  onSelect: (g: 'male' | 'female') => void;
}) {
  const { skinTone } = useSkinTone();

  return (
    <View style={swipeStyles.genderToggle}>
      {(['male', 'female'] as const).map((g) => {
        const config = GENDER_TOGGLE_CONFIG[g];
        const isActive = selected === g;
        return (
          <Pressable
            key={g}
            style={[
              swipeStyles.genderPill,
              { backgroundColor: isActive ? config.activeBg : '#F0EDF3' },
              !isActive && { opacity: 0.5 },
            ]}
            onPress={() => onSelect(g)}
          >
            <Text style={swipeStyles.genderPillEmoji}>{getGenderEmoji(g, skinTone)}</Text>
            <Text
              style={[
                swipeStyles.genderPillText,
                { color: isActive ? config.text : '#A89BB5' },
                isActive && { fontWeight: '700' },
              ]}
            >
              {config.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const TREND_CONFIG = {
  rising: { label: 'Rising', arrow: '↑', color: '#4ADE80' },
  falling: { label: 'Falling', arrow: '↓', color: '#FF6B6B' },
  steady: { label: 'Steady', arrow: '→', color: '#A89BB5' },
};

type Context = 'swipe' | 'liked' | 'rejected' | 'match' | 'detail';

interface NameDetailModalProps {
  visible: boolean;
  name: Doc<'names'> | null;
  context: Context;
  onClose: () => void;
  onLike?: () => void;
  onReject?: () => void;
  onRemove?: () => void;
  onRestore?: () => void;
  onHide?: () => void;
  // 'match' context only: surfaces a Propose action near the top. Provided
  // (and eligible) by the Matches screen; absent when the name can't be
  // proposed right now (already chosen, pending, or another proposal in flight).
  onPropose?: () => void;
  proposeLabel?: string;
  // Partner's optional note when this match's proposal was declined.
  declineMessage?: string;
}

function PopularityDetailContent({ name }: { name: Doc<'names'> }) {
  const { colors } = useTheme();
  const [selectedGender, setSelectedGender] = useState<'male' | 'female'>(
    name.primaryGender ?? 'male',
  );
  const displayGender: 'male' | 'female' =
    name.gender === 'neutral' ? selectedGender : (name.gender as 'male' | 'female');

  // Which country's numbers to show (#534). Starts on the user's setting;
  // the tabs only change what this sheet shows, not the setting.
  const userCountry = usePopularityCountry();
  const [viewCountry, setViewCountry] = useState<PopularityCountry>(userCountry);
  const countryRanks = useQuery(api.popularity.getNameCountryRanks, {
    name: name.name,
    gender: displayGender,
  });
  const dataCountries = countryRanks?.map((r) => r.country);

  const rawPopularitySummary = useQuery(api.popularity.getNamePopularitySummary, {
    name: name.name,
    gender: displayGender,
    country: viewCountry,
  });

  // Cache last valid summary to prevent flash of empty state during gender transitions
  const popularitySummary = useLastDefined(rawPopularitySummary);

  const currentRank = popularitySummary?.currentRank ?? null;
  const tier = getPopularityTier(currentRank);
  const hasRank = currentRank != null;
  const noDataHere = dataCountries !== undefined && !dataCountries.includes(viewCountry);

  return (
    <>
      {name.gender === 'neutral' && (
        <GenderPillToggle selected={selectedGender} onSelect={setSelectedGender} />
      )}

      <CountryPicker selected={viewCountry} ranks={countryRanks} onSelect={setViewCountry} />

      {noDataHere ? (
        <NoDataCard name={name.name} country={viewCountry} dataCountries={dataCountries} />
      ) : (
        <>
          {/* Headline card */}
          <View style={[swipeStyles.headlineCard, { backgroundColor: colors.surfaceSubtle }]}>
            {/* Left: rank with context */}
            <View style={swipeStyles.rankSection}>
              <Text style={swipeStyles.rankSectionLabel}>RANK</Text>
              <Text style={swipeStyles.rankNumber}>{hasRank ? `#${currentRank}` : '—'}</Text>
            </View>

            {/* Divider */}
            <View style={swipeStyles.divider} />

            {/* Right: tier badge + description */}
            <View style={swipeStyles.tierSection}>
              <View style={swipeStyles.tierRow}>
                <LinearGradient
                  colors={tier.gradientColors}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={swipeStyles.tierBadge}
                >
                  <Text style={swipeStyles.tierLabel}>{tier.label}</Text>
                </LinearGradient>
              </View>
              {/* Always two lines tall, so the card keeps its height when the
                  country (and with it the length of this line) changes. */}
              <Text style={swipeStyles.tierDescription} numberOfLines={2}>
                {hasRank && popularitySummary?.totalRankedNames
                  ? `Ranked ${currentRank}${ordinalSuffix(currentRank!)} out of ${popularitySummary.totalRankedNames.toLocaleString()} names`
                  : ''}
              </Text>
            </View>
          </View>

          {/* Stat tiles */}
          <View style={swipeStyles.statRow}>
            <View style={[swipeStyles.statTile, { backgroundColor: colors.surfaceSubtle }]}>
              <Text style={swipeStyles.statLabel}>PEAK YEAR</Text>
              {popularitySummary?.peakYear ? (
                <Text style={swipeStyles.statValue}>
                  {popularitySummary.peakYear}{' '}
                  <Text style={swipeStyles.statValueMuted}>(#{popularitySummary.peakRank})</Text>
                </Text>
              ) : (
                <Text style={swipeStyles.statValueEmpty}>—</Text>
              )}
            </View>
            <View style={[swipeStyles.statTile, { backgroundColor: colors.surfaceSubtle }]}>
              <Text style={swipeStyles.statLabel}>5 YEAR TREND</Text>
              {popularitySummary?.trend ? (
                <Text
                  style={[
                    swipeStyles.statValue,
                    { color: TREND_CONFIG[popularitySummary.trend].color },
                  ]}
                >
                  {TREND_CONFIG[popularitySummary.trend].label}{' '}
                  {TREND_CONFIG[popularitySummary.trend].arrow}
                </Text>
              ) : (
                <Text style={swipeStyles.statValueEmpty}>—</Text>
              )}
            </View>
          </View>

          {/* Popularity chart */}
          <PopularityChart name={name.name} gender={displayGender} country={viewCountry} />
        </>
      )}
    </>
  );
}

// "Not ranked in the UK": the sheet's state when the country being looked at
// has no data for this name, saying where it is ranked (#534).
function NoDataCard({
  name,
  country,
  dataCountries,
}: {
  name: string;
  country: PopularityCountry;
  dataCountries: PopularityCountry[];
}) {
  const { colors } = useTheme();
  const viewed = supportedCountry(country);
  return (
    <View
      style={[swipeStyles.noDataCard, { backgroundColor: colors.surfaceSubtle }]}
      testID="popularity-no-data"
    >
      <Text style={swipeStyles.noDataTitle}>Not ranked in {countryPhrase(viewed)}</Text>
      <Text style={swipeStyles.noDataText}>
        {countryPhrase(viewed, true)} lists don&apos;t include {name}.
        {dataCountries.length > 0 ? ` It's ranked in ${listCountries(dataCountries)}.` : ''}
      </Text>
    </View>
  );
}

// Shortlist and Matches: the same country tabs above the chart as the swipe
// sheet, so a name's popularity reads the same wherever it's opened.
function ListPopularity({ name, gender }: { name: string; gender: 'male' | 'female' }) {
  const userCountry = usePopularityCountry();
  const [viewCountry, setViewCountry] = useState<PopularityCountry>(userCountry);
  const countryRanks = useQuery(api.popularity.getNameCountryRanks, { name, gender });
  const dataCountries = countryRanks?.map((r) => r.country);
  const noDataHere = dataCountries !== undefined && !dataCountries.includes(viewCountry);
  return (
    <>
      <CountryPicker selected={viewCountry} ranks={countryRanks} onSelect={setViewCountry} />
      {noDataHere ? (
        <NoDataCard name={name} country={viewCountry} dataCountries={dataCountries} />
      ) : (
        <PopularityChart name={name} gender={gender} country={viewCountry} />
      )}
    </>
  );
}

// "the UK" / "the US" / "Australia", for sentences about a country.
function countryPhrase(
  c: { code: PopularityCountry; phrase: string; short: string },
  start = false,
) {
  if (!start) return c.phrase;
  if (c.code === 'au') return 'The Australian';
  if (c.code === 'ca') return 'The Canadian';
  if (c.code === 'ie') return 'The Irish';
  return `The ${c.short}`;
}

function listCountries(codes: PopularityCountry[]) {
  const names = codes.map((code) => countryPhrase(supportedCountry(code)));
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0];
}

// names.currentRank is the US rank. For an Australian or UK user, show that
// country's rank instead, from the same summary the trend and chart use, so
// the badge never shows a US rank beside that country's chart.
function CountryRankBadge({ name, gender }: { name: Doc<'names'>; gender: 'male' | 'female' }) {
  const country = usePopularityCountry();
  const summary = useQuery(
    api.popularity.getNamePopularitySummary,
    country === 'us' ? 'skip' : { name: name.name, gender },
  );
  if (country === 'us') return <RankBadge rank={name.currentRank} size="large" />;
  if (summary === undefined) return null;
  return <RankBadge rank={summary.currentRank} size="large" />;
}

export function NameDetailModal({
  visible,
  name,
  context,
  onClose,
  onLike,
  onReject,
  onRemove,
  onRestore,
  onHide,
  onPropose,
  proposeLabel,
  declineMessage,
}: NameDetailModalProps) {
  const { colors } = useTheme();
  // Held per name: this stays mounted while `name` changes, so a plain default
  // would be computed once, usually before there is a name to read it from.
  const [genderChoice, setGenderChoice] = useState<{
    nameId: string;
    gender: 'male' | 'female';
  } | null>(null);
  const listSelectedGender =
    genderChoice && genderChoice.nameId === name?._id
      ? genderChoice.gender
      : (name?.primaryGender ?? 'male');
  const listDisplayGender: 'male' | 'female' =
    name?.gender === 'neutral' ? listSelectedGender : (name?.gender as 'male' | 'female');

  // Once per open: depends on there being a name, not which one, so a live
  // update to the name while the sheet is open doesn't count again.
  const isOpen = visible && name !== null;
  useEffect(() => {
    if (isOpen) trackEvent(Events.NAME_DETAIL_OPENED, { context });
  }, [isOpen, context]);

  if (!name) return null;

  return (
    <AnimatedBottomSheet
      visible={visible}
      onClose={onClose}
      backgroundColor={colors.surface}
      style={{ paddingHorizontal: 24, paddingBottom: 40 }}
    >
      {/* Handle bar */}

      {/* Header with close button */}
      <View style={styles.header}>
        <View style={styles.headerSpacer} />
        <Pressable
          onPress={onClose}
          style={styles.closeButton}
          hitSlop={8}
          accessibilityLabel="Close"
          accessibilityRole="button"
          testID="name-detail-close"
        >
          <Ionicons name="close" size={24} color="#6B5B7B" />
        </Pressable>
      </View>

      <ScrollView
        style={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContainer}
      >
        {context === 'swipe' ? (
          <PopularityDetailContent key={name._id} name={name} />
        ) : (
          <>
            {/* Badges */}
            <View style={styles.badgeContainer}>
              <GenderBadge gender={name.gender as 'boy' | 'girl' | 'unisex'} size="large" />
              <CountryRankBadge name={name} gender={listDisplayGender} />
            </View>

            {/* Name */}
            <Text style={styles.name}>{nameLabel(name)}</Text>

            {/* Propose action (match context) */}
            {context === 'match' && onPropose && (
              <View style={styles.proposeButton}>
                <GradientButton title={proposeLabel ?? 'Propose'} onPress={onPropose} />
              </View>
            )}

            {/* Info cards */}
            <View style={styles.infoCards}>
              {declineMessage && (
                <View style={[styles.infoCard, styles.declineNoteCard]}>
                  <Text style={styles.infoLabel}>Partner’s note</Text>
                  <Text style={styles.infoValue}>{declineMessage}</Text>
                </View>
              )}

              {name.origin && (
                <View style={[styles.infoCard, { backgroundColor: colors.surfaceSubtle }]}>
                  <Text style={styles.infoLabel}>Origin</Text>
                  <Text style={styles.infoValue}>{name.origin}</Text>
                </View>
              )}

              {name.meaning && (
                <View style={[styles.infoCard, { backgroundColor: colors.surfaceSubtle }]}>
                  <Text style={styles.infoLabel}>Meaning</Text>
                  <Text style={styles.infoValue}>{name.meaning}</Text>
                </View>
              )}

              {name.celebrityNote && (
                <View style={[styles.infoCard, { backgroundColor: colors.surfaceSubtle }]}>
                  <Text style={styles.infoLabel}>Famous namesakes</Text>
                  <Text style={styles.infoValue}>{name.celebrityNote}</Text>
                </View>
              )}

              {name.phonetic && (
                <View style={[styles.infoCard, { backgroundColor: colors.surfaceSubtle }]}>
                  <Text style={styles.infoLabel}>Pronunciation</Text>
                  <Text style={styles.infoValue}>{name.phonetic}</Text>
                </View>
              )}
            </View>

            {name.gender === 'neutral' && (
              <GenderPillToggle
                selected={listSelectedGender}
                onSelect={(gender) => setGenderChoice({ nameId: name._id, gender })}
              />
            )}

            {/* Popularity: country tabs and chart */}
            <ListPopularity name={name.name} gender={listDisplayGender} />

            {/* Quick action buttons */}
            <QuickActionButtons
              context={context}
              nameName={nameLabel(name)}
              onLike={onLike}
              onReject={onReject}
              onRemove={onRemove}
              onRestore={onRestore}
              onHide={onHide}
            />
          </>
        )}
      </ScrollView>
    </AnimatedBottomSheet>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 0,
  },
  scrollContainer: {
    paddingBottom: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  headerSpacer: {
    flex: 1,
  },
  closeButton: {
    padding: 4,
  },
  badgeContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  name: {
    fontSize: 48,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    color: '#2D1B4E',
    textAlign: 'center',
    marginBottom: 24,
  },
  proposeButton: {
    marginBottom: 16,
  },
  infoCards: {
    gap: 12,
  },
  declineNoteCard: {
    backgroundColor: '#FFF0F0',
  },
  infoCard: {
    borderRadius: 12,
    padding: 16,
  },
  infoLabel: {
    fontSize: 12,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 4,
  },
  infoValue: {
    fontSize: 16,
    fontFamily: Fonts?.sans,
    color: '#2D1B4E',
    lineHeight: 24,
  },
});

const swipeStyles = StyleSheet.create({
  noDataCard: {
    borderRadius: 16,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: 'center',
    marginBottom: 12,
  },
  noDataTitle: {
    fontSize: 16,
    fontFamily: Fonts?.sans,
    fontWeight: '700',
    color: '#2D1B4E',
    marginBottom: 6,
  },
  noDataText: {
    fontSize: 14,
    lineHeight: 20,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    textAlign: 'center',
  },
  genderToggle: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    marginBottom: 16,
  },
  genderPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: 14,
    gap: 5,
  },
  genderPillEmoji: {
    fontSize: 13,
  },
  genderPillText: {
    fontSize: 12,
    fontFamily: Fonts?.sans,
    fontWeight: '600',
  },
  headlineCard: {
    borderRadius: 16,
    padding: 16,
    paddingHorizontal: 20,
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: 16,
    marginBottom: 16,
  },
  rankSection: {
    alignItems: 'center',
    minWidth: 80,
  },
  rankSectionLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#A89BB5',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 2,
  },
  rankNumber: {
    fontSize: 36,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    color: '#2D1B4E',
    lineHeight: 40,
  },
  divider: {
    width: 1,
    alignSelf: 'center',
    height: 48,
    backgroundColor: '#E0D8E8',
  },
  tierSection: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    top: 2,
  },
  tierRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 4,
  },
  tierBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
  },
  tierDescription: {
    fontSize: 11,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    textAlign: 'center',
    lineHeight: 15,
    minHeight: 30,
  },
  tierLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  statRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  statTile: {
    flex: 1,
    borderRadius: 10,
    padding: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  statLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#A89BB5',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  statValue: {
    fontSize: 15,
    fontWeight: '700',
    color: '#2D1B4E',
    marginTop: 3,
  },
  statValueMuted: {
    fontSize: 12,
    fontWeight: '500',
    color: '#6B5B7B',
  },
  statValueEmpty: {
    fontSize: 14,
    fontFamily: Fonts?.sans,
    fontWeight: '600',
    color: '#A89BB5',
    marginTop: 3,
  },
});
