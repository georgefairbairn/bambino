import { Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { useTheme } from '@/contexts/theme-context';

interface BackButtonProps {
  /** Where to go when there's no screen behind this one (e.g. after a redirect). */
  fallback: Href;
}

/**
 * The round white back button from Filters, pinned top left for full-screen
 * auth steps (#534). Goes back when there's somewhere to go back to, otherwise
 * to `fallback`, so the sign-in screen people are redirected to still has a
 * way out.
 */
export function BackButton({ fallback }: BackButtonProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  return (
    <Pressable
      style={[styles.button, { top: insets.top + 8, shadowColor: colors.secondary }]}
      onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback))}
      accessibilityRole="button"
      accessibilityLabel="Back"
      hitSlop={8}
      testID="auth-back"
    >
      <Ionicons name="arrow-back" size={24} color="#2D1B4E" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    left: 16,
    zIndex: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
});
