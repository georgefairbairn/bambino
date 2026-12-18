import { existsSync } from 'node:fs';
import type { ExpoConfig } from 'expo/config';

const APP_ENV = process.env.APP_ENV ?? 'development';
const isProduction = APP_ENV === 'production';
// e2e simulator builds only (eas.json profile e2e-test).
const isE2E = process.env.EXPO_PUBLIC_E2E === '1';
if (isE2E && isProduction) {
  throw new Error('EXPO_PUBLIC_E2E must never be set for production builds');
}

// Meta app for install attribution on the Instagram ads. Not secrets: both
// ship in Info.plist. Development builds don't auto-log, so test installs
// stay out of Meta's numbers.
const META_APP_ID = '1440578105795075';
const META_CLIENT_TOKEN = 'cf4ca6a301387f47bb261d100be120fb';

// Android push goes through Firebase Cloud Messaging, which needs the Firebase
// project's google-services.json (#573). EAS builds can pass it as the file
// env var GOOGLE_SERVICES_JSON; otherwise it's the committed file. Until one
// exists, Android builds leave push off instead of failing to get a token.
const GOOGLE_SERVICES_FILE =
  process.env.GOOGLE_SERVICES_JSON ??
  (existsSync('./google-services.json') ? './google-services.json' : undefined);

