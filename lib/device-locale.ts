import { Platform, Settings } from 'react-native';

/**
 * The device's first preferred language as a BCP 47 tag, e.g. "fr-CA" or
 * "es-US". Used only to size demand for translations (#697); no prompt.
 */
export function deviceLanguageTag(): string | null {
  try {
    if (Platform.OS === 'ios') {
      // Preferred languages from iOS Settings, most preferred first.
      const langs = Settings.get('AppleLanguages');
      if (Array.isArray(langs) && typeof langs[0] === 'string') return langs[0];
    }
    return Intl.DateTimeFormat().resolvedOptions().locale ?? null;
  } catch {
    return null;
  }
}

/** Language and full tag as PostHog person properties. */
export function deviceLanguageProperties(): Record<string, string> {
  const tag = deviceLanguageTag();
  if (!tag) return {};
  const language = tag.split(/[-_]/)[0]?.toLowerCase();
  return {
    device_language_tag: tag.replace('_', '-'),
    ...(language ? { device_language: language } : {}),
  };
}
