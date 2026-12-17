import { memo } from 'react';
import { View, Text, Pressable, StyleSheet, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { getRelativeTime } from '@/lib/format';
import { getOriginFlag } from '@/constants/origins';
import { useTheme } from '@/contexts/theme-context';
import { useSkinTone } from '@/contexts/skin-tone-context';
import { getGenderEmoji } from '@/constants/skin-tone';
import { Doc } from '@/convex/_generated/dataModel';
import { nameLabel } from '@/convex/nameSpelling';

interface LikedNameCardProps {
  name: Doc<'names'>;
  likedAt: number;
  onRemove: () => void;
  onPress: () => void;
  selectMode?: boolean;
  selected?: boolean;
  onToggleSelect?: () => void;
}

function LikedNameCardImpl({
  name,
  likedAt,
  onRemove,
  onPress,
  selectMode,
  selected,
  onToggleSelect,
}: LikedNameCardProps) {
  const { colors } = useTheme();
  const { skinTone } = useSkinTone();
  const genderEmoji = getGenderEmoji(name.gender, skinTone);
  const relativeTime = getRelativeTime(likedAt);

  const handleRemove = () => {
    Alert.alert(
      `Remove ${nameLabel(name)}?`,
      `${nameLabel(name)} will come back later while you're swiping.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Remove', style: 'destructive', onPress: onRemove },
      ],
    );
  };

  return (
    <Pressable
      style={[
        styles.card,
        { shadowColor: colors.secondary },
        selectMode && selected && { borderWidth: 2, borderColor: colors.primary },
      ]}
      onPress={selectMode ? onToggleSelect : onPress}
    >
      {selectMode && (
        <View style={styles.checkboxContainer}>
          <Ionicons
            name={selected ? 'checkbox' : 'square-outline'}
            size={24}
            color={selected ? colors.primary : '#A89BB5'}
          />
        </View>
      )}
      <View style={styles.mainContent}>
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
          <Text style={styles.timestamp}>Liked {relativeTime}</Text>
        </View>
      </View>

      {!selectMode && (
        <Pressable
          style={styles.removeButton}
          onPress={handleRemove}
          hitSlop={8}
          accessibilityLabel="Remove name"
          accessibilityRole="button"
        >
          <Ionicons name="trash-outline" size={20} color="#FF6B6B" />
        </Pressable>
      )}
    </Pressable>
  );
}

// Skip re-renders when only the parent's renderItem closures change identity
// but the actual displayed data is unchanged (#161). Function props
// (onRemove/onPress/onToggleSelect) are intentionally omitted from the
// comparator — they're new closures every render but functionally identical.
export const LikedNameCard = memo(LikedNameCardImpl, (prev, next) => {
  return (
    prev.name._id === next.name._id &&
    prev.likedAt === next.likedAt &&
    prev.selectMode === next.selectMode &&
    prev.selected === next.selected
  );
});

const styles = StyleSheet.create({
  checkboxContainer: {
    marginRight: 12,
  },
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
  },
  mainContent: {
    flex: 1,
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
    fontSize: 12,
    fontFamily: Fonts?.sans,
    color: '#A89BB5',
  },
  removeButton: {
    padding: 8,
  },
});
