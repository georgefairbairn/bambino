import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';

interface ChoiceRowProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  detail: string;
  iconColor: string;
  iconBackground: string;
  onPress: () => void;
  testID?: string;
}

/** A full-width choice: icon, title and one line of detail, with a chevron. */
export function ChoiceRow({
  icon,
  title,
  detail,
  iconColor,
  iconBackground,
  onPress,
  testID,
}: ChoiceRowProps) {
  return (
    // Style goes on an inner View: NativeWind's Pressable wrapper drops a
    // style function, which collapsed this row on device.
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}`}
      testID={testID}
    >
      {({ pressed }) => (
        <View style={[styles.choice, pressed && styles.pressed]}>
          <View style={[styles.icon, { backgroundColor: iconBackground }]}>
            <Ionicons name={icon} size={22} color={iconColor} />
          </View>
          <View style={styles.text}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.detail}>{detail}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#A89BB5" />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  choice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#E4DDEC',
    backgroundColor: '#fff',
  },
  pressed: {
    opacity: 0.7,
  },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
  },
  title: {
    fontSize: 16,
    fontFamily: Fonts?.sans,
    fontWeight: '700',
    color: '#2D1B4E',
  },
  detail: {
    fontSize: 15,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    marginTop: 2,
  },
});
