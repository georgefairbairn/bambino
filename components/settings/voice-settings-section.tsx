import { useCallback, useEffect, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useVoiceSettings } from '@/contexts/voice-settings-context';
import { useSkinTone } from '@/contexts/skin-tone-context';
import { BUTTON_TEXT, Fonts } from '@/constants/theme';
import { getAdultEmoji } from '@/constants/skin-tone';
import { useTheme } from '@/contexts/theme-context';
import { LoadingIndicator } from '@/components/ui/loading-indicator';
import { GradientButton } from '@/components/ui/gradient-button';
import { Events, trackEvent } from '@/lib/analytics';
import { playName, stopName, type VoiceAccent, type VoiceGender } from '@/lib/name-audio';

const SAMPLE_NAME = 'Oliver';

const ACCENTS: { value: VoiceAccent; flag: string; label: string }[] = [
  { value: 'us', flag: '🇺🇸', label: 'American' },
  { value: 'uk', flag: '🇬🇧', label: 'British' },
];

const GENDERS: { value: VoiceGender; label: string }[] = [
  { value: 'female', label: 'Female' },
  { value: 'male', label: 'Male' },
];

interface SegmentOption<T extends string> {
  value: T;
  emoji: string;
  label: string;
}

/** Two-way switch, styled like the gender filter in Filters. */
function Segment<T extends string>({
  options,
  value,
  onChange,
  testIDPrefix,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  testIDPrefix: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.segment, { backgroundColor: colors.surfaceSubtle }]}>
      {options.map((option) => {
        const isSelected = value === option.value;
        return (
          <Pressable
            key={option.value}
            testID={`${testIDPrefix}-${option.value}`}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            style={[styles.segmentOption, isSelected && styles.segmentOptionSelected]}
            onPress={() => onChange(option.value)}
          >
            <Text style={styles.segmentEmoji}>{option.emoji}</Text>
            <Text style={[styles.segmentLabel, isSelected && styles.segmentLabelSelected]}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function VoiceSettingsSection() {
  const { colors } = useTheme();
  const { skinTone } = useSkinTone();
  const { accent, gender, nameVoice, setAccent, setGender, isLoading } = useVoiceSettings();
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  useFocusEffect(
    useCallback(() => {
      return () => {
        setIsExpanded(false);
        void stopName();
      };
    }, []),
  );

  // A new pick stops the old preview, so the button never shows a stale state.
  useEffect(() => {
    void stopName();
  }, [nameVoice]);

  const handleAccent = useCallback(
    async (value: VoiceAccent) => {
      await setAccent(value);
      trackEvent(Events.VOICE_CHANGED, { voice_id: `${value}-${gender}` });
    },
    [setAccent, gender],
  );

  const handleGender = useCallback(
    async (value: VoiceGender) => {
      await setGender(value);
      trackEvent(Events.VOICE_CHANGED, { voice_id: `${accent}-${value}` });
    },
    [setGender, accent],
  );

  const handlePreview = useCallback(async () => {
    if (isPreviewing) {
      await stopName();
      return;
    }
    setIsPreviewing(true);
    await playName(nameVoice, { name: SAMPLE_NAME }, 'settings_preview', () =>
      setIsPreviewing(false),
    );
  }, [isPreviewing, nameVoice]);

  if (isLoading) {
    return (
      <View style={styles.container}>
        <Text style={styles.headerTitle}>Voice</Text>
        <View style={styles.loadingContainer}>
          <LoadingIndicator size="small" />
        </View>
      </View>
    );
  }

  const accentOption = ACCENTS.find((a) => a.value === accent)!;
  const genderOption = GENDERS.find((g) => g.value === gender)!;
  const summary = `${accentOption.flag} ${accentOption.label} · ${getAdultEmoji(gender, skinTone)} ${genderOption.label}`;

  return (
    <View style={styles.container}>
      <Pressable
        testID="voice-settings-header"
        style={styles.headerRow}
        onPress={() => setIsExpanded(!isExpanded)}
      >
        <Ionicons name="volume-medium" size={22} color="#6B5B7B" style={{ marginRight: 12 }} />
        <View style={styles.headerContent}>
          <Text style={styles.headerTitle}>Voice</Text>
          <Text style={styles.headerSubtitle}>{summary}</Text>
        </View>
        <Ionicons name={isExpanded ? 'chevron-up' : 'chevron-down'} size={22} color="#A89BB5" />
      </Pressable>

      {isExpanded && (
        <>
          <Text style={styles.groupLabel}>Accent</Text>
          <Segment
            testIDPrefix="voice-accent"
            value={accent}
            onChange={handleAccent}
            options={ACCENTS.map((a) => ({ value: a.value, emoji: a.flag, label: a.label }))}
          />

          <Text style={styles.groupLabel}>Voice</Text>
          <Segment
            testIDPrefix="voice-gender"
            value={gender}
            onChange={handleGender}
            options={GENDERS.map((g) => ({
              value: g.value,
              emoji: getAdultEmoji(g.value, skinTone),
              label: g.label,
            }))}
          />

          <View style={styles.previewButton}>
            <GradientButton
              testID="voice-preview"
              variant="secondary"
              icon={isPreviewing ? 'volume-high' : 'volume-medium'}
              title={`Hear "${SAMPLE_NAME}"`}
              onPress={handlePreview}
            />
          </View>

          <View style={[styles.infoNote, { backgroundColor: colors.surfaceSubtle }]}>
            <Ionicons name="information-circle" size={20} color="#6B5B7B" />
            <Text style={styles.infoNoteText}>
              If you can&apos;t hear the voice, check your phone isn&apos;t on silent.
            </Text>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 16,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  loadingContainer: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  headerContent: {
    flex: 1,
  },
  headerTitle: {
    fontSize: 18,
    fontFamily: Fonts?.sans,
    fontWeight: '600',
    color: '#2D1B4E',
  },
  headerSubtitle: {
    fontSize: 14,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    marginTop: 4,
  },
  groupLabel: {
    fontSize: 13,
    fontFamily: Fonts?.sans,
    fontWeight: '600',
    color: '#6B5B7B',
    marginTop: 16,
    marginBottom: 6,
  },
  segment: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 4,
  },
  segmentOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 8,
    gap: 6,
  },
  segmentOptionSelected: {
    backgroundColor: '#ffffff',
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  segmentEmoji: {
    fontSize: 16,
  },
  segmentLabel: {
    ...BUTTON_TEXT.pill,
    color: '#6B5B7B',
  },
  segmentLabelSelected: {
    color: '#2D1B4E',
  },
  previewButton: {
    marginTop: 16,
  },
  infoNote: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: 8,
  },
  infoNoteText: {
    flex: 1,
    fontSize: 14,
    fontFamily: Fonts?.sans,
    color: '#6B5B7B',
    lineHeight: 20,
  },
});
