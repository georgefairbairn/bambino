import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BUTTON_TEXT } from '@/constants/theme';

interface PlainButtonProps {
  title: string;
  onPress: () => void;
  compact?: boolean;
  disabled?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  testID?: string;
}

/** The quiet secondary action (Not Now, Later): a real button with a grey outline. */
export function PlainButton({ title, onPress, compact, disabled, icon, testID }: PlainButtonProps) {
  return (
    // Style goes on an inner View: NativeWind's Pressable wrapper drops a
    // style function, which left this button unstyled on device.
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={title}
      testID={testID}
    >
      {({ pressed }) => (
        <View
          style={[styles.button, compact && styles.compact, (pressed || disabled) && styles.dim]}
        >
          {icon && <Ionicons name={icon} size={18} color="#6B5B7B" />}
          <Text style={styles.text}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    gap: 7,
    height: 50,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#E4DDEC',
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  compact: {
    height: 40,
  },
  dim: {
    opacity: 0.7,
  },
  text: {
    ...BUTTON_TEXT.cta,
    color: '#6B5B7B',
  },
});
