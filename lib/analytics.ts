import { Platform, Settings } from 'react-native';
import PostHog from 'posthog-react-native';

let posthog: PostHog | null = null;

const POSTHOG_API_KEY = process.env.EXPO_PUBLIC_POSTHOG_API_KEY ?? '';
const POSTHOG_HOST = process.env.EXPO_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com';

export async function initAnalytics() {
  if (!POSTHOG_API_KEY || __DEV__) return;

  posthog = new PostHog(POSTHOG_API_KEY, {
    host: POSTHOG_HOST,
  });

  // Sent with every event so we can see how many users have their phone in
  // another language (e.g. Spanish) before deciding to translate the app.
  const language = deviceLanguage();
  if (language) {
    void posthog.register({
      device_language: language.split('-')[0] ?? language,
      device_language_tag: language,
    });
  }
}

/** The phone's preferred language as a BCP 47 tag, e.g. "es-US" or "en-AU". */
export function deviceLanguage(): string | null {
  try {
    if (Platform.OS === 'ios') {
      const languages = Settings.get('AppleLanguages');
      if (Array.isArray(languages) && typeof languages[0] === 'string') return languages[0];
    }
    return Intl.DateTimeFormat().resolvedOptions().locale ?? null;
  } catch {
    return null;
  }
}

export function identifyUser(
  userId: string,
  properties?: Record<string, string | number | boolean>,
) {
  posthog?.identify(userId, properties);
}

export function trackEvent(event: string, properties?: Record<string, string | number | boolean>) {
  posthog?.capture(event, properties);
}

export function trackScreen(screenName: string) {
  posthog?.screen(screenName);
}

export function resetAnalytics() {
  posthog?.reset();
}

// Event taxonomy. Naming convention: object_past-tense-verb, snake_case.
export const Events = {
  // Auth & identity
  SIGN_IN: 'sign_in',
  SIGN_IN_FAILED: 'sign_in_failed',
  SIGN_UP: 'sign_up',
  SIGN_UP_FAILED: 'sign_up_failed',
  // "No account for this email" card on sign-in -> Create Account.
  SIGN_IN_CREATE_ACCOUNT_TAPPED: 'sign_in_create_account_tapped',
  SIGNED_OUT: 'signed_out',
  ACCOUNT_DELETED: 'account_deleted',

  // Onboarding
  ONBOARDING_STARTED: 'onboarding_started',
  ONBOARDING_SLIDE_ADVANCED: 'onboarding_slide_advanced',
  ONBOARDING_COMPLETED: 'onboarding_completed',

  // Swipe & matches
  NAME_SWIPED: 'name_swiped',
  MATCH_FOUND: 'match_found',
  MATCH_VIEWED: 'match_viewed',
  MATCH_FAVORITED: 'match_favorited',
  NAME_CHOSEN: 'name_chosen',
  MATCH_REMOVED: 'match_removed',
  PROPOSAL_SENT: 'proposal_sent',
  PROPOSAL_ACCEPTED: 'proposal_accepted',
  PROPOSAL_DECLINED: 'proposal_declined',
  PROPOSAL_WITHDRAWN: 'proposal_withdrawn',
  // Shared a chosen name or the match list outside the app (#594).
  NAMES_SHARED: 'names_shared',

  // Partner
  PARTNER_CODE_COPIED: 'partner_code_copied',
  PARTNER_CODE_SHARED: 'partner_code_shared',
  PARTNER_LINKED: 'partner_linked',
  PARTNER_UNLINKED: 'partner_unlinked',

  // Safety
  CONTENT_REPORTED: 'content_reported',

  // Settings
  THEME_CHANGED: 'theme_changed',
  SKIN_TONE_CHANGED: 'skin_tone_changed',
  VOICE_CHANGED: 'voice_changed',
  NOTIFICATIONS_TOGGLED: 'notifications_toggled',
  FILTERS_CHANGED: 'filters_changed',
  POPULARITY_COUNTRY_SET: 'popularity_country_set',
  POPULARITY_COUNTRY_REQUESTED: 'popularity_country_requested',

  // Filter discovery nudge
  FILTER_NUDGE_SHOWN: 'filter_nudge_shown',
  FILTER_NUDGE_TAPPED: 'filter_nudge_tapped',

  // Partner invite nudge
  INVITE_NUDGE_SHOWN: 'invite_nudge_shown',
  INVITE_NUDGE_DISMISSED: 'invite_nudge_dismissed',

  // Paywall & purchases
  PAYWALL_SHOWN: 'paywall_shown',
  PURCHASE_ATTEMPTED: 'purchase_attempted',
  PURCHASE_COMPLETED: 'purchase_completed',
  PURCHASE_FAILED: 'purchase_failed',
  PURCHASE_RESTORED: 'purchase_restored',

  // Match paywall
  MATCH_WALL_SHOWN: 'match_wall_shown',

  // Daily swipe allowance (#394)
  SWIPE_ALLOWANCE_REACHED: 'swipe_allowance_reached',
  SWIPE_ALLOWANCE_ACTION: 'swipe_allowance_action',
  WELCOME_PATH_CHOSEN: 'welcome_path_chosen',
  PARTNER_CODE_SAVED: 'partner_code_saved',
  AUTO_LINK_RESULT: 'auto_link_result',
  ONBOARDING_OFFER_ACTION: 'onboarding_offer_action',

  // Notifications
  PUSH_PERMISSION_REQUESTED: 'push_permission_requested',
  PUSH_PERMISSION_GRANTED: 'push_permission_granted',
  PUSH_PERMISSION_DENIED: 'push_permission_denied',

  // App Store reviews. "requested" means we called Apple's prompt; Apple
  // decides whether it actually shows, and never tells us.
  REVIEW_PROMPT_REQUESTED: 'review_prompt_requested',
  RATE_APP_TAPPED: 'rate_app_tapped',
} as const;
