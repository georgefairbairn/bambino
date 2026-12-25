import '@/global.css';

import * as Sentry from '@sentry/react-native';
import { ClerkProvider, useAuth, useUser } from '@clerk/clerk-expo';
import { tokenCache } from '@clerk/clerk-expo/token-cache';
import { AlfaSlabOne_400Regular } from '@expo-google-fonts/alfa-slab-one';
import {
  Gabarito_700Bold,
  Gabarito_800ExtraBold,
  Gabarito_900Black,
} from '@expo-google-fonts/gabarito';
import { ConvexProviderWithClerk } from 'convex/react-clerk';
import { ConvexReactClient } from 'convex/react';
import { useFonts } from 'expo-font';
import { Image as ExpoImage } from 'expo-image';
import { Slot } from 'expo-router';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Animated, Platform } from 'react-native';
import { cssInterop } from 'react-native-css-interop';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ThemeProvider, useTheme } from '@/contexts/theme-context';
import { VoiceSettingsProvider } from '@/contexts/voice-settings-context';
import { SkinToneProvider } from '@/contexts/skin-tone-context';
import { OnboardingProvider } from '@/contexts/onboarding-context';
import { ErrorBoundary } from '@/components/error-boundary';
import { LoadingScreen } from '@/components/ui/loading-screen';
import { OfflineBanner } from '@/components/ui/offline-banner';
import { IS_E2E_BUILD } from '@/lib/e2e';
import { initAnalytics } from '@/lib/analytics';
import { convexErrorTags } from '@/lib/convex-errors';

// Sentry release uniquely identifies a single build, not the marketing
// version. EAS auto-increments ios.buildNumber on every production build,
// so combining it with version gives "1.0.0+8", "1.0.0+9", etc. — letting
// "Resolved in next release" actually distinguish between builds and
// catch regressions that come back in a later build.
const sentryVersion = Constants.expoConfig?.version ?? '1.0.0';
const sentryBuildNumber =
  Platform.OS === 'android'
    ? Constants.expoConfig?.android?.versionCode?.toString()
    : Constants.expoConfig?.ios?.buildNumber;
const sentryRelease = sentryBuildNumber ? `${sentryVersion}+${sentryBuildNumber}` : sentryVersion;

Sentry.init({
  dsn: process.env.EXPO_PUBLIC_SENTRY_DSN,
  enabled: !__DEV__,
  release: sentryRelease,
  // E2E simulator builds share the store build's version, so give them their
  // own environment or their test-only errors land on the live release (#439).
  environment: __DEV__ ? 'development' : IS_E2E_BUILD ? 'e2e' : 'production',
  tracesSampleRate: 0.2,
  // Tag errors thrown by Convex functions so backend failures are searchable
  // with source:convex (#411).
  beforeSend(event) {
    for (const exception of event.exception?.values ?? []) {
      const tags = convexErrorTags(exception.value, exception.type);
      if (tags) {
        event.tags = { ...event.tags, ...tags };
        break;
      }
    }
    return event;
  },
});
// OTA updates keep the build's release name, so tag which update is running.
// The release watchdog (#372) uses these to tell a bad update from a bad build.
Sentry.setTag('expo-update-id', Updates.updateId ?? 'embedded');
Sentry.setTag('expo-is-embedded-update', String(Updates.isEmbeddedLaunch));
if (Updates.channel) Sentry.setTag('expo-channel', Updates.channel);

// Prevent splash screen from auto-hiding
SplashScreen.preventAutoHideAsync();

// Register cssInterop for components that need className support
cssInterop(ExpoImage, { className: 'style' });
cssInterop(Animated.Text, { className: 'style' });
cssInterop(Animated.View, { className: 'style' });

const publishableKey = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY!;
const convexUrl = process.env.EXPO_PUBLIC_CONVEX_URL!;

if (!publishableKey) {
  throw new Error('Missing EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY. Please set it in your .env file.');
}

if (!convexUrl) {
  throw new Error('Missing EXPO_PUBLIC_CONVEX_URL. Please set it in your .env file.');
}

const convex = new ConvexReactClient(convexUrl);

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    AlfaSlabOne_400Regular,
    Gabarito_700Bold,
    Gabarito_800ExtraBold,
    Gabarito_900Black,
  });

  useEffect(() => {
    initAnalytics();
  }, []);

  if (!fontsLoaded) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/* Outermost boundary — uses BareErrorFallback (no provider deps) so a
          crash in ClerkProvider/ThemeProvider itself can still render (#153). */}
      <ErrorBoundary>
        <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
          <ThemeProvider>
            {/* Inner themed boundary — when this catches, ThemeProvider is
                alive, so the fallback can use the user's theme (#153). */}
            <ErrorBoundary themed>
              <AuthGate>
                <OfflineBanner />
                <Slot />
              </AuthGate>
            </ErrorBoundary>
          </ThemeProvider>
        </ClerkProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}

function AuthGate({ children }: { children: React.ReactNode }) {
  const { isLoaded } = useAuth();
  const { user } = useUser();
  const { isLoading: themeLoading } = useTheme();
  const [animationDone, setAnimationDone] = useState(false);

  // Keep splash screen visible until theme loads from AsyncStorage
  useEffect(() => {
    if (!themeLoading) {
      SplashScreen.hideAsync();
    }
  }, [themeLoading]);

  if (themeLoading) return null;

  // Always show at least one full animation cycle on app launch. Hand off
  // without fading (fadeOnExit={false}): the tabs/swipe gates below render
  // their own LoadingScreen, and the shared bounce clock keeps them in-phase,
  // so an instant swap is seamless. Fading to blank here then snapping the
  // next loader back to full opacity is the flash we're removing.
  if (!animationDone) {
    return (
      <LoadingScreen
        isLoading={!isLoaded}
        onFinished={() => setAnimationDone(true)}
        fadeOnExit={false}
      />
    );
  }

  // Key the Convex provider + the user-scoped contexts on Clerk's user.id.
  // When A signs out and B signs in, this unmounts in-flight Convex
  // subscriptions and resets in-memory provider state so B can't see a
  // flash of A's data or inherit A's onboarding flag (#154, #175).
  return (
    <ConvexProviderWithClerk key={user?.id ?? 'anonymous'} client={convex} useAuth={useAuth}>
      <SkinToneProvider>
        <VoiceSettingsProvider>
          <OnboardingProvider>{children}</OnboardingProvider>
        </VoiceSettingsProvider>
      </SkinToneProvider>
    </ConvexProviderWithClerk>
  );
}
