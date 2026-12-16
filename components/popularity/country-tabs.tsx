import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BUTTON_TEXT } from '@/constants/theme';
import { SUPPORTED_COUNTRIES, type PopularityCountry } from '@/constants/countries';
import { useTheme } from '@/contexts/theme-context';

// US, UK, Australia: the order in the design George picked; Canada after (#696).
const TAB_ORDER: PopularityCountry[] = ['us', 'gb', 'au', 'ca'];

interface CountryTabsProps {
  selected: PopularityCountry;
  /** Countries with data for this name. The others are shown but disabled. */
  available: PopularityCountry[] | undefined;
  onSelect: (country: PopularityCountry) => void;
}

/**
 * Which country's numbers the popularity sheet shows (#534). Looking only: it
 * doesn't change the user's country setting or their swipe order. Same
 * segmented style as the gender filter in the design library.
 */
export function CountryTabs({ selected, available, onSelect }: CountryTabsProps) {
  const { colors } = useTheme();
  return (
    <View
      style={[styles.container, { backgroundColor: colors.surfaceSubtle }]}
      accessibilityRole="tablist"
    >
      {TAB_ORDER.map((code) => {
        const c = SUPPORTED_COUNTRIES.find((sc) => sc.code === code)!;
        const isSelected = selected === c.code;
        // Until we know, leave every tab enabled rather than flash them grey.
        const hasData = available === undefined || available.includes(c.code);
        return (
          <Pressable
            key={c.code}
            style={[
              styles.option,
              isSelected && styles.optionSelected,
              !hasData && !isSelected && styles.off,
            ]}
            onPress={() => onSelect(c.code)}
            disabled={!hasData || isSelected}
            accessibilityRole="tab"
            accessibilityState={{ selected: isSelected, disabled: !hasData }}
            accessibilityLabel={hasData ? c.name : `${c.name}, no data for this name`}
            testID={`popularity-country-tab-${c.code}`}
          >
            <Text style={styles.flag}>{c.flag}</Text>
            <Text style={[styles.label, isSelected && styles.labelSelected]}>
              {c.tab}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 4,
    marginBottom: 12,
  },
  option: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 8,
    gap: 5,
  },
  optionSelected: {
    backgroundColor: '#ffffff',
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  off: {
    opacity: 0.35,
  },
  flag: {
    fontSize: 15,
  },
  label: {
    ...BUTTON_TEXT.pill,
    color: '#6B5B7B',
  },
  labelSelected: {
    color: '#2D1B4E',
  },
});
