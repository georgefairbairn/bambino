import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { nameLabel } from '@/convex/nameSpelling';
import { AnimatedBottomSheet } from '@/components/ui/animated-bottom-sheet';
import { PlainButton } from '@/components/ui/plain-button';
import { PartnerCodeBox } from '@/components/partner/partner-code-box';
import { LINK_BONUS_SWIPES } from '@/constants/purchases';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { usePushPrimingContext } from '@/contexts/push-priming-context';
import { Events, trackEvent } from '@/lib/analytics';
import { isInviteNudgeMoment, type SavedSwipe } from '@/lib/invite-nudge';

const NAMES_SHOWN = 3;

interface InviteNudgeProps {
  /** The latest swipe saved since this screen opened; null before the first. */
  lastSwipe: SavedSwipe | null;
  /** Hold the nudge back for now, e.g. while the filter banner is showing. */
  suppressed?: boolean;
}

/**
 * One-time partner invite (#823). Slides up over the swipe screen around swipe
 * 40, once an unpartnered user has liked a few names, and shows those names
 * with their code. See isInviteNudgeMoment for the exact timing.
 *
 * "Once" is enforced on the user row (`inviteNudgeShown`), not local state, so
 * it survives reinstalls and doesn't reappear on a second device. Opening it
 * marks it shown, so it never returns whichever way it's closed.
 */
export function InviteNudge({ lastSwipe, suppressed = false }: InviteNudgeProps) {
  const { colors } = useTheme();
  // The liked names on show. Set once when the sheet opens, so they stay put
  // after `eligible` turns false and the query below is skipped.
  const [names, setNames] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const latchedRef = useRef(false);

  const partnerInfo = useQuery(api.partners.getPartnerInfo);
  const { promptForPush, isSheetBusy } = usePushPrimingContext();
  const stats = useQuery(api.selections.getSelectionStats);
  const markShown = useMutation(api.users.markInviteNudgeShown);

  // partnerInfo is `null` for a signed-in user whose row hasn't synced yet, and
  // `undefined` while loading — neither is eligible.
  const eligible =
    !suppressed &&
    !isSheetBusy &&
    partnerInfo != null &&
    !partnerInfo.partner &&
    partnerInfo.inviteNudgeShown !== true &&
    !!partnerInfo.shareCode &&
    isInviteNudgeMoment(lastSwipe, stats);

  const likedNames = useQuery(
    api.selections.getLikedNamesPaginated,
    eligible ? { paginationOpts: { numItems: NAMES_SHOWN, cursor: null } } : 'skip',
  );

  // Open once the names are in, then latch. Visibility deliberately does NOT
  // track `eligible`: markShown() below sets inviteNudgeShown, which makes
  // `eligible` false on the next query round-trip — driving the sheet off that
  // would snap it shut a frame after it opened. `open` is owned by the user
  // from here on.
  useEffect(() => {
    if (!eligible || !likedNames || latchedRef.current) return;
    latchedRef.current = true;
    setNames(likedNames.page.map((item) => nameLabel(item.name)));
    setOpen(true);
    trackEvent(Events.INVITE_NUDGE_SHOWN, {
      liked_count: stats?.liked ?? 0,
      swipe_count: stats?.total ?? 0,
    });
    // Persist immediately rather than on dismiss, so force-quitting the app
    // while it's on screen doesn't bring it back.
    void markShown();
  }, [eligible, likedNames, stats, markShown]);

  const close = () => setOpen(false);

  // Not Now, a swipe down and a tap outside all count as dismissing it.
  const handleDismiss = () => {
    trackEvent(Events.INVITE_NUDGE_DISMISSED);
    close();
  };

  const handleShared = async () => {
    close();
    // After close(): the provider waits for this sheet to animate out.
    await promptForPush('invite');
  };

  return (
    <AnimatedBottomSheet visible={open} onClose={handleDismiss} style={styles.sheet}>
      <View style={styles.header} testID="invite-nudge">
        {/* Fixed break: left to wrap, "too?" lands on a line of its own. */}
        <Text style={styles.headline}>Would your partner{'\n'}like these too?</Text>
        <Text style={styles.subcopy}>
          Invite them to swipe. Any name you both like becomes a match.
        </Text>
      </View>

      <View style={styles.names}>
        {names.map((name, index) => (
          <View key={index} style={[styles.chip, { backgroundColor: colors.primaryLight }]}>
            <Text style={styles.chipText} numberOfLines={1}>
              {name}
            </Text>
            <Ionicons name="heart" size={14} color={colors.primary} />
          </View>
        ))}
      </View>

      {partnerInfo?.shareCode ? (
        <PartnerCodeBox
          code={partnerInfo.shareCode}
          source="invite_nudge"
          onShared={handleShared}
          shareTestID="invite-nudge-share"
        />
      ) : null}

      {partnerInfo?.linkBonusAvailable ? (
        <Text style={styles.bonus}>
          You each get {LINK_BONUS_SWIPES} extra swipes when you link.
        </Text>
      ) : null}

      <PlainButton title="Not Now" onPress={handleDismiss} testID="invite-nudge-not-now" />
    </AnimatedBottomSheet>
  );
}

const styles = StyleSheet.create({
  sheet: {
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 36,
  },
  header: {
    alignItems: 'center',
    marginBottom: 16,
  },
  headline: {
    fontSize: 24,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    color: '#2D1B4E',
    textAlign: 'center',
    marginBottom: 8,
  },
  subcopy: {
    fontSize: 16,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    textAlign: 'center',
    lineHeight: 23,
  },
  names: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginBottom: 18,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipText: {
    flexShrink: 1,
    fontSize: 15,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    color: '#2D1B4E',
  },
  bonus: {
    fontSize: 14,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    textAlign: 'center',
    marginBottom: 14,
  },
});
