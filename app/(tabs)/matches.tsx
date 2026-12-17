import { useState, useCallback, useRef, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, Pressable, Share, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { useQuery, useMutation } from 'convex/react';
import { Ionicons } from '@expo/vector-icons';
import * as Sentry from '@sentry/react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { api } from '@/convex/_generated/api';
import { BUTTON_TEXT, Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { usePushPrimingPrompt } from '@/contexts/push-priming-context';
import { Events, trackEvent, trackScreen } from '@/lib/analytics';
import { LockedMatchRows } from '@/components/matches/locked-match-rows';
import { PartnerLinkModal } from '@/components/partner/partner-link-modal';
import { ShareCodeDisplay } from '@/components/partner/share-code-display';
import { buildChosenNameShare, buildInviteMessage, shareCardUrl } from '@/constants/links';
import { rememberAwaitedProposal, takeAwaitedProposal } from '@/lib/awaited-proposal';
import { alertMatchMutationError } from '@/components/matches/match-error-alert';
import { Paywall } from '@/components/paywall';
import {
  MatchCard,
  MatchesHeader,
  ProposalBanner,
  DeclinedNoteBanner,
  ProposeSheet,
  ProposalConflictSheet,
  DeclineSheet,
  CelebrationModal,
} from '@/components/matches';
import { ReportMessageSheet } from '@/components/matches/report-message-sheet';
import { SearchInput } from '@/components/dashboard/search-input';
import { NameDetailModal } from '@/components/name-detail/name-detail-modal';
import { GradientBackground } from '@/components/ui/gradient-background';
import { GradientButton } from '@/components/ui/gradient-button';
import { MatchAnimation } from '@/components/ui/match-animation';
import { LoadingScreen, useGracefulLoading } from '@/components/ui/loading-screen';
import { LoadingIndicator } from '@/components/ui/loading-indicator';
import { ErrorToast } from '@/components/ui/error-toast';
import { Id } from '@/convex/_generated/dataModel';
import type { FunctionReturnType } from 'convex/server';
import * as Haptics from 'expo-haptics';

import type { MatchSortOption } from '@/components/matches/matches-header';
import { nameLabel } from '@/convex/nameSpelling';

// Inferred from the server so the client can't silently drift from the actual
// getMatches return shape (#179). Adding/removing/renaming a field there now
// fails tsc at the consumer sites instead of being hidden behind a cast.
type MatchWithName = FunctionReturnType<typeof api.matches.getMatches>[number];

export default function Matches() {
  const { colors } = useTheme();
  const router = useRouter();
  const [sortBy, setSortBy] = useState<MatchSortOption>('newest');
  const [searchInput, setSearchInput] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [selectedMatch, setSelectedMatch] = useState<MatchWithName | null>(null);
  const [showPaywall, setShowPaywall] = useState(false);
  const [proposeTarget, setProposeTarget] = useState<MatchWithName | null>(null);
  const [proposalConflict, setProposalConflict] = useState<{
    matchId: Id<'matches'>;
    message: string | undefined;
    partnerProposalName: string;
  } | null>(null);
  const [showDeclineSheet, setShowDeclineSheet] = useState(false);
  const [reportMatchId, setReportMatchId] = useState<Id<'matches'> | null>(null);
  const [showCelebration, setShowCelebration] = useState(false);
  const [celebrationName, setCelebrationName] = useState('');
  const [showUnlinkToast, setShowUnlinkToast] = useState(false);

  // Track initial mount so header animations only play once
  const hasAnimated = useRef(false);
  useEffect(() => {
    hasAnimated.current = true;
  }, []);

  // Reset state when returning to this tab
  const [focusCount, setFocusCount] = useState(0);
  // Guard: fire MATCH_WALL_SHOWN at most once per screen visit.
  const matchWallShownRef = useRef(false);

  useFocusEffect(
    useCallback(() => {
      trackScreen('Matches');
      setSearchInput('');
      setSubmittedSearch('');
      setFocusCount((c) => c + 1);
      matchWallShownRef.current = false;
    }, []),
  );

  const handleSearchSubmit = () => {
    setSubmittedSearch(searchInput);
  };

  const handleSearchClear = () => {
    setSubmittedSearch('');
  };

  const partnerInfo = useQuery(api.partners.getPartnerInfo);
  const promptForPush = usePushPrimingPrompt();
  const hasPartner = partnerInfo?.partner !== null && partnerInfo?.partner !== undefined;

  const matchAccess = useQuery(api.matches.getMatchAccess);
  // Proposing is premium (server-enforced in matches.proposeName). Treat an
  // unresolved query as premium so the button never flickers into a paywall
  // prompt for someone who has actually paid.
  const isPremium = matchAccess?.isPremium !== false;
  const [showPartnerModal, setShowPartnerModal] = useState(false);

  // Shares directly rather than routing to Settings: the button says "Share
  // Your Code", so it should share. Sending the user to another tab to find a
  // second button with the same label costs a tap on the app's weakest funnel.
  const handleShareCode = useCallback(async () => {
    if (!partnerInfo?.shareCode) return;
    try {
      const result = await Share.share({ message: buildInviteMessage(partnerInfo.shareCode) });
      trackEvent(Events.PARTNER_CODE_SHARED, { source: 'matches_empty' });
      if (result.action === Share.sharedAction) await promptForPush('invite');
    } catch (error) {
      Sentry.captureException(error);
    }
  }, [partnerInfo?.shareCode, promptForPush]);

  // Fire MATCH_WALL_SHOWN once per screen visit when locked rows first appear.
  useEffect(() => {
    const locked = matchAccess?.locked;
    if (locked && locked > 0 && !matchWallShownRef.current) {
      matchWallShownRef.current = true;
      trackEvent(Events.MATCH_WALL_SHOWN, { locked_count: locked });
    }
  }, [matchAccess?.locked]);

  const matches = useQuery(api.matches.getMatches, {
    sortBy,
    search: submittedSearch || undefined,
  });
  const chosenName = useQuery(api.matches.getChosenName);
  const currentUser = useQuery(api.users.getCurrentUser);
  // Names swiped, for the chosen-name share card ("Out of 1,240 names...").
  const swipeCount = (currentUser?.likedCount ?? 0) + (currentUser?.rejectedCount ?? 0);
  const pendingProposal = useQuery(api.matches.getPendingProposal);
  const declinedNote = useQuery(api.matches.getLatestDeclinedProposal);

  // Close the report sheet if the proposal it targets disappears (partner
  // withdrew/accepted, or unlinked) so it can't act on a stale match. (#185)
  useEffect(() => {
    if (!pendingProposal) setReportMatchId(null);
  }, [pendingProposal]);

  // Tear down any partnership-bound modal if the partner unlinks mid-session
  // (#181). Their unlink propagates via the getPartnerInfo subscription; the
  // screen re-renders to the empty state, but an open sheet would otherwise
  // stay mounted with stale data — and acting on it would fail server-side
  // (#159). Detect partner -> null, dismiss the sheets, and toast once.
  const previousPartnerIdRef = useRef(partnerInfo?.partner?._id);
  useEffect(() => {
    const currentPartnerId = partnerInfo?.partner?._id;
    const previousPartnerId = previousPartnerIdRef.current;
    if (previousPartnerId && !currentPartnerId) {
      setProposeTarget(null);
      setSelectedMatch(null);
      setShowDeclineSheet(false);
      setProposalConflict(null);
      setReportMatchId(null);
      setShowUnlinkToast(true);
    }
    previousPartnerIdRef.current = currentPartnerId;
  }, [partnerInfo?.partner?._id]);

  const proposeNameMutation = useMutation(api.matches.proposeName);
  const respondToProposalMutation = useMutation(api.matches.respondToProposal);
  const withdrawProposalMutation = useMutation(api.matches.withdrawProposal);
  const clearChosenNameMutation = useMutation(api.matches.clearChosenName);
  const dismissDeclinedNoteMutation = useMutation(api.matches.dismissDeclinedNote);

  // Remember the proposal I'm waiting on, so its acceptance is celebrated even
  // if it happens while the app is closed.
  const myPendingId = pendingProposal?.isCurrentUserProposer ? pendingProposal._id : null;
  useEffect(() => {
    if (myPendingId) rememberAwaitedProposal(myPendingId);
  }, [myPendingId]);

  // Task 13: Trigger celebration for proposer when partner accepts
  const chosenId = chosenName?._id;
  const chosenLabel = chosenName?.name ? nameLabel(chosenName.name) : undefined;
  const iProposedChosen =
    !!chosenName &&
    chosenName.proposalStatus === 'accepted' &&
    chosenName.proposedBy === currentUser?._id;
  useEffect(() => {
    if (!chosenId || !chosenLabel || !iProposedChosen) return;
    takeAwaitedProposal(chosenId).then((awaited) => {
      if (!awaited) return;
      setCelebrationName(chosenLabel);
      setShowCelebration(true);
    });
  }, [chosenId, chosenLabel, iProposedChosen]);

  const submitProposal = useCallback(
    async (matchId: Id<'matches'>, message: string | undefined, force: boolean) => {
      try {
        const result = await proposeNameMutation({ matchId, message, force });
        if (result && 'error' in result && result.error === 'PARTNER_HAS_PENDING_PROPOSAL') {
          // Surface the conflict via a bottom sheet (#169). Stash matchId
          // and message so the "Send mine" button can re-call with force.
          setProposeTarget(null);
          setProposalConflict({
            matchId,
            message,
            partnerProposalName: result.partnerProposalName,
          });
          return;
        }
        trackEvent(Events.PROPOSAL_SENT);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        setProposeTarget(null);
        setProposalConflict(null);
      } catch (error) {
        alertMatchMutationError(error, "Couldn't send your proposal. Try again.");
      }
    },
    [proposeNameMutation],
  );

  const handlePropose = useCallback(
    async (message?: string) => {
      if (!proposeTarget) return;
      await submitProposal(proposeTarget._id, message, false);
    },
    [proposeTarget, submitProposal],
  );

  const handleAcceptProposal = useCallback(async () => {
    if (!pendingProposal) return;
    // Accepting is Premium, like proposing (#686). Premium is shared by a
    // couple, so this only catches proposals made before 1.5.0.
    if (!isPremium) {
      setShowPaywall(true);
      return;
    }
    try {
      await respondToProposalMutation({
        matchId: pendingProposal._id,
        accept: true,
      });
      trackEvent(Events.PROPOSAL_ACCEPTED);
      setCelebrationName(pendingProposal.name?.name ?? '');
      setShowCelebration(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      alertMatchMutationError(error, "Couldn't accept this proposal. Try again.");
    }
  }, [pendingProposal, respondToProposalMutation, isPremium]);

  const handleDeclineProposal = useCallback(
    async (message?: string) => {
      if (!pendingProposal) return;
      try {
        await respondToProposalMutation({
          matchId: pendingProposal._id,
          accept: false,
          message,
        });
        trackEvent(Events.PROPOSAL_DECLINED);
        setShowDeclineSheet(false);
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch (error) {
        alertMatchMutationError(error, "Couldn't decline this proposal. Try again.");
      }
    },
    [pendingProposal, respondToProposalMutation],
  );

  const handleClearChosen = useCallback(() => {
    if (!chosenName || !chosenName.name) return;
    const nameName = nameLabel(chosenName.name);
    Alert.alert(
      'Clear your chosen name?',
      `${nameName} will no longer be your chosen name. You can choose again at any time.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear',
          style: 'destructive',
          onPress: async () => {
            try {
              await clearChosenNameMutation();
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            } catch (error) {
              alertMatchMutationError(error, "Couldn't clear the chosen name. Try again.");
            }
          },
        },
      ],
    );
  }, [chosenName, clearChosenNameMutation]);

  // Dismiss the declined-note banner. Non-destructive (the Rejected tag + the
  // detail note stay), so no confirmation — just hide it.
  const handleDismissDeclinedNote = useCallback(async () => {
    if (!declinedNote) return;
    try {
      await dismissDeclinedNoteMutation({ matchId: declinedNote.matchId });
    } catch (error) {
      alertMatchMutationError(error, "Couldn't dismiss the note. Try again.");
    }
  }, [declinedNote, dismissDeclinedNoteMutation]);

  const handleWithdrawProposal = useCallback(
    async (matchId: Id<'matches'>, nameName: string) => {
      Alert.alert(
        'Withdraw your proposal?',
        `Your partner won't be asked about ${nameName} any more.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Withdraw',
            onPress: async () => {
              try {
                await withdrawProposalMutation({ matchId });
                trackEvent(Events.PROPOSAL_WITHDRAWN);
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              } catch (error) {
                alertMatchMutationError(error, "Couldn't withdraw this proposal. Try again.");
              }
            },
          },
        ],
      );
    },
    [withdrawProposalMutation],
  );

  const handleShare = useCallback(async () => {
    if (!matches || matches.length === 0) return;

    const favoriteMatches = matches.filter((m) => m.isFavorite);
    const listToShare = favoriteMatches.length > 0 ? favoriteMatches : matches;
    const names = listToShare.map((m) => m.name.name);

    // Share card links (#625): the chosen name, or the top three for family
    // to vote on (or the one match, if that's all there is so far).
    let message: string;
    let card: 'name' | 'pick' | 'list';
    if (chosenName?.name?.name) {
      card = 'name';
      message = buildChosenNameShare(chosenName.name.name, swipeCount);
    } else if (names.length >= 2) {
      card = 'pick';
      const top = names.slice(0, 3);
      const asList = `${top.slice(0, -1).join(', ')} or ${top[top.length - 1]}`;
      message = `Which would you pick? ${asList}.\n\n${shareCardUrl('pick', top)}`;
    } else {
      card = 'list';
      message = `Baby names we both like: ${names[0]}.\n\n${shareCardUrl('list', names, names.length)}`;
    }

    try {
      const result = await Share.share({
        message,
        title: 'Our Baby Name Matches',
      });
      trackEvent(Events.NAMES_SHARED, {
        source: 'match_list',
        card,
        count: names.length,
        completed: result.action === Share.sharedAction,
      });
    } catch (error) {
      Sentry.captureException(error);
    }
  }, [matches, chosenName, swipeCount]);

  const renderItem = useCallback(
    ({ item, index }: { item: MatchWithName; index: number }) => (
      <Animated.View
        entering={FadeInUp.delay(index * 50)
          .duration(400)
          .springify()}
      >
        <MatchCard
          match={item}
          currentUserId={currentUser?._id}
          onPress={() => setSelectedMatch(item)}
          onPropose={
            !item.isChosen && item.proposalStatus !== 'pending' && !pendingProposal && !chosenName
              ? () => (isPremium ? setProposeTarget(item) : setShowPaywall(true))
              : undefined
          }
          proposeLocked={!isPremium}
          onWithdraw={
            item.proposalStatus === 'pending' && item.proposedBy === currentUser?._id
              ? () => handleWithdrawProposal(item._id, nameLabel(item.name))
              : undefined
          }
        />
      </Animated.View>
    ),
    [handleWithdrawProposal, currentUser?._id, pendingProposal, chosenName, isPremium],
  );

  const keyExtractor = useCallback((item: MatchWithName) => item._id, []);

  // Wait on partnerInfo too: `hasPartner` reads false while it's still loading,
  // which would flash the "Invite Your Partner" empty state at a linked couple.
  const { showLoading, loadingProps } = useGracefulLoading(
    matches !== undefined && partnerInfo !== undefined,
  );

  if (showLoading) {
    return <LoadingScreen {...loadingProps} />;
  }

  // Empty state: no partner linked yet
  if (!hasPartner) {
    return (
      <GradientBackground>
        <SafeAreaView style={styles.flexContainer} edges={['top']}>
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyTitle}>Invite your partner</Text>
            <Text style={styles.emptyDescription}>
              Your partner needs to{' '}
              <Text style={styles.emptyDescriptionBold}>download Bambino</Text> too, then{' '}
              <Text style={styles.emptyDescriptionBold}>enter your code</Text> to link up. Once
              you&apos;re connected, any name{' '}
              <Text style={styles.emptyDescriptionBold}>you both like</Text> shows up here.
            </Text>
            <MatchAnimation key={focusCount} />
            {partnerInfo?.shareCode && (
              <View style={styles.emptyCodeWrap}>
                <ShareCodeDisplay code={partnerInfo.shareCode} source="matches_empty" />
              </View>
            )}
            <View style={styles.ctaStack}>
              <GradientButton title="Share Your Code" onPress={handleShareCode} />
              <GradientButton
                title="Enter Partner's Code"
                variant="secondary"
                onPress={() => setShowPartnerModal(true)}
              />
            </View>
          </View>
          <PartnerLinkModal visible={showPartnerModal} onClose={() => setShowPartnerModal(false)} />
          {/* Shown when a partner unlinks mid-session (#181) — this empty
              state is the view the user lands on right after the unlink. */}
          <ErrorToast
            visible={showUnlinkToast}
            message="Your partner unlinked. Your liked names are saved."
            onDismiss={() => setShowUnlinkToast(false)}
          />
        </SafeAreaView>
      </GradientBackground>
    );
  }

  // Data loading state
  if (matches === undefined) {
    return (
      <GradientBackground>
        <SafeAreaView style={styles.flexContainer} edges={['top']}>
          <MatchesHeader
            count={0}
            sortBy={sortBy}
            onSortChange={setSortBy}
            onShare={handleShare}
            favoriteCount={0}
          />
          <SearchInput
            value={searchInput}
            onChangeText={setSearchInput}
            onSubmit={handleSearchSubmit}
            onClear={handleSearchClear}
          />
          <View style={styles.loadingContainer}>
            <LoadingIndicator size="small" />
          </View>
        </SafeAreaView>
      </GradientBackground>
    );
  }

  // Empty matches state
  if (matches.length === 0) {
    const isSearching = submittedSearch.length > 0;
    return (
      <GradientBackground>
        <SafeAreaView style={styles.flexContainer} edges={['top']}>
          <MatchesHeader
            count={0}
            sortBy={sortBy}
            onSortChange={setSortBy}
            onShare={handleShare}
            favoriteCount={0}
          />
          <SearchInput
            value={searchInput}
            onChangeText={setSearchInput}
            onSubmit={handleSearchSubmit}
            onClear={handleSearchClear}
          />
          <View style={styles.emptyContainer}>
            <Text style={styles.emptyTitle}>{isSearching ? 'No results' : 'No matches yet'}</Text>
            <Text style={styles.emptyDescription}>
              {isSearching ? (
                `No names match "${submittedSearch}"`
              ) : (
                <>
                  A match is any name you and your partner{' '}
                  <Text style={styles.emptyDescriptionBold}>both swipe right</Text> on.{' '}
                  <Text style={styles.emptyDescriptionBold}>Keep swiping</Text> and they&apos;ll
                  show up here.
                </>
              )}
            </Text>
            {!isSearching && (
              <View style={styles.ctaStack}>
                <GradientButton
                  title="Start Swiping"
                  onPress={() => router.push('/(tabs)/explore')}
                />
              </View>
            )}
          </View>
        </SafeAreaView>
      </GradientBackground>
    );
  }

  const favoriteCount = matches.filter((m) => m.isFavorite).length;

  return (
    <GradientBackground>
      <SafeAreaView style={styles.flexContainer} edges={['top']}>
        <Animated.View
          entering={!hasAnimated.current ? FadeInDown.duration(400).springify() : undefined}
        >
          <MatchesHeader
            // Total, not matches.length: the list is cropped for free users, so
            // matches.length would tell someone with 7 matches they have 1.
            count={matchAccess?.total ?? matches.length}
            sortBy={sortBy}
            onSortChange={setSortBy}
            onShare={handleShare}
            favoriteCount={favoriteCount}
          />
          <SearchInput
            value={searchInput}
            onChangeText={setSearchInput}
            onSubmit={handleSearchSubmit}
            onClear={handleSearchClear}
          />
        </Animated.View>

        {/* Proposal banner */}
        {pendingProposal && pendingProposal.name && (
          <ProposalBanner
            proposerName={pendingProposal.proposerName}
            nameName={nameLabel(pendingProposal.name)}
            message={pendingProposal.proposalMessage}
            isCurrentUserProposer={pendingProposal.isCurrentUserProposer}
            onAccept={handleAcceptProposal}
            acceptLocked={!isPremium}
            onDecline={() => setShowDeclineSheet(true)}
            onWithdraw={() =>
              handleWithdrawProposal(pendingProposal._id, pendingProposal.name?.name ?? '')
            }
            onReport={() => setReportMatchId(pendingProposal._id)}
          />
        )}

        {/* Chosen name banner */}
        {chosenName && chosenName.name && (
          <View
            style={[
              styles.chosenBanner,
              { backgroundColor: colors.secondaryLight, borderColor: colors.secondary },
            ]}
          >
            <Ionicons name="star" size={20} color={colors.primary} />
            <Text style={[styles.chosenBannerText, { color: colors.tabActive }]}>
              Chosen:{' '}
              <Text style={[styles.chosenName, { color: colors.tabActive }]}>
                {nameLabel(chosenName.name)}
              </Text>
            </Text>
            <Pressable
              style={styles.chosenClearButton}
              onPress={handleClearChosen}
              hitSlop={8}
              accessibilityLabel="Clear chosen name"
              accessibilityRole="button"
            >
              <Text style={[BUTTON_TEXT.link, { color: colors.tabActive }]}>Clear</Text>
            </Pressable>
          </View>
        )}

        {/* Declined-note banner — proposer's most recent declined proposal.
            Hidden while a name is chosen or a proposal is pending (those banners
            take precedence; a pending proposal can't also be the latest declined). */}
        {!chosenName && !pendingProposal && declinedNote && declinedNote.name && (
          <DeclinedNoteBanner
            declinerName={declinedNote.declinerName}
            nameName={nameLabel(declinedNote.name)}
            message={declinedNote.declineMessage}
            onDismiss={handleDismissDeclinedNote}
          />
        )}

        {/* Match list */}
        <FlatList
          data={matches}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          ListFooterComponent={
            matchAccess?.locked && matchAccess.locked > 0 ? (
              <LockedMatchRows count={matchAccess.locked} onPress={() => setShowPaywall(true)} />
            ) : undefined
          }
        />

        {/* Name detail modal */}
        <NameDetailModal
          visible={selectedMatch !== null}
          name={selectedMatch?.name ?? null}
          context="match"
          onClose={() => setSelectedMatch(null)}
          onPropose={
            selectedMatch &&
            !selectedMatch.isChosen &&
            selectedMatch.proposalStatus !== 'pending' &&
            !pendingProposal &&
            !chosenName
              ? () => {
                  const target = selectedMatch;
                  setSelectedMatch(null);
                  if (isPremium) setProposeTarget(target);
                  else setShowPaywall(true);
                }
              : undefined
          }
          proposeLabel={selectedMatch?.proposalStatus === 'declined' ? 'Re-propose' : 'Propose'}
          declineMessage={
            selectedMatch?.proposalStatus === 'declined'
              ? (selectedMatch.declineMessage ?? undefined)
              : undefined
          }
        />

        {/* Propose sheet */}
        <ProposeSheet
          visible={proposeTarget !== null}
          name={proposeTarget?.name ?? null}
          onPropose={handlePropose}
          onClose={() => setProposeTarget(null)}
        />

        {/* Proposal conflict sheet — fires when both partners try to
            propose at the same time (#169). */}
        <ProposalConflictSheet
          visible={proposalConflict !== null}
          partnerProposalName={proposalConflict?.partnerProposalName ?? null}
          onSeeTheirs={() => setProposalConflict(null)}
          onSendMine={async () => {
            if (!proposalConflict) return;
            await submitProposal(proposalConflict.matchId, proposalConflict.message, true);
          }}
          onClose={() => setProposalConflict(null)}
        />

        {/* Decline sheet */}
        <DeclineSheet
          visible={showDeclineSheet}
          nameName={pendingProposal?.name ? nameLabel(pendingProposal.name) : ''}
          onDecline={handleDeclineProposal}
          onClose={() => setShowDeclineSheet(false)}
        />
        <ReportMessageSheet
          visible={reportMatchId !== null}
          matchId={reportMatchId}
          onClose={() => setReportMatchId(null)}
        />

        {/* Celebration modal */}
        <CelebrationModal
          visible={showCelebration}
          nameName={celebrationName}
          swipeCount={swipeCount}
          onClose={() => setShowCelebration(false)}
        />

        {/* Premium paywall — opened by tapping locked match rows */}
        <Paywall visible={showPaywall} onClose={() => setShowPaywall(false)} />
      </SafeAreaView>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  flexContainer: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  chosenBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 16,
    marginHorizontal: 16,
    marginBottom: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  chosenBannerText: {
    fontSize: 15,
    fontFamily: Fonts?.sans,
  },
  chosenName: {
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
  },
  chosenClearButton: {
    position: 'absolute',
    right: 8,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingBottom: 80,
    gap: 16,
  },
  emptyTitle: {
    fontSize: 24,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    color: '#2D1B4E',
    textAlign: 'center',
    zIndex: 10,
  },
  emptyDescription: {
    fontSize: 16,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    textAlign: 'center',
    lineHeight: 24,
    zIndex: 10,
  },
  emptyDescriptionBold: {
    fontWeight: '700',
  },
  listContent: {
    // Top padding so the first card's overhanging "Proposed"/"Chosen" badge
    // (position absolute, top: -8) isn't clipped by the list's top edge —
    // mirrors the inter-card gap every other card already has above it.
    paddingTop: 12,
    paddingBottom: 100,
  },
  emptyCodeWrap: {
    marginBottom: 20,
  },
  // Library buttons (Primary, then Secondary) stacked at full width.
  ctaStack: {
    alignSelf: 'stretch',
    gap: 12,
    zIndex: 10,
  },
});
