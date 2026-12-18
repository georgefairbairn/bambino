import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Sentry from '@sentry/react-native';
import { usePopularityCountry } from '@/hooks/use-popularity-country';
import {
  defaultAccentFor,
  type NameVoice,
  type VoiceAccent,
  type VoiceGender,
} from '@/lib/name-audio';

// Which of the four pre-generated name voices to use (#764). The accent
// follows the popularity country until the user picks one.
const STORAGE_KEY = 'bambino_name_voice';

interface StoredVoice {
  accent?: VoiceAccent;
  gender?: VoiceGender;
}

interface VoiceSettingsContextValue {
  accent: VoiceAccent;
  gender: VoiceGender;
  nameVoice: NameVoice;
  setAccent: (accent: VoiceAccent) => Promise<void>;
  setGender: (gender: VoiceGender) => Promise<void>;
  isLoading: boolean;
}

const VoiceSettingsContext = createContext<VoiceSettingsContextValue | undefined>(undefined);

export function VoiceSettingsProvider({ children }: { children: React.ReactNode }) {
  const country = usePopularityCountry();
  const [stored, setStored] = useState<StoredVoice>({});
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw) setStored(JSON.parse(raw) as StoredVoice);
      })
      .catch((error) => Sentry.captureException(error))
      .finally(() => setIsLoading(false));
  }, []);

  const save = useCallback(async (next: StoredVoice) => {
    setStored(next);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch (error) {
      Sentry.captureException(error);
    }
  }, []);

  const accent = stored.accent ?? defaultAccentFor(country);
  const gender = stored.gender ?? 'female';

  const value = useMemo<VoiceSettingsContextValue>(
    () => ({
      accent,
      gender,
      nameVoice: `${accent}-${gender}`,
      setAccent: (a) => save({ ...stored, accent: a }),
      setGender: (g) => save({ ...stored, gender: g }),
      isLoading,
    }),
    [accent, gender, stored, save, isLoading],
  );

  return <VoiceSettingsContext.Provider value={value}>{children}</VoiceSettingsContext.Provider>;
}

export function useVoiceSettings() {
  const context = useContext(VoiceSettingsContext);
  if (context === undefined) {
    throw new Error('useVoiceSettings must be used within a VoiceSettingsProvider');
  }
  return context;
}
