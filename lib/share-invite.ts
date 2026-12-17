import { Share } from 'react-native';
import * as Sentry from '@sentry/react-native';
import { buildInviteMessage } from '@/constants/links';
import { Events, trackEvent } from '@/lib/analytics';

/** Every screen that can send the partner invite, for funnel attribution. */
export type InviteSource =
  'onboarding' | 'swipe_allowance' | 'matches_empty' | 'invite_nudge' | 'settings';

/**
 * Opens the share sheet with the partner invite and reports what happened
 * (#725). Returns true only when the user actually sent it: iOS says so when
 * they pick an app and finish, Android whenever they pick an app.
 *
 * One place for it because the call sites had drifted: three of five logged
 * partner_code_shared even when the sheet was cancelled, and one had no
 * source, so the invite funnel couldn't be trusted.
 */
export async function shareInvite(shareCode: string, source: InviteSource): Promise<boolean> {
  trackEvent(Events.INVITE_OPENED, { source });
  try {
    const result = await Share.share({ message: buildInviteMessage(shareCode) });
    if (result.action === Share.sharedAction) {
      const props: Record<string, string> = { source };
      // iOS names the app it went through (Messages, WhatsApp...).
      if (result.activityType) props.activity_type = result.activityType;
      trackEvent(Events.PARTNER_CODE_SHARED, props);
      return true;
    }
    trackEvent(Events.INVITE_CANCELLED, { source });
    return false;
  } catch (error) {
    Sentry.captureException(error, { tags: { flow: 'share_invite' } });
    return false;
  }
}

// Onboarding renders before the tab tree's push-priming sheet exists, so an
// invite sent there asks for notifications once the tabs open instead.
let invitePushPending = false;

export function markInvitePushPending() {
  invitePushPending = true;
}

/** True once after an onboarding invite; clears itself. */
export function takeInvitePushPending(): boolean {
  const pending = invitePushPending;
  invitePushPending = false;
  return pending;
}
