import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { copyShareCode, type ShareCodeSource } from '@/lib/copy-share-code';

interface ShareCodeDisplayProps {
  code: string;
  /** Where this instance is rendered, for PARTNER_CODE_COPIED attribution. */
  source: ShareCodeSource;
  /** Hide the "Your Code" caption when the surrounding copy already says it. */
  showLabel?: boolean;
}

/**
 * The user's 8-character partner code, rendered identically everywhere it
 * appears (Settings, the Matches empty state, the invite nudge) so the three
 * can't drift apart. Tapping copies it.
 *
 * Exists because a share sheet only serves a REMOTE partner. Couples using this
 * app are often in the same room, and that case needs the code readable on
 * screen, not buried inside a share message.
 */
export function ShareCodeDisplay({ code, source, showLabel = true }: ShareCodeDisplayProps) {
  const { colors } = useTheme();

  return (
    <View style={styles.container}>
      {/* "Your Code", not "Your Partner Code": the latter reads as the code
          BELONGING to your partner, especially sitting above an "Enter
          Partner's Code" button on the same screen. */}
      {showLabel && <Text style={styles.label}>Your Code</Text>}
      <Pressable
        onPress={() => void copyShareCode(code, source)}
        accessibilityRole="button"
        accessibilityLabel={`Your code, ${code.split('').join(' ')}. Tap to copy.`}
        style={({ pressed }) => [styles.codeWrap, pressed && styles.codeWrapPressed]}
      >
        <Text style={[styles.code, { color: colors.primary }]} selectable>
          {code}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
  },
  label: {
    fontSize: 12,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  codeWrap: {
    overflow: 'hidden',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  codeWrapPressed: {
    opacity: 0.6,
  },
  code: {
    fontSize: 32,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    letterSpacing: 6,
  },
});
