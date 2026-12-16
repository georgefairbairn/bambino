import { StyleSheet, View } from 'react-native';

/**
 * The onboarding's step dots (breadcrumbs), shared by every multi-step flow:
 * onboarding, the linked screen and "Find a name you both love".
 */
export function StepDots({ count, index }: { count: number; index: number }) {
  return (
    <View
      style={styles.row}
      accessibilityRole="progressbar"
      accessibilityLabel={`Step ${index + 1} of ${count}`}
    >
      {Array.from({ length: count }).map((_, i) => (
        <View
          key={i}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[styles.dot, i === index ? styles.active : styles.inactive]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 6, alignSelf: 'center' },
  dot: { height: 6, borderRadius: 3, backgroundColor: '#2D1B4E' },
  active: { width: 20, opacity: 1 },
  inactive: { width: 6, opacity: 0.25 },
});
