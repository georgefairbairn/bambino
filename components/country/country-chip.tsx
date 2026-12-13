import { StyleSheet, Text, View } from 'react-native';
import { Fonts } from '@/constants/theme';
import { supportedCountry } from '@/constants/countries';
import { usePopularityCountry } from '@/hooks/use-popularity-country';

/** "🇬🇧 UK": which country a rank or trend comes from (#449). */
export function CountryChip({ testID }: { testID?: string }) {
  const country = supportedCountry(usePopularityCountry());
  return (
    <View
      style={styles.chip}
      accessible
      accessibilityLabel={`${country.name} data`}
      testID={testID ?? 'country-chip'}
    >
      <Text style={styles.flag}>{country.flag}</Text>
      <Text style={styles.label}>{country.short}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E4DDEC',
    backgroundColor: '#fff',
  },
  flag: {
    fontSize: 12,
  },
  label: {
    fontSize: 12,
    fontFamily: Fonts?.sans,
    fontWeight: '600',
    color: '#2D1B4E',
  },
});
