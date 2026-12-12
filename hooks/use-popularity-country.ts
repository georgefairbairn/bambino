import { useEffect, useRef } from 'react';
import { Platform, Settings } from 'react-native';
import { useMutation, useQuery } from 'convex/react';
import * as Sentry from '@sentry/react-native';
import { api } from '@/convex/_generated/api';
import { getStorefrontCountry } from '@/hooks/use-purchases';
import { popularityCountryFrom, type PopularityCountry } from '@/constants/countries';
import { Events, trackEvent } from '@/lib/analytics';

/** The country whose popularity data the signed-in user sees ('us' until set). */
export function usePopularityCountry(): PopularityCountry {
  const user = useQuery(api.users.getCurrentUser);
  return user?.popularityCountry ?? 'us';
}

function deviceLocaleTag(): string | null {
  try {
    if (Platform.OS === 'ios') {
      // e.g. "en_AU": the region set in iOS Settings, whatever the language.
      const tag = Settings.get('AppleLocale');
      if (typeof tag === 'string') return tag;
    }
    return Intl.DateTimeFormat().resolvedOptions().locale ?? null;
  } catch {
    return null;
  }
}

/**
 * Fills in the user's popularity country once, from the App Store storefront
 * or the device region (no permission prompt). The server ignores this guess
 * if the user already has a country, so it never overrides their choice.
 */
export function useAutoPopularityCountry(user: { popularityCountry?: string } | null | undefined) {
  const setCountry = useMutation(api.countries.setPopularityCountry);
  const started = useRef(false);
  useEffect(() => {
    if (started.current || !user || user.popularityCountry !== undefined) return;
    started.current = true;
    void (async () => {
      const country = popularityCountryFrom(await getStorefrontCountry(), deviceLocaleTag());
      try {
        await setCountry({ country, auto: true });
        trackEvent(Events.POPULARITY_COUNTRY_SET, { country, auto: true });
      } catch (error) {
        Sentry.captureException(error);
      }
    })();
  }, [user, setCountry]);
}
