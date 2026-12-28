import { useCallback, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useFocusEffect } from 'expo-router';
import { useQuery } from 'convex/react';
import { trackScreen, trackEvent, Events } from '@/lib/analytics';
import { api } from '@/convex/_generated/api';
import { useOutOfSwipes } from '@/hooks/use-out-of-swipes';
import { useFilterNudge } from '@/hooks/use-filter-nudge';
import { SwipeCardStack } from '@/components/swipe/swipe-card-stack';
import { InviteNudge } from '@/components/partner/invite-nudge';
import type { SavedSwipe } from '@/lib/invite-nudge';
import { ResetPill } from '@/components/swipe/reset-pill';
import { Paywall } from '@/components/paywall';
import { ExploreHeader } from '@/components/swipe/explore-header';
import { ErrorBoundary } from '@/components/error-boundary';
import { GradientBackground } from '@/components/ui/gradient-background';
import { LoadingScreen } from '@/components/ui/loading-screen';

export default function ExploreView() {
  const router = useRouter();
  const user = useQuery(api.users.getCurrentUser);
  const stats = useQuery(api.selections.getSelectionStats);

  useFocusEffect(
    useCallback(() => {
      trackScreen('Explore');
    }, []),
  );

  // Remount the swipe stack only when the FILTERS change — gender/origin/category
  // and the popularity country are the inputs to getSwipeQueue's result set, so
  // a fresh seed/queue is only warranted then. The stack keeps the cards it has
  // already drawn, so without the country in the key a switch to the UK left
  // those cards showing their US rank beside an empty UK trend. Deliberately excludes user.updatedAt: it's bumped by
  // every unrelated user-row write (push-token registration on tab mount,
  // onboarding completion, name confirmation, createOrUpdateUser), each of
  // which would otherwise remount the stack mid-session and flash the loading
  // screen — cards -> loading -> cards.
  const swipeQueueKey = useMemo(() => {
    if (!user) return '';
    const originKey = (user.originFilter ?? []).sort().join(',');
    const categoryKey = (user.categoryFilter ?? []).sort().join(',');
    // The *None flags (#422) change the result set without changing the arrays.
    const noneKey = `${user.originNone ? 1 : 0}${user.categoryNone ? 1 : 0}`;
    const countryKey = user.popularityCountry ?? 'us';
    return `${user.genderFilter ?? 'both'}-${originKey}-${categoryKey}-${noneKey}-${countryKey}`;
  }, [user]);

  const activeFilterCount = useMemo(() => {
    if (!user) return 0;
    let count = 0;
    if (user.genderFilter && user.genderFilter !== 'both') count += 1;
    if (user.originFilter) count += user.originFilter.length;
    if (user.categoryFilter) count += user.categoryFilter.length;
    if (user.originNone) count += 1;
    if (user.categoryNone) count += 1;
    return count;
  }, [user]);

  const { bannerVisible, pulseActive, registerSwipe, onFilterPressed } = useFilterNudge({
    hasOpenedFilters: user?.hasOpenedFilters,
    filterNudgeShown: user?.filterNudgeShown,
  });

  const outOfSwipes = useOutOfSwipes();
  const [showPaywall, setShowPaywall] = useState(false);

  const [lastSwipe, setLastSwipe] = useState<SavedSwipe | null>(null);
  const handleSwipeSaved = useCallback(
    (type: SavedSwipe['type']) => {
      registerSwipe(type);
      setLastSwipe({ type });
    },
    [registerSwipe],
  );

  const handleFilterPress = useCallback(() => {
    if (pulseActive || bannerVisible) {
      trackEvent(Events.FILTER_NUDGE_TAPPED);
    }
    onFilterPressed();
    router.push('/(tabs)/explore/filters');
  }, [pulseActive, bannerVisible, onFilterPressed, router]);

  // The tabs-layout gate (app/(tabs)/_layout.tsx) already holds the loader
  // until getCurrentUser resolves, so `user` is a cached Doc by the time this
  // screen mounts — no graceful-loading dance needed. Keep a cheap guard for
  // the edge where the row briefly goes null (e.g. account deletion).
  if (!user) {
    return <LoadingScreen isLoading />;
  }

  return (
    // No entrance fade: this screen mounts straight out of the full-screen
    // loader (same gradient), so fading it in re-flashes the background.
    <GradientBackground animateEntrance={false}>
      <SafeAreaView style={styles.flexContainer} edges={['top']}>
        <ExploreHeader
          liked={stats?.liked ?? 0}
          activeFilterCount={activeFilterCount}
          pulseActive={pulseActive}
          onFilterPress={handleFilterPress}
        />
        <ErrorBoundary>
          <SwipeCardStack
            key={swipeQueueKey}
            onSwipeResult={handleSwipeSaved}
            nudgeBannerVisible={bannerVisible}
            onNudgeBannerPress={handleFilterPress}
            outOfSwipes={outOfSwipes}
            onExplorePremium={() => setShowPaywall(true)}
          />
        </ErrorBoundary>
        {/* One-time partner invite. Held back while the filter banner is up so
            the two never stack. Not for the Filters pill's pulse: that lasts
            all session for people who ignore it, who'd then never see this.
            The out-of-swipes screen already shows their code. */}
        <InviteNudge lastSwipe={lastSwipe} suppressed={bannerVisible || outOfSwipes !== false} />
        {/* Here rather than on the out-of-swipes screen, which goes away the
            moment Premium starts and would take the confirmation with it. */}
        <Paywall
          visible={showPaywall}
          trigger="swipe_allowance"
          notNow
          top={
            <View style={styles.paywallPill}>
              <ResetPill />
            </View>
          }
          onClose={() => setShowPaywall(false)}
        />
      </SafeAreaView>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  paywallPill: {
    marginTop: 8,
  },
  flexContainer: {
    flex: 1,
  },
});
