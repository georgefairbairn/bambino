import { useState, useCallback, useEffect, useRef, useMemo } from 'react';
import { View, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useMutation } from 'convex/react';
import { useRouter, useFocusEffect } from 'expo-router';
import * as Sentry from '@sentry/react-native';
import { trackEvent, Events } from '@/lib/analytics';
import { decodeConvexError } from '@/lib/convex-errors';
import { api } from '@/convex/_generated/api';
import { Doc, Id } from '@/convex/_generated/dataModel';
import type { QueueSource } from '@/convex/recommenderEval';
import { SwipeCard } from './swipe-card';
import { SwipeActionButtons, SWIPE_ACTION_BUTTONS_HEIGHT } from './swipe-action-buttons';
import { EmptyState } from './empty-state';
import { MatchToast } from '@/components/matches/match-toast';
import { FilterNudgeBanner } from './filter-nudge-banner';
import { ListenHintBanner } from './listen-hint-banner';
import { ErrorToast } from '@/components/ui/error-toast';
import { NameDetailModal } from '@/components/name-detail/name-detail-modal';
import { LoadingScreen } from '@/components/ui/loading-screen';
import { CARD_WIDTH, CARD_HEIGHT_FULL } from '@/constants/swipe';
import { useA11yPreferences } from '@/hooks/use-a11y-preferences';
import { usePushPrimingPrompt } from '@/contexts/push-priming-context';
import {
  queueMatchReview,
  useDeferredMatchReview,
  useReviewPrompt,
} from '@/hooks/use-review-prompt';
import { localDayKey } from '@/lib/local-day';
import { OutOfSwipes } from './out-of-swipes';
import { useLatestRef } from '@/hooks/use-latest-ref';
import { nameLabel } from '@/convex/nameSpelling';

interface SwipeCardStackProps {
  // Fired once per successfully-recorded swipe. Used by the filter-discovery
  // nudge to count consecutive rejects; the stack itself stays nudge-agnostic.
  onSwipeResult?: (type: 'like' | 'reject') => void;
  // Filter-discovery nudge banner. Controlled by the parent: shown on the
  // trigger swipe, removed on the next swipe.
  nudgeBannerVisible?: boolean;
  onNudgeBannerPress?: () => void;
  // No free swipes left today: the out-of-swipes screen takes the cards'
  // place (#921). undefined while that's still loading.
  outOfSwipes: boolean | undefined;
  onExplorePremium: () => void;
}

// One-time flag: the silent-mode listen hint is shown on the user's first-ever
// tap of the Listen button, then never again.
const LISTEN_HINT_SEEN_KEY = 'bambino_listen_hint_seen';

