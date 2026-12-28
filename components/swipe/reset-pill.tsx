import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import { formatCountdown, msUntilLocalMidnight } from '@/lib/local-day';

interface ResetPillProps {
  /** White, for a tinted background. Default: tinted, for a white one. */
  white?: boolean;
}

/** "Free swipes reset in 5h 12m", ticking every 30s. */
export function ResetPill({ white }: ResetPillProps) {
  const { colors } = useTheme();
  const [ms, setMs] = useState(() => msUntilLocalMidnight());
  useEffect(() => {
    const id = setInterval(() => setMs(msUntilLocalMidnight()), 30_000);
    return () => clearInterval(id);
  }, []);

  return (
    <View style={[styles.pill, { backgroundColor: white ? '#FFFFFF' : colors.primaryLight }]}>
      <Ionicons name="hourglass" size={15} color={colors.tabActive} />
      <Text style={[styles.text, { color: colors.tabActive }]}>
        Free swipes reset in {formatCountdown(ms)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  text: {
    fontSize: 14,
    fontFamily: Fonts?.sans,
    fontWeight: '600',
  },
});
