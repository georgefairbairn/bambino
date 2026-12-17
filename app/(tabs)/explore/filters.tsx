import { useState, useEffect, useRef, useCallback } from 'react';
import { View, Text, StyleSheet, Pressable, ScrollView, Alert } from 'react-native';
import * as Sentry from '@sentry/react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery, useMutation } from 'convex/react';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/convex/_generated/api';
import { GenderFilterSelector } from '@/components/search/gender-filter-selector';
import { OriginToggleList } from '@/components/search/origin-toggle-list';
import { CategoryToggleList } from '@/components/search/category-toggle-list';
import { PopularityCountrySection } from '@/components/country/popularity-country-section';
import { GradientBackground } from '@/components/ui/gradient-background';
import { SlotCounter } from '@/components/ui/slot-counter';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { Events, trackEvent } from '@/lib/analytics';
import { useLatestRef } from '@/hooks/use-latest-ref';
import { useLastDefined } from '@/hooks/use-last-defined';

type GenderFilter = 'boy' | 'girl' | 'both';

export default function Filters() {
  const router = useRouter();
  const { colors } = useTheme();
  const user = useQuery(api.users.getCurrentUser);
  const updateFilters = useMutation(api.users.updateFilters);
  const markFiltersOpened = useMutation(api.users.markFiltersOpened);

  // First visit to this screen → show the explanatory banner. Capture the
  // decision once, BEFORE markFiltersOpened flips the flag, so a re-read of
  // `user` doesn't make the banner vanish on mount.
  // null = not decided yet (user still loading).
  const [showBanner, setShowBanner] = useState<boolean | null>(null);
  if (showBanner === null && user) setShowBanner(user.hasOpenedFilters !== true);
  const markedOpened = useRef(false);
  useEffect(() => {
    if (markedOpened.current || !user) return;
    markedOpened.current = true;
    void markFiltersOpened();
  }, [user, markFiltersOpened]);

  const [genderFilter, setGenderFilter] = useState<GenderFilter>('both');
  // null = all origins, [] = none, [...] = specific
  const [originFilter, setOriginFilter] = useState<string[] | null>(null);
  // null = all categories, [...] = specific
  const [categoryFilter, setCategoryFilter] = useState<string[] | null>(null);
  // Load saved filters from DB exactly once (not on every user query update)
  const loaded = useRef(false);
  useEffect(() => {
    if (loaded.current || !user) return;
    loaded.current = true;
    setGenderFilter((user.genderFilter as GenderFilter) ?? 'both');
    // Empty arrays mean "all"; the *None flags mark "nothing selected" (#422).
    setOriginFilter(user.originNone ? [] : user.originFilter?.length ? user.originFilter : null);
    setCategoryFilter(
      user.categoryNone ? [] : user.categoryFilter?.length ? user.categoryFilter : null,
    );
  }, [user]);

  // Refs track latest state so saveFilters can read current values
  const genderRef = useLatestRef(genderFilter);
  const originRef = useLatestRef(originFilter);
  const categoryRef = useLatestRef(categoryFilter);

  // Save explicitly — called by interaction handlers, never by effects
  const saveFilters = useCallback(
    async (gender: GenderFilter, origin: string[] | null, category: string[] | null) => {
      try {
        await updateFilters({
          genderFilter: gender,
          originFilter: origin ?? [],
          categoryFilter: category ?? [],
          originNone: origin !== null && origin.length === 0,
          categoryNone: category !== null && category.length === 0,
        });
        trackEvent(Events.FILTERS_CHANGED, {
          gender_filter: gender,
          origin_count: origin?.length ?? 0,
          all_origins: origin === null,
          category_count: category?.length ?? 0,
          all_categories: category === null,
        });
      } catch (error) {
        Sentry.captureException(error);
        Alert.alert("Couldn't save your filters", 'Check your connection and try again.');
      }
    },
    [updateFilters],
  );

  // Debounce the mutation so rapidly toggling N origins is ~1 write, not N
  // (#190). Local state still updates immediately, so the live name count below
  // stays instant — only the persisted write is coalesced.
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queueSave = useCallback(
    (gender: GenderFilter, origin: string[] | null, category: string[] | null) => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        saveTimerRef.current = null;
        saveFilters(gender, origin, category);
      }, 400);
    },
    [saveFilters],
  );

  // Flush a pending save when leaving the screen so a quick exit (back button)
  // doesn't drop the last change. The cleanup reads the refs' latest values on
  // purpose (they hold state, not DOM nodes), hence the disable below.
  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
        // eslint-disable-next-line react-hooks/exhaustive-deps
        saveFilters(genderRef.current, originRef.current, categoryRef.current);
      }
    };
  }, [saveFilters, genderRef, originRef, categoryRef]);

  const handleGenderChange = useCallback(
    (value: GenderFilter) => {
      setGenderFilter(value);
      queueSave(value, originRef.current, categoryRef.current);
    },
    [queueSave, originRef, categoryRef],
  );

  const handleOriginChange = useCallback(
    (value: string[] | null) => {
      setOriginFilter(value);
      queueSave(genderRef.current, value, categoryRef.current);
    },
    [queueSave, genderRef, categoryRef],
  );

  const handleCategoryChange = useCallback(
    (value: string[] | null) => {
      setCategoryFilter(value);
      queueSave(genderRef.current, originRef.current, value);
    },
    [queueSave, genderRef, originRef],
  );

  // Live names count based on current filter state
  // null → omit originFilter (all origins), array → pass it
  const nameCount = useQuery(api.names.getFilteredNameCount, {
    genderFilter,
    ...(originFilter !== null ? { originFilter } : {}),
    ...(categoryFilter !== null ? { categoryFilter } : {}),
  });

  // Keep previous count alive during query transitions so SlotCounter
  // never unmounts (which would reset its animation refs)
  const displayCount = useLastDefined(nameCount);

  // Counter sublabel — "no filters" only when nothing narrows the list:
  // gender Both, all origins (null), and all categories (null).
  const hasActiveFilter =
    genderFilter !== 'both' || originFilter !== null || categoryFilter !== null;
  const counterSub = hasActiveFilter ? 'Filters applied' : 'No filters applied';

  return (
    <GradientBackground>
      <SafeAreaView style={styles.flexContainer} edges={['top']}>
        {/* Header */}
        <View style={styles.header}>
          <Pressable
            style={[styles.backButton, { shadowColor: colors.secondary }]}
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Back"
            testID="filters-back"
          >
            <Ionicons name="arrow-back" size={24} color="#2D1B4E" />
          </Pressable>
          <Text style={styles.title}>Filters</Text>
          <View style={styles.spacer} />
        </View>

        {/* Pinned names counter — stays visible while the filters scroll below */}
        <View style={styles.pinnedCounter}>
          <View
            style={[
              styles.counterCard,
              {
                backgroundColor: colors.surfaceSubtle,
                borderColor: colors.border,
                shadowColor: colors.secondary,
              },
            ]}
          >
            <View>
              <Text style={styles.counterLabel}>Names available</Text>
              <Text style={styles.counterSub}>{counterSub}</Text>
            </View>
            {displayCount !== undefined ? (
              <SlotCounter
                value={displayCount}
                fontSize={28}
                textStyle={[styles.counterNum, { color: colors.primary }]}
              />
            ) : (
              <Text style={[styles.counterNum, { color: colors.primary }]}>—</Text>
            )}
          </View>
        </View>

        {/* Scrollable content */}
        <ScrollView style={styles.scrollView} contentContainerStyle={styles.scrollContent}>
          {/* First-visit explainer banner */}
          {showBanner && (
            <View
              style={[
                styles.banner,
                {
                  backgroundColor: colors.surfaceSubtle,
                  borderColor: colors.border,
                  shadowColor: colors.secondary,
                },
              ]}
            >
              <Text style={styles.bannerText}>Narrow the names by gender, origin or style.</Text>
              <Pressable
                onPress={() => setShowBanner(false)}
                accessibilityLabel="Dismiss"
                accessibilityRole="button"
                hitSlop={8}
              >
                <Ionicons name="close" size={18} color="#6B5B7B" />
              </Pressable>
            </View>
          )}

          {/* Gender filter */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Gender</Text>
            <GenderFilterSelector value={genderFilter} onChange={handleGenderChange} />
          </View>

          {/* Category filter — toggle list renders its own section title */}
          <CategoryToggleList value={categoryFilter} onChange={handleCategoryChange} />

          {/* Origin filter — toggle list handles its own section title */}
          <OriginToggleList
            value={originFilter}
            onChange={handleOriginChange}
            genderFilter={genderFilter}
          />

          {/* #449: country for popularity data, at the bottom since it's set automatically */}
          <PopularityCountrySection />
        </ScrollView>
      </SafeAreaView>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  flexContainer: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  title: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 20,
    color: '#2D1B4E',
  },
  spacer: {
    width: 40,
  },
  pinnedCounter: {
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 16,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 100,
    gap: 28,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    shadowOpacity: 0.07,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  bannerText: {
    flex: 1,
    fontSize: 13,
    fontFamily: Fonts?.sans,
    color: '#2D1B4E',
    lineHeight: 18,
  },
  counterCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    shadowOpacity: 0.07,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  counterLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#2D1B4E',
  },
  counterSub: {
    fontSize: 11,
    color: '#6B5B7B',
    marginTop: 2,
  },
  counterNum: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    fontSize: 28,
  },
  section: {
    gap: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    color: '#2D1B4E',
  },
});