const config: ExpoConfig = {
  name: 'Bambino',
  slug: 'bambino',
  version: '1.6.0',
  orientation: 'portrait',
  icon: './assets/images/icon.png',
  scheme: 'bambino',
  userInterfaceStyle: 'automatic',
  // Root view colour behind the JS app (expo-system-ui): Mint, not the
  // system black, so nothing dark shows as the splash fades out.
  backgroundColor: '#E5FBED',
  // Over-the-air JS updates (#371). The fingerprint runtime version changes
  // whenever native code does, so an update only reaches builds that can run
  // it; native changes still need a store build. Release charter has the
  // publish and rollback steps.
  runtimeVersion: { policy: 'fingerprint' },
  updates: {
    url: 'https://u.expo.dev/83a067c0-5e5c-422f-a89b-9d308f82389a',
    // e2e builds test the code they were built from, never a published update.
    enabled: !isE2E,
    checkAutomatically: 'ON_LOAD',
    // Launch straight away with what's on the device; a new update downloads
    // in the background and applies on the next launch.
    fallbackToCacheTimeout: 0,
  },
  ios: {
    supportsTablet: false,
    bundleIdentifier: 'xyz.bambinobaby.app',
    usesAppleSignIn: true,
    infoPlist: {
      NSPhotoLibraryUsageDescription:
        'Bambino uses your photo library so you can choose a profile photo.',
      ITSAppUsesNonExemptEncryption: false,
    },
    privacyManifests: {
      NSPrivacyTracking: false,
      NSPrivacyTrackingDomains: [],
      // Standard API types used by React Native + JS engines. Listing them
      // explicitly so the generated file is correct even if prebuild starts
      // from a clean slate. The plugin de-dupes if the platform also adds them.
      NSPrivacyAccessedAPITypes: [
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp',
          NSPrivacyAccessedAPITypeReasons: ['C617.1', '0A2A.1', '3B52.1'],
        },
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults',
          NSPrivacyAccessedAPITypeReasons: ['CA92.1'],
        },
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime',
          NSPrivacyAccessedAPITypeReasons: ['35F9.1'],
        },
        {
          NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace',
          NSPrivacyAccessedAPITypeReasons: ['E174.1', '85F4.1'],
        },
      ],
      // Must mirror the App Store Connect "App Privacy" questionnaire.
      // All entries linked to user identity, none used for tracking.
      NSPrivacyCollectedDataTypes: [
        {
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeName',
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        },
        {
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeEmailAddress',
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: [
            'NSPrivacyCollectedDataTypePurposeAppFunctionality',
            'NSPrivacyCollectedDataTypePurposeAnalytics',
          ],
        },
        {
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypePhotosorVideos',
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        },
        {
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeCustomerSupport',
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        },
        {
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeOtherUserContent',
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        },
        {
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeUserID',
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: [
            'NSPrivacyCollectedDataTypePurposeAppFunctionality',
            'NSPrivacyCollectedDataTypePurposeAnalytics',
          ],
        },
        {
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeProductInteraction',
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          // Developer advertising: installs and sign-ups go to Meta to measure
          // our own ads (#346).
          NSPrivacyCollectedDataTypePurposes: [
            'NSPrivacyCollectedDataTypePurposeAnalytics',
            'NSPrivacyCollectedDataTypePurposeDeveloperAdvertising',
          ],
        },
        {
          // Meta's SDK sends a device identifier with those events. No ATT
          // prompt, so no advertising ID and no tracking (#346).
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeDeviceID',
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: [
            'NSPrivacyCollectedDataTypePurposeDeveloperAdvertising',
          ],
        },
        {
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeCrashData',
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        },
        {
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypePerformanceData',
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        },
        {
          NSPrivacyCollectedDataType: 'NSPrivacyCollectedDataTypeOtherDiagnosticData',
          NSPrivacyCollectedDataTypeLinked: true,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: ['NSPrivacyCollectedDataTypePurposeAppFunctionality'],
        },
      ],
    },
  },
  android: {
    adaptiveIcon: {
      backgroundColor: '#E6F4FE',
      foregroundImage: './assets/images/android-icon-foreground.png',
      backgroundImage: './assets/images/android-icon-background.png',
      monochromeImage: './assets/images/android-icon-monochrome.png',
    },
    predictiveBackGestureEnabled: false,
    package: 'xyz.bambinobaby.app',
    ...(GOOGLE_SERVICES_FILE ? { googleServicesFile: GOOGLE_SERVICES_FILE } : {}),
  },
  plugins: [
    'expo-router',
    [
      'expo-splash-screen',
      {
        // The "bambino" wordmark in the loader's font, size (36pt) and colour,
        // on the Mint loading background, so launch hands straight over to the
        // bouncing loader. The image used to be Expo's template grid on black
        // in dark mode, which showed as a dark "blueprint" flash.
        image: './assets/images/splash-icon.png',
        imageWidth: 168,
        resizeMode: 'contain',
        backgroundColor: '#E5FBED',
        dark: {
          image: './assets/images/splash-icon.png',
          backgroundColor: '#D4F8E3',
        },
      },
    ],
    // Suppress NSFaceIDUsageDescription — we don't use Face-ID-gated SecureStore items (#217).
    ['expo-secure-store', { faceIDPermission: false }],
    'expo-web-browser',
    // aps-environment must match the build channel, else production push tokens
    // are silently invalid (#155). APP_ENV is set per-profile in eas.json.
    ['expo-notifications', { mode: isProduction ? 'production' : 'development' }],
    'expo-apple-authentication',
    // expo-audio plays the pre-generated name clips (#764). Playback only: no
    // microphone permission, no background audio mode.
    [
      'expo-audio',
      { microphonePermission: false, recordAudioAndroid: false, enableBackgroundPlayback: false },
    ],
    // expo-image-picker is auto-applied via the package; declare it explicitly
    // so we can suppress NSCameraUsageDescription / NSMicrophoneUsageDescription
    // (we only use the photo-library picker, not camera or video) (#217).
    [
      'expo-image-picker',
      {
        cameraPermission: false,
        microphonePermission: false,
      },
    ],
    // Don't add the exp+bambino URL scheme to production binaries — it's only
    // useful for Expo Go in dev (#218).
    ['expo-dev-client', { addGeneratedScheme: !isProduction }],
    [
      '@sentry/react-native/expo',
      {
        organization: 'george-k5',
        project: 'bambino',
      },
    ],
    [
      'react-native-fbsdk-next',
      {
        appID: META_APP_ID,
        clientToken: META_CLIENT_TOKEN,
        displayName: 'Bambino',
        scheme: `fb${META_APP_ID}`,
        // No ATT prompt: Meta attributes installs through SKAdNetwork, which
        // needs no permission.
        iosUserTrackingPermission: false,
        advertiserIDCollectionEnabled: false,
        autoLogAppEventsEnabled: APP_ENV !== 'development',
        isAutoInitEnabled: true,
      },
    ],
    // Lets e2e builds buy from RevenueCat's Test Store (#370).
    // Xcode 27 won't build pods that target iOS < 15; see the plugin (#430).
    './plugins/with-pod-deployment-target',
    ...(isE2E ? ['./plugins/with-e2e-test-store'] : []),
  ],
  experiments: {
    typedRoutes: true,
    reactCompiler: true,
  },
  extra: {
    router: {},
    // Read by hooks/use-push-registration.ts: Android push needs FCM (#573).
    // Only set when there is a file: extra is part of the OTA fingerprint, and
    // an always-present key changed iOS's runtime from the 1.5.0 build's.
    ...(GOOGLE_SERVICES_FILE ? { androidPush: true } : {}),
    eas: {
      projectId: '83a067c0-5e5c-422f-a89b-9d308f82389a',
    },
  },
};

export default config;
