import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMutation } from 'convex/react';
import * as Sentry from '@sentry/react-native';
import { api } from '@/convex/_generated/api';
import { AnimatedBottomSheet } from '@/components/ui/animated-bottom-sheet';
import { GradientButton } from '@/components/ui/gradient-button';
import { StyledInput } from '@/components/ui/styled-input';
import { Fonts } from '@/constants/theme';
import { useTheme } from '@/contexts/theme-context';
import {
  REQUESTABLE_COUNTRIES,
  SUPPORTED_COUNTRIES,
  flagFor,
  supportedCountry,
  type PopularityCountry,
} from '@/constants/countries';
import { usePopularityCountry } from '@/hooks/use-popularity-country';
import { Events, trackEvent } from '@/lib/analytics';

type Sheet = 'none' | 'pick' | 'request';

/**
 * "Popularity data" at the bottom of Filters (#449) and in Settings (#702):
 * which country's rankings order the deck and fill the charts. Opens a sheet
 * of supported countries, with a "Request your country" row for everywhere
 * else. `variant="settings"` renders the trigger as a Settings card.
 */
export function PopularityCountrySection({
  variant = 'filters',
}: {
  variant?: 'filters' | 'settings';
}) {
  const { colors } = useTheme();
  const country = usePopularityCountry();
  const current = supportedCountry(country);
  const setCountry = useMutation(api.countries.setPopularityCountry);
  const [sheet, setSheet] = useState<Sheet>('none');

  const choose = async (code: PopularityCountry) => {
    setSheet('none');
    if (code === country) return;
    trackEvent(Events.POPULARITY_COUNTRY_SET, { country: code, auto: false });
    try {
      await setCountry({ country: code });
    } catch (error) {
      Sentry.captureException(error);
    }
  };

  const settingsRow = (
    <Pressable
      onPress={() => setSheet('pick')}
      accessibilityRole="button"
      accessibilityLabel={`Popularity data: ${current.name}`}
      testID="settings-popularity-country-row"
    >
      {({ pressed }) => (
        <View style={[styles.settingsCard, pressed && styles.pressed]}>
          <Ionicons
            name="stats-chart-outline"
            size={22}
            color="#6B5B7B"
            style={styles.settingsIcon}
          />
          <View style={styles.flex}>
            <Text style={styles.settingsTitle}>Popularity data</Text>
            <Text style={styles.settingsSubtitle}>
              {current.flag} {current.name}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={22} color="#A89BB5" />
        </View>
      )}
    </Pressable>
  );

  return (
    <View style={styles.section}>
      {variant === 'settings' ? (
        settingsRow
      ) : (
        <>
          <Text style={styles.sectionTitle}>Popularity data</Text>
          <Pressable
            onPress={() => setSheet('pick')}
            accessibilityRole="button"
            accessibilityLabel={`Popularity data: ${current.name}. Change`}
            testID="popularity-country-row"
          >
            {({ pressed }) => (
              <View
                style={[
                  styles.card,
                  { borderColor: colors.border, shadowColor: colors.secondary },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.cardFlag}>{current.flag}</Text>
                <View style={styles.flex}>
                  <Text style={styles.rowTitle}>{current.name}</Text>
                  <Text style={styles.rowDetail}>{current.source}</Text>
                </View>
                <Text style={[styles.change, { color: colors.tabActive }]}>Change</Text>
              </View>
            )}
          </Pressable>
          <Text style={styles.caption}>
            Decides which names come up first and which country&apos;s rankings you see.
          </Text>
        </>
      )}

      <AnimatedBottomSheet
        visible={sheet === 'pick'}
        onClose={() => setSheet('none')}
        style={styles.sheet}
      >
        <View testID="popularity-country-sheet">
          <Text style={styles.sheetTitle}>Country</Text>
          <Text style={styles.sheetCopy}>
            Names that are popular in your country come up first, and charts show that
            country&apos;s rankings.
          </Text>
          <View style={styles.options}>
            {SUPPORTED_COUNTRIES.map((c) => {
              const selected = c.code === country;
              return (
                <Pressable
                  key={c.code}
                  onPress={() => choose(c.code)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${c.name}. ${c.source}`}
                  testID={`country-option-${c.code}`}
                >
                  {({ pressed }) => (
                    <View
                      style={[
                        styles.option,
                        selected && {
                          borderColor: colors.primary,
                          backgroundColor: colors.surfaceSubtle,
                        },
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={styles.optionFlag}>{c.flag}</Text>
                      <View style={styles.flex}>
                        <Text style={styles.rowTitle}>{c.name}</Text>
                        <Text style={styles.rowDetail}>{c.source}</Text>
                      </View>
                      <View style={[styles.radio, selected && { borderColor: colors.primary }]}>
                        {selected && (
                          <View style={[styles.radioDot, { backgroundColor: colors.primary }]} />
                        )}
                      </View>
                    </View>
                  )}
                </Pressable>
              );
            })}
            <Pressable
              onPress={() => setSheet('request')}
              accessibilityRole="button"
              accessibilityLabel="Request your country. Tell us where you are and we'll look into it"
              testID="country-request-row"
            >
              {({ pressed }) => (
                <View style={[styles.option, styles.requestRow, pressed && styles.pressed]}>
                  <View style={[styles.plus, { backgroundColor: colors.primaryLight }]}>
                    <Ionicons name="add" size={18} color={colors.tabActive} />
                  </View>
                  <View style={styles.flex}>
                    <Text style={styles.rowTitle}>Request your country</Text>
                    <Text style={styles.rowDetail}>
                      Tell us where you are and we&apos;ll look into it
                    </Text>
                  </View>
                </View>
              )}
            </Pressable>
          </View>
        </View>
      </AnimatedBottomSheet>

      <RequestCountrySheet visible={sheet === 'request'} onClose={() => setSheet('none')} />
    </View>
  );
}

function RequestCountrySheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { colors } = useTheme();
  const requestCountry = useMutation(api.countries.requestCountry);
  const [query, setQuery] = useState('');
  const [sent, setSent] = useState<string | null>(null);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return REQUESTABLE_COUNTRIES.filter((c) => !q || c.name.toLowerCase().includes(q));
  }, [query]);

  const send = async (code: string) => {
    setSent(code);
    trackEvent(Events.POPULARITY_COUNTRY_REQUESTED, { country: code });
    try {
      await requestCountry({ country: code });
    } catch (error) {
      Sentry.captureException(error);
    }
  };

  const close = () => {
    setQuery('');
    setSent(null);
    onClose();
  };

  return (
    <AnimatedBottomSheet visible={visible} onClose={close} style={styles.sheet}>
      <View testID="country-request-sheet">
        <Text style={styles.sheetTitle}>Request a country</Text>
        <Text style={styles.sheetCopy}>
          We add countries based on requests. Pick yours and we&apos;ll count it.
        </Text>
        <StyledInput
          icon="search"
          placeholder="Search countries"
          value={query}
          onChangeText={setQuery}
          onClear={() => setQuery('')}
          autoCorrect={false}
          testID="country-request-search"
        />
        <ScrollView style={styles.requestList} keyboardShouldPersistTaps="handled">
          <View style={styles.options}>
            {matches.map((c) => {
              const selected = c.code === sent;
              return (
                <Pressable
                  key={c.code}
                  onPress={() => send(c.code)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={c.name}
                  testID={`country-request-${c.code}`}
                >
                  {({ pressed }) => (
                    <View
                      style={[
                        styles.option,
                        styles.requestOption,
                        selected && {
                          borderColor: colors.primary,
                          backgroundColor: colors.surfaceSubtle,
                        },
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={styles.optionFlag}>{flagFor(c.code)}</Text>
                      <Text style={[styles.rowTitle, styles.flex]}>{c.name}</Text>
                      {selected && <Ionicons name="checkmark" size={20} color={colors.primary} />}
                    </View>
                  )}
                </Pressable>
              );
            })}
            {matches.length === 0 && (
              <Text style={styles.empty}>No match. Try another spelling.</Text>
            )}
          </View>
        </ScrollView>
        {sent && (
          <View
            style={[styles.thanks, { backgroundColor: colors.surfaceSubtle }]}
            testID="country-request-thanks"
          >
            <Text style={styles.thanksText}>
              <Text style={styles.thanksBold}>Request sent.</Text> Thanks for letting us know. Until
              then, you can use any of the countries above.
            </Text>
          </View>
        )}
        <View style={styles.done}>
          <GradientButton title="Done" onPress={close} />
        </View>
      </View>
    </AnimatedBottomSheet>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 12,
  },
  // Matches the other Settings cards (theme-picker-section.tsx).
  settingsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  settingsIcon: {
    marginRight: 12,
    alignSelf: 'flex-start',
  },
  settingsTitle: {
    fontSize: 18,
    fontFamily: Fonts?.sans,
    fontWeight: '600',
    color: '#2D1B4E',
  },
  settingsSubtitle: {
    fontSize: 14,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontFamily: Fonts?.title || 'Gabarito_800ExtraBold',
    color: '#2D1B4E',
  },
  flex: {
    flex: 1,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1.5,
    backgroundColor: '#fff',
    shadowOpacity: 0.07,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  cardFlag: {
    fontSize: 26,
  },
  pressed: {
    opacity: 0.7,
  },
  rowTitle: {
    fontSize: 16,
    fontFamily: Fonts?.sans,
    fontWeight: '700',
    color: '#2D1B4E',
  },
  rowDetail: {
    fontSize: 13,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    marginTop: 2,
  },
  change: {
    fontSize: 15,
    fontFamily: Fonts?.sans,
    fontWeight: '700',
  },
  caption: {
    fontSize: 13,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    lineHeight: 18,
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
  requestRow: {
    borderStyle: 'dashed',
  },
  plus: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  requestList: {
    maxHeight: 260,
    marginTop: 12,
  },
  requestOption: {
    paddingVertical: 12,
  },
  empty: {
    fontSize: 14,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    textAlign: 'center',
    paddingVertical: 16,
  },
  thanks: {
    borderRadius: 14,
    padding: 14,
    marginTop: 12,
  },
  thanksText: {
    fontSize: 14,
    fontFamily: Fonts?.sans,
    color: '#2D1B4E',
    lineHeight: 20,
  },
  thanksBold: {
    fontWeight: '700',
  },
  done: {
    marginTop: 16,
  },
});
