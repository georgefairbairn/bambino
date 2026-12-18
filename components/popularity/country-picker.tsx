import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import {
  SUPPORTED_COUNTRIES,
  supportedCountry,
  type PopularityCountry,
} from '@/constants/countries';
import { useTheme } from '@/contexts/theme-context';
import { AnimatedBottomSheet } from '@/components/ui/animated-bottom-sheet';

export interface CountryRank {
  country: PopularityCountry;
  rank: number;
  year: number;
}

interface CountryPickerProps {
  selected: PopularityCountry;
  /** Newest rank in each country with data for this name; undefined while loading. */
  ranks: CountryRank[] | undefined;
  onSelect: (country: PopularityCountry) => void;
}

/**
 * Which country's numbers the popularity sheet shows (#698, option B George
 * picked): one row that opens a list of every country, with this name's
 * newest rank in each. Looking only: it doesn't change the user's country
 * setting or their swipe order. Replaces the US/UK/AU/CA tabs (#534).
 */
export function CountryPicker({ selected, ranks, onSelect }: CountryPickerProps) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const current = supportedCountry(selected);

  const choose = (code: PopularityCountry) => {
    setOpen(false);
    if (code !== selected) onSelect(code);
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Popularity in ${current.name}. Change country`}
        testID="popularity-country-picker"
      >
        {({ pressed }) => (
          <View
            style={[
              styles.row,
              { backgroundColor: colors.surfaceSubtle },
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.rowLabel}>POPULARITY IN</Text>
            <View style={styles.rowValue}>
              <Text style={styles.rowFlag}>{current.flag}</Text>
              <Text style={styles.rowName}>{current.name}</Text>
              <Ionicons name="chevron-down" size={18} color="#6B5B7B" />
            </View>
          </View>
        )}
      </Pressable>

      <AnimatedBottomSheet visible={open} onClose={() => setOpen(false)} style={styles.sheet}>
        <View testID="popularity-country-list">
          <Text style={styles.sheetTitle}>Popularity in</Text>
          <Text style={styles.sheetCopy}>See how this name ranks in each country.</Text>
          <View style={styles.options}>
            {SUPPORTED_COUNTRIES.map((c) => {
              const isSelected = c.code === selected;
              const rank = ranks?.find((r) => r.country === c.code);
              // Until we know, leave every country enabled rather than flash them grey.
              const hasData = ranks === undefined || rank !== undefined;
              const detail =
                ranks === undefined
                  ? c.source
                  : rank
                    ? `#${rank.rank.toLocaleString('en-US')} in ${rank.year}`
                    : 'No data for this name';
              return (
                <Pressable
                  key={c.code}
                  onPress={() => choose(c.code)}
                  disabled={!hasData}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: isSelected, disabled: !hasData }}
                  accessibilityLabel={`${c.name}. ${detail}`}
                  testID={`popularity-country-option-${c.code}`}
                >
                  {({ pressed }) => (
                    <View
                      style={[
                        styles.option,
                        isSelected && {
                          borderColor: colors.primary,
                          backgroundColor: colors.surfaceSubtle,
                        },
                        !hasData && styles.off,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={styles.optionFlag}>{c.flag}</Text>
                      <View style={styles.flex}>
                        <Text style={styles.optionTitle}>{c.name}</Text>
                        <Text style={styles.optionDetail}>{detail}</Text>
                      </View>
                      <View style={[styles.radio, isSelected && { borderColor: colors.primary }]}>
                        {isSelected && (
                          <View style={[styles.radioDot, { backgroundColor: colors.primary }]} />
                        )}
                      </View>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>
      </AnimatedBottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
  },
  rowLabel: {
    fontSize: 12,
    fontFamily: Fonts?.sans,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: '#A89BB5',
  },
  rowValue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rowFlag: {
    fontSize: 16,
  },
  rowName: {
    fontSize: 15,
    fontFamily: Fonts?.sans,
    fontWeight: '700',
    color: '#2D1B4E',
  },
  pressed: {
    opacity: 0.7,
  },
  off: {
    opacity: 0.4,
  },
  sheet: {
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 36,
  },
  sheetTitle: {
    fontSize: 24,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    color: '#2D1B4E',
    marginBottom: 6,
  },
  sheetCopy: {
    fontSize: 15,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    lineHeight: 21,
    marginBottom: 16,
  },
  options: {
    gap: 10,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: '#E4DDEC',
    backgroundColor: '#fff',
  },
  optionFlag: {
    fontSize: 26,
  },
  flex: {
    flex: 1,
  },
  optionTitle: {
    fontSize: 16,
    fontFamily: Fonts?.sans,
    fontWeight: '700',
    color: '#2D1B4E',
  },
  optionDetail: {
    fontSize: 13,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    marginTop: 2,
  },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#C9BED6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
});
