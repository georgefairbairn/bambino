import { View, Text, Pressable, StyleSheet, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';

type Context = 'swipe' | 'liked' | 'rejected' | 'match' | 'detail';

interface QuickActionButtonsProps {
  context: Context;
  nameName: string;
  onLike?: () => void;
  onReject?: () => void;
  onRemove?: () => void;
  onRestore?: () => void;
  onHide?: () => void;
}

export function QuickActionButtons({
  context,
  nameName,
  onLike,
  onReject,
  onRemove,
  onRestore,
  onHide,
}: QuickActionButtonsProps) {
  const { colors } = useTheme();

  const handleRemove = () => {
    Alert.alert(`Remove ${nameName}?`, `${nameName} will come back later while you're swiping.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: onRemove },
    ]);
  };

  const handleRestore = () => {
    Alert.alert(
      `Swipe on ${nameName} again?`,
      `${nameName} will go back into your swipes so you can decide again.`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Restore', onPress: onRestore },
      ],
    );
  };

  const handleHide = () => {
    Alert.alert(`Hide ${nameName} for good?`, `You won't see ${nameName} again.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Hide', style: 'destructive', onPress: onHide },
    ]);
  };

  // 'detail' opens read-only from a search result; 'match' has no actions.
  if (context === 'match' || context === 'detail') {
    return null;
  }

  if (context === 'swipe') {
    return (
      <View style={styles.container}>
        <Pressable
          style={[styles.button, { backgroundColor: colors.primaryLight, borderColor: '#FF6B6B' }]}
          onPress={onReject}
        >
          <Ionicons name="close" size={24} color="#FF6B6B" />
          <Text style={[styles.buttonText, { color: '#FF6B6B' }]}>Reject</Text>
        </Pressable>
        <Pressable style={[styles.button, styles.likeButton]} onPress={onLike}>
          <Ionicons name="heart" size={24} color="#6DD5A0" />
          <Text style={[styles.buttonText, styles.likeText]}>Like</Text>
        </Pressable>
      </View>
    );
  }

  if (context === 'liked') {
    return (
      <View style={styles.container}>
        <Pressable style={[styles.button, styles.removeButton]} onPress={handleRemove}>
          <Ionicons name="trash-outline" size={24} color="#FF6B6B" />
          <Text style={[styles.buttonText, styles.removeText]}>Remove from Liked</Text>
        </Pressable>
      </View>
    );
  }

  // context === 'rejected'
  return (
    <View style={styles.container}>
      <Pressable
        style={[
          styles.button,
          { backgroundColor: colors.primaryLight, borderColor: colors.primary },
        ]}
        onPress={handleRestore}
      >
        <Ionicons name="refresh-outline" size={24} color={colors.primary} />
        <Text style={[styles.buttonText, { color: colors.primary }]}>Restore</Text>
      </Pressable>
      <Pressable
        style={[styles.button, { backgroundColor: colors.primaryLight, borderColor: '#FF6B6B' }]}
        onPress={handleHide}
      >
        <Ionicons name="eye-off-outline" size={24} color="#FF6B6B" />
        <Text style={[styles.buttonText, { color: '#FF6B6B' }]}>Hide</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 24,
  },
  button: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
    borderWidth: 2,
  },
  buttonText: {
    fontSize: 16,
    fontFamily: Fonts?.sans,
    fontWeight: '600',
  },
  // Swipe context buttons
  likeButton: {
    backgroundColor: '#E8FFF0',
    borderColor: '#6DD5A0',
  },
  likeText: {
    color: '#6DD5A0',
  },
  // Liked context button
  removeButton: {
    backgroundColor: '#ffffff',
    borderColor: '#FF6B6B',
  },
  removeText: {
    color: '#FF6B6B',
  },
});
