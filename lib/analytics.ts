import PostHog from 'posthog-react-native';
import * as Updates from 'expo-updates';

let posthog: PostHog | null = null;

const POSTHOG_API_KEY = process.env.EXPO_PUBLIC_POSTHOG_API_KEY ?? '';
const POSTHOG_HOST = process.env.EXPO_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com';

export async function initAnalytics() {
  if (!POSTHOG_API_KEY || __DEV__) return;

  // An OTA update keeps the build's $app_version, so put the running update on
  // every event ('embedded' = the code inside the store build). An app property
  // rather than register(), because reset() on sign-out clears registered ones.
  const update = {
    ota_update: Updates.isEmbeddedLaunch ? 'embedded' : (Updates.updateId ?? 'embedded'),
  };

  posthog = new PostHog(POSTHOG_API_KEY, {
    host: POSTHOG_HOST,
    customAppProperties: (properties) => ({ ...properties, ...update }),
  });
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

/**
 * Whether a PostHog feature flag is on for this person. False until the flags
 * have loaded, or if the flag doesn't exist, so use flags to switch something
 * off (the everyday behaviour must be the one you get with no flag).
 */
export function isFlagOn(flag: string): boolean {
  return posthog?.isFeatureEnabled(flag) === true;
}

export function resetAnalytics() {
  posthog?.reset();
}

// Event taxonomy. Naming convention: object_past-tense-verb, snake_case.
export const Events = {
  // Auth & identity
  SIGN_IN: 'sign_in',
  SIGN_IN_FAILED: 'sign_in_failed',
  // layout: 'welcome_back' (only the way they signed in last time, #890) or
  // 'all'. OTHER_WAYS is the link from the first to the second.
  SIGN_IN_SCREEN_SHOWN: 'sign_in_screen_shown',
  SIGN_IN_OTHER_WAYS_TAPPED: 'sign_in_other_ways_tapped',
  SIGN_UP: 'sign_up',
  SIGN_UP_FAILED: 'sign_up_failed',
  // An email sign-up was sent its code (#917); SIGN_UP with method 'email'
  // follows if they get in. reason: 'first', or how they came to need another:
  // 'new_code_button', 'same_email_again' (Back to Sign Up, then Sign Up) or
  // 'changed_email'.
  SIGN_UP_CODE_SENT: 'sign_up_code_sent',
  // "No account for this email" card on sign-in -> Create Account.
  SIGN_IN_CREATE_ACCOUNT_TAPPED: 'sign_in_create_account_tapped',
  // "Forgot password?" sent a code (#876). A finished reset signs the person in,
  // so it sends SIGN_IN with via: 'password_reset'. FAILED says which step broke:
  // 'request' (sending the code), 'resend', 'code' or 'new_password'. resend on
  // REQUESTED: this code came from "Send a New Code" (#917).
  PASSWORD_RESET_REQUESTED: 'password_reset_requested',
  PASSWORD_RESET_FAILED: 'password_reset_failed',
  SIGNED_OUT: 'signed_out',
  // The app opened with nobody signed in. returning: this phone has signed in
  // before, so it opens on Sign In (true) rather than the welcome screen.
  SIGNED_OUT_LAUNCH: 'signed_out_launch',
  ACCOUNT_DELETED: 'account_deleted',

  // Onboarding
  ONBOARDING_STARTED: 'onboarding_started',
  ONBOARDING_SLIDE_ADVANCED: 'onboarding_slide_advanced',
  ONBOARDING_COMPLETED: 'onboarding_completed',

  // Swipe & matches
  NAME_SWIPED: 'name_swiped',
  // A name's pronunciation started playing: where (source), in which voice, and
  // whether it was our clip or the phone's fallback voice (playback).
  NAME_AUDIO_PLAYED: 'name_audio_played',
  // The name detail sheet opened; context is the screen it opened from
  // ('swipe' is the popularity sheet on the swipe card).
  NAME_DETAIL_OPENED: 'name_detail_opened',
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
  // The share sheet opened (INVITE_OPENED), then either a message went out
  // (PARTNER_CODE_SHARED, with the app it went through) or it was closed
  // (INVITE_CANCELLED). Before #725 some screens logged "shared" on cancel.
  INVITE_OPENED: 'invite_opened',
  PARTNER_CODE_SHARED: 'partner_code_shared',
  INVITE_CANCELLED: 'invite_cancelled',
  PARTNER_LINKED: 'partner_linked',
  LINK_CELEBRATION_ACTION: 'link_celebration_action',
  LINK_TOUR_STEP: 'link_tour_step',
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
  PAYWALL_DISMISSED: 'paywall_dismissed',
  PURCHASE_ATTEMPTED: 'purchase_attempted',
  PURCHASE_COMPLETED: 'purchase_completed',
  PURCHASE_FAILED: 'purchase_failed',
  PURCHASE_RESTORED: 'purchase_restored',
  OFFER_CODE_TAPPED: 'offer_code_tapped',
  OFFER_CODE_REDEEMED: 'offer_code_redeemed',

  // Match paywall
  MATCH_WALL_SHOWN: 'match_wall_shown',

  // Daily swipe allowance (#394)
  SWIPE_ALLOWANCE_REACHED: 'swipe_allowance_reached',
  SWIPE_ALLOWANCE_ACTION: 'swipe_allowance_action',
  WELCOME_PATH_CHOSEN: 'welcome_path_chosen',
  PARTNER_CODE_SAVED: 'partner_code_saved',
  AUTO_LINK_RESULT: 'auto_link_result',
  ONBOARDING_HAVE_CODE: 'onboarding_have_code',
  ONBOARDING_OFFER_ACTION: 'onboarding_offer_action',
  ONBOARDING_STEP_VIEWED: 'onboarding_step_viewed',
  // Name-ideas email opt-in from the app (#682)
  NAME_IDEAS_EMAIL_CHOICE: 'name_ideas_email_choice',
  NAME_IDEAS_EMAIL_TOGGLED: 'name_ideas_email_toggled',

  // Notifications. "prompt" is our own ask; "permission" is the system's.
  PUSH_PROMPT_SHOWN: 'push_prompt_shown',
  PUSH_PROMPT_DISMISSED: 'push_prompt_dismissed',
  PUSH_PERMISSION_REQUESTED: 'push_permission_requested',
  PUSH_PERMISSION_GRANTED: 'push_permission_granted',
  PUSH_PERMISSION_DENIED: 'push_permission_denied',
  NOTIFICATION_OPENED: 'notification_opened',

  // App Store reviews. "requested" means we called Apple's prompt; Apple
  // decides whether it actually shows, and never tells us.
  REVIEW_PROMPT_REQUESTED: 'review_prompt_requested',
  RATE_APP_TAPPED: 'rate_app_tapped',
} as const;