export function SwipeCardStack({
  onSwipeResult,
  nudgeBannerVisible = false,
  onNudgeBannerPress,
  outOfSwipes,
  onExplorePremium,
}: SwipeCardStackProps) {
  const router = useRouter();

  // Stable per mount. getSwipeQueue is reactive: every recordSelection
  // invalidates it, so it re-runs with the SAME seed and returns the same
  // ordered set minus the just-swiped name, sliding one more name in from
  // the limit:50 tail. That auto-tops-up the queue without ever changing
  // the query args — so serverQueue only goes `undefined` on the very first
  // load, never mid-session. (Rotating the seed would churn the args and
  // flash the loading state — don't.) Component remounts via the key in
  // explore/index when filters change, giving a fresh seed then.
  const [randomSeed] = useState(() => Math.random());

  const serverQueue = useQuery(api.selections.getSwipeQueue, {
    limit: 50,
    randomSeed,
  });

  // Mutations. The optimistic update bumps getSelectionStats immediately so
  // the liked/rejected count in the header ticks up in lockstep with the
  // card flying away, instead of trailing the server round-trip. Convex
  // rolls this back automatically if the mutation fails.
  //
  // Safe to assume a +1 here: the swipe queue only ever surfaces names the
  // user hasn't acted on (getSwipeQueue excludes swiped names), so every
  // recordSelection from this screen is a brand-new selection.
  const recordSelection = useMutation(api.selections.recordSelection).withOptimisticUpdate(
    (localStore, args) => {
      const stats = localStore.getQuery(api.selections.getSelectionStats, {});
      if (!stats) return;
      if (args.selectionType === 'like') {
        localStore.setQuery(
          api.selections.getSelectionStats,
          {},
          { ...stats, liked: stats.liked + 1, total: stats.total + 1 },
        );
      } else if (args.selectionType === 'reject') {
        localStore.setQuery(
          api.selections.getSelectionStats,
          {},
          { ...stats, rejected: stats.rejected + 1, total: stats.total + 1 },
        );
      }
    },
  );

  // Reactive like count → drives the one-off App Store review ask at 25 likes
  // (LIKE_THRESHOLD in use-review-prompt; matches ask in a later session, see
  // useDeferredMatchReview). The optimistic update above bumps this in
  // lockstep with the swipe, so it fires right as the 25th like lands.
  const selectionStats = useQuery(api.selections.getSelectionStats);
  useReviewPrompt(selectionStats?.liked);
  // A match from an earlier session → App Store rating ask now (paced).
  useDeferredMatchReview();

  // Local state for optimistic updates
  const [localQueue, setLocalQueue] = useState<Doc<'names'>[]>([]);
  const localQueueRef = useLatestRef(localQueue);
  // Mirror serverQueue into a ref so the focus effect can read it without
  // taking it as a dependency (which would re-run the effect on every
  // swipe and create a seed-rotation feedback loop).
  const serverQueueRef = useLatestRef(serverQueue);
  // Track which name IDs are already in localQueue so the reactive query's
  // re-runs (which return overlapping results) only append genuinely new
  // names rather than duplicating what's already shown.
  const seenNameIdsRef = useRef<Set<string>>(new Set());

  const [showMatchToast, setShowMatchToast] = useState(false);
  const [matchToastName, setMatchToastName] = useState<string | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showErrorToast, setShowErrorToast] = useState(false);
  const [errorToastMessage, setErrorToastMessage] = useState("That swipe didn't save. Try again.");
  const [hintEligible, setHintEligible] = useState(true);
  const [showListenHint, setShowListenHint] = useState(false);

  const promptForPush = usePushPrimingPrompt();

  // Show the silent-mode hint once, the first time the user taps Listen.
  const handleListenPress = useCallback(async () => {
    try {
      if (await AsyncStorage.getItem(LISTEN_HINT_SEEN_KEY)) return;
      setShowListenHint(true);
      await AsyncStorage.setItem(LISTEN_HINT_SEEN_KEY, 'true');
    } catch {
      // Non-fatal: if storage is unavailable, just skip the hint.
    }
  }, []);
  const { needsButtons, reduceMotion } = useA11yPreferences();

  // Prefetch popularity summaries for the top TWO cards (#174). Querying the
  // next card's summary now means it's already cached by the time the user
  // swipes and it becomes top — no flash of an empty sparkline tile.
  const topName = localQueue[0];
  const nextName = localQueue[1];

  // #291: when did the current top card reach the top? Keyed on the id
  // string (a primitive) and writing only a ref, so it can't feed back into
  // the queue query or re-render anything.
  const topNameId = topName?._id;
  const shownAtRef = useRef<{ id: string; at: number } | null>(null);
  useEffect(() => {
    shownAtRef.current = topNameId ? { id: topNameId, at: Date.now() } : null;
  }, [topNameId]);
  const topSummary = useQuery(
    api.popularity.getNamePopularitySummary,
    topName ? { name: topName.name, gender: topName.gender } : 'skip',
  );
  const nextSummary = useQuery(
    api.popularity.getNamePopularitySummary,
    nextName ? { name: nextName.name, gender: nextName.gender } : 'skip',
  );

  // Optimistic match detection: which of the rendered top cards has the
  // partner ALREADY liked? A right swipe on one of those is a guaranteed
  // match, so the banner can show instantly instead of waiting for the
  // recordSelection round-trip. Reactive + bounded to the two rendered cards.
  const renderedNameIds = useMemo(
    () => [topName?._id, nextName?._id].filter((id): id is Id<'names'> => !!id),
    [topName?._id, nextName?._id],
  );
  const partnerLikedIds = useQuery(
    api.selections.getPartnerLikedNames,
    renderedNameIds.length > 0 ? { nameIds: renderedNameIds } : 'skip',
  );
  const partnerLikedSet = useMemo(() => new Set(partnerLikedIds ?? []), [partnerLikedIds]);
  const partnerLikedSetRef = useLatestRef(partnerLikedSet);

  // Append newly-eligible names from the reactive query to localQueue. The
  // query re-runs on every swipe (and whenever selections change), returning
  // the current eligible set minus already-seen names; we append only the
  // genuinely-new ones, preserving the references of cards already on screen
  // so the swipe animation never re-renders mid-gesture.
  useEffect(() => {
    if (!serverQueue) return;
    const fresh = serverQueue.filter((name) => !seenNameIdsRef.current.has(name._id));
    if (fresh.length === 0) return;
    fresh.forEach((name) => seenNameIdsRef.current.add(name._id));
    setLocalQueue((prev) => [...prev, ...fresh]);
  }, [serverQueue]);

  // When the user returns to the swipe screen after the queue emptied (e.g.
  // they exhausted a filter, then went to History and un-liked/deleted some
  // names so they're swipe-eligible again), clear the seen-set so the
  // reactive query's restored names get appended. The query already
  // re-includes them — we just need to stop filtering them as "seen".
  // Only fires when the queue is empty, so returning mid-stack preserves
  // the user's position.
  //
  // Empty dep array is deliberate: run once per focus transition, reading
  // current state via refs. Depending on serverQueue would re-fire on every
  // swipe.
  useFocusEffect(
    useCallback(() => {
      if (localQueueRef.current.length === 0 && serverQueueRef.current !== undefined) {
        seenNameIdsRef.current.clear();
        // Re-append whatever the current query already holds (its names were
        // being filtered out as "seen" until we cleared the set above).
        const current = serverQueueRef.current;
        if (current.length > 0) {
          current.forEach((name) => seenNameIdsRef.current.add(name._id));
          setLocalQueue(current);
        }
      }
    }, [localQueueRef, serverQueueRef]),
  );

  // Handle recording a selection — uses ref to avoid recreating on every queue change
  const handleSelection = useCallback(
    async (selectionType: 'like' | 'reject') => {
      const queue = localQueueRef.current;
      if (queue.length === 0) return;

      const currentName = queue[0];
      if (!currentName) return;

      // #615: which part of the smarter queue the card came from (ranked,
      // explore or partner), for the like-rate and match readouts. Older
      // backends send no source.
      const source = (currentName as { queueSource?: QueueSource }).queueSource;
      // #291: how long this card sat on top before the swipe. The server
      // drops values over MAX_DECISION_MS (app backgrounded, phone down).
      const shown = shownAtRef.current;
      const decisionMs = shown && shown.id === currentName._id ? Date.now() - shown.at : undefined;

      // Optimistic match: if the partner already liked this name, a right
      // swipe is a guaranteed match — surface the banner immediately instead
      // of waiting for the recordSelection round-trip. The server still runs
      // below to persist the like + create the match row; we reconcile if it
      // disagrees (rare: partner un-liked in the window, or swipe rejected).
      const optimisticMatch =
        selectionType === 'like' && partnerLikedSetRef.current.has(currentName._id);
      if (optimisticMatch) {
        setMatchToastName(nameLabel(currentName));
        setShowMatchToast(true);
        trackEvent(Events.MATCH_FOUND, source ? { source } : undefined);
        void queueMatchReview();
      }

      // Optimistic update - remove from queue
      setLocalQueue((prev) => prev.slice(1));

      // Record to backend
      try {
        const result = await recordSelection({
          nameId: currentName._id,
          selectionType,
          dayKey: localDayKey(),
          ...(decisionMs !== undefined ? { decisionMs } : {}),
          ...(source ? { queueSource: source } : {}),
        });

        trackEvent(Events.NAME_SWIPED, { direction: selectionType, ...(source ? { source } : {}) });
        onSwipeResult?.(selectionType);

        // Check if we got a match
        if (result.match && result.match.name) {
          // Server confirmed it — surface now only if the optimistic check
          // didn't already (e.g. the prediction query hadn't caught up).
          if (!optimisticMatch) {
            const matchName = result.match.name as Doc<'names'>;
            setMatchToastName(nameLabel(matchName));
            setShowMatchToast(true);
            trackEvent(Events.MATCH_FOUND, source ? { source } : undefined);
            void queueMatchReview();
          }
        } else if (optimisticMatch) {
          // Predicted a match but the server disagreed — retract the banner.
          setShowMatchToast(false);
        }
      } catch (error: unknown) {
        // Roll back the optimistic removal so the card returns to the queue.
        setLocalQueue((prev) => [currentName, ...prev]);
        if (optimisticMatch) setShowMatchToast(false);
        const { code, message } = decodeConvexError(error, "That swipe didn't save. Try again.");
        // Out of today's free swipes (#394): expected, not an error. It takes
        // a swipe made before the last one was saved; the out-of-swipes screen
        // covers the returned card.
        if (code === 'DAILY_SWIPE_LIMIT') return;
        Sentry.captureException(error);
        setErrorToastMessage(message);
        setShowErrorToast(true);
      }
    },
    [recordSelection, onSwipeResult, localQueueRef, partnerLikedSetRef],
  );

  // Check for empty state
  const isEmpty = localQueue.length === 0 && serverQueue !== undefined;

  if (isEmpty && !outOfSwipes) {
    return <EmptyState onOpenFilters={() => router.push('/(tabs)/explore/filters')} />;
  }

  // Loading state — full-screen Bambino loader while the first queue fetch
  // resolves (matches the loader shown elsewhere on initial data loads).
  if (serverQueue === undefined || outOfSwipes === undefined) {
    return <LoadingScreen isLoading />;
  }

  return (
    <View style={styles.container}>
      {/* Card stack */}
      <View style={styles.cardContainer}>
        {outOfSwipes ? <OutOfSwipes onExplorePremium={onExplorePremium} /> : null}
        {(outOfSwipes ? [] : localQueue).slice(0, 2).map((name, index) => (
          <SwipeCard
            key={name._id}
            name={name}
            isTop={index === 0}
            showSwipeHint={hintEligible && !needsButtons}
            swipeEnabled={!showDetailModal && !needsButtons}
            detailOpen={showDetailModal}
            cardHeight={needsButtons ? CARD_HEIGHT_FULL - SWIPE_ACTION_BUTTONS_HEIGHT : undefined}
            popularitySummary={index === 0 ? topSummary : nextSummary}
            onSwipeHintShown={() => setHintEligible(false)}
            onSwipeHintReset={() => setHintEligible(true)}
            onSwipeLeft={() => handleSelection('reject')}
            onSwipeRight={() => handleSelection('like')}
            onDetailPress={() => setShowDetailModal(true)}
            onListenPress={index === 0 ? handleListenPress : undefined}
          />
        ))}
      </View>

      {/* Accessibility-only Pass/Like buttons — pan gesture conflicts with
          VoiceOver, and Reduce Motion users may also prefer explicit taps (#162). */}
      {needsButtons && !outOfSwipes && (
        <SwipeActionButtons
          onLike={() => handleSelection('like')}
          onNope={() => handleSelection('reject')}
          disabled={localQueue.length === 0}
          reduceMotion={reduceMotion}
        />
      )}

      {/* Filter-discovery nudge banner (same drop-down family as MatchToast) */}
      <FilterNudgeBanner
        visible={nudgeBannerVisible && !outOfSwipes}
        onPress={onNudgeBannerPress ?? (() => {})}
      />

      {/* One-time silent-mode hint on first Listen tap (same drop-down family) */}
      <ListenHintBanner visible={showListenHint} onDismiss={() => setShowListenHint(false)} />

      {/* Subsequent match toast */}
      <MatchToast
        visible={showMatchToast}
        name={matchToastName ?? ''}
        onPress={() => {
          setShowMatchToast(false);
          setMatchToastName(null);
          router.push('/matches' as const);
        }}
        onDismiss={async () => {
          setShowMatchToast(false);
          setMatchToastName(null);
          // After a fresh match auto-dismisses, this is the moment iOS push
          // notifications become valuable — ask now while the user is engaged.
          await promptForPush('match');
        }}
      />

      {/* Swipe error toast */}
      <ErrorToast
        visible={showErrorToast}
        message={errorToastMessage}
        onDismiss={() => setShowErrorToast(false)}
      />

      {/* Name detail modal — opened by tapping popularity row */}
      <NameDetailModal
        visible={showDetailModal}
        name={localQueue[0] ?? null}
        context="swipe"
        onClose={() => setShowDetailModal(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    paddingBottom: 85, // Account for absolutely-positioned tab bar
  },
  cardContainer: {
    flex: 1,
    width: CARD_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
