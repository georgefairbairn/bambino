import { memo } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BUTTON_TEXT, Fonts } from '@/constants/theme';
import { getRelativeTime } from '@/lib/format';
import { getOriginFlag } from '@/constants/origins';
import { useTheme } from '@/contexts/theme-context';
import { useSkinTone } from '@/contexts/skin-tone-context';
import { getGenderEmoji } from '@/constants/skin-tone';
import { Doc, Id } from '@/convex/_generated/dataModel';
import { nameLabel } from '@/convex/nameSpelling';

interface MatchCardProps {
  match: {
    _id: Id<'matches'>;
    nameId: Id<'names'>;
    isFavorite?: boolean;
    notes?: string;
    rank?: number;
    isChosen?: boolean;
    proposalStatus?: 'pending' | 'accepted' | 'declined';
    proposedBy?: Id<'users'>;
    matchedAt: number;
    name: Doc<'names'>;
  };
  currentUserId?: Id<'users'>;
  onPress: () => void;
  onPropose?: () => void;
  onWithdraw?: () => void;
  /** Free couples: Propose shows a lock and opens the paywall (#674). */
  proposeLocked?: boolean;
}

function MatchCardImpl({
  match,
  currentUserId,
  onPress,
  onPropose,
  onWithdraw,
  proposeLocked,
}: MatchCardProps) {
  const { colors } = useTheme();
  const { skinTone } = useSkinTone();
  const { name, isChosen, proposalStatus, proposedBy, matchedAt } = match;
  const genderEmoji = getGenderEmoji(name.gender, skinTone);
  const relativeTime = getRelativeTime(matchedAt);

  const isPending = proposalStatus === 'pending';
  const isCurrentUserProposer = isPending && proposedBy === currentUserId;
  const isRejected = proposalStatus === 'declined';

  return (
    <Pressable
      style={[
        styles.card,
        { shadowColor: colors.secondary },
        isChosen && styles.cardChosen,
        isPending && !isChosen && { borderColor: colors.primary, borderWidth: 2 },
      ]}
      onPress={onPress}
      // The card itself isn't one accessibility element, so VoiceOver (and
      // Maestro) can reach the Propose / Withdraw button inside it (#557).
      // The name area below stands in for the card's own tap.
      accessible={false}
    >
      {isChosen && (
        <View style={styles.chosenBadge}>
          <Ionicons name="star" size={14} color="#fff" />
          <Text style={styles.chosenText}>Chosen</Text>
        </View>
      )}

      {isPending && !isChosen && (
        <View
          style={[
            styles.chosenBadge,
            { backgroundColor: colors.primary, left: undefined, right: 16 },
          ]}
        >
          <Text style={styles.chosenText}>Proposed</Text>
        </View>
      )}

      {isRejected && !isChosen && (
        <View style={[styles.chosenBadge, styles.rejectedBadge]}>
          <Text style={styles.chosenText}>Rejected</Text>
        </View>
      )}

      <View
        style={styles.mainContent}
        accessible
        accessibilityRole="button"
        accessibilityLabel={`${name.name}, matched ${relativeTime}`}
        accessibilityHint="Opens name details"
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'activate') onPress();
        }}
      >
        <View style={styles.nameRow}>
          <Text style={styles.genderEmoji}>{genderEmoji}</Text>
          <Text style={styles.name}>{nameLabel(name)}</Text>
        </View>

        <View style={styles.metaRow}>
          <View style={[styles.originBadge, { backgroundColor: colors.primaryLight }]}>
            <Text style={[styles.originText, { color: colors.primary }]}>
              {getOriginFlag(name.origin)} {name.origin}
            </Text>
          </View>
          <Text style={styles.timestamp} numberOfLines={1}>
            Matched {relativeTime}
          </Text>
        </View>
      </View>

      {/* Propose / Withdraw action */}
      {isCurrentUserProposer && onWithdraw ? (
        <Pressable
          style={styles.actionButton}
          onPress={onWithdraw}
          hitSlop={8}
          accessibilityLabel="Withdraw proposal"
          accessibilityRole="button"
        >
          <Ionicons name="checkmark-circle" size={24} color={colors.primary} />
        </Pressable>
      ) : !isChosen && !isPending && onPropose ? (
        <Pressable
          style={[styles.proposeButton, { backgroundColor: colors.primary }]}
          onPress={onPropose}
          hitSlop={8}
          accessibilityLabel={
            proposeLocked
              ? 'Propose name, needs Premium'
              : isRejected
                ? 'Re-propose name'
                : 'Propose name'
          }
          accessibilityRole="button"
        >
          {proposeLocked && <Ionicons name="lock-closed" size={13} color="#fff" />}
          <Text style={[BUTTON_TEXT.pill, styles.proposeButtonText]}>
            {isRejected ? 'Re-propose' : 'Propose'}
          </Text>
        </Pressable>
      ) : null}
    </Pressable>
  );
}

// Memo with a comparator over the fields that actually affect render (#161).
// onPress is ignored (identity changes every render, behavior is stable);
// onPropose/onWithdraw are compared by PRESENCE only, since whether they're
// defined gates the action buttons but their identity doesn't matter.
export const MatchCard = memo(MatchCardImpl, (prev, next) => {
  return (
    prev.match._id === next.match._id &&
    prev.match.isFavorite === next.match.isFavorite &&
    prev.match.isChosen === next.match.isChosen &&
    prev.match.proposalStatus === next.match.proposalStatus &&
    prev.match.proposedBy === next.match.proposedBy &&
    prev.match.matchedAt === next.match.matchedAt &&
    prev.currentUserId === next.currentUserId &&
    !!prev.onPropose === !!next.onPropose &&
    !!prev.onWithdraw === !!next.onWithdraw &&
    !!prev.proposeLocked === !!next.proposeLocked
  );
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFF8FA',
    borderRadius: 16,
    padding: 16,
    marginHorizontal: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    shadowOpacity: 0.1,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 4,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  cardChosen: {
    borderColor: '#FFB86C',
    backgroundColor: '#FFF5EB',
  },
  chosenBadge: {
    position: 'absolute',
    top: -8,
    left: 16,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFB86C',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 4,
  },
  chosenText: {
    fontSize: 11,
    fontFamily: Fonts?.sans,
    fontWeight: '600',
    color: '#fff',
  },
  rejectedBadge: {
    backgroundColor: '#FF6B6B',
    left: undefined,
    right: 16,
  },
  mainContent: {
    flex: 1,
    marginRight: 8,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  genderEmoji: {
    fontSize: 20,
  },
  name: {
    fontSize: 24,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    color: '#2D1B4E',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  originBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  originText: {
    fontSize: 12,
    fontFamily: Fonts?.sans,
  },
  timestamp: {
    flexShrink: 1,
    fontSize: 12,
    fontFamily: Fonts?.sans,
    color: '#A89BB5',
  },
  actionButton: {
    padding: 8,
  },
  proposeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
  },
  proposeButtonText: {
    color: '#fff',
  },
});
