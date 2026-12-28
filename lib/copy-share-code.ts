import { Alert } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Sentry from '@sentry/react-native';
import { Events, trackEvent } from '@/lib/analytics';

/** Every screen that shows the partner code, for funnel attribution. */
export type ShareCodeSource = 'settings' | 'matches_empty' | 'invite_nudge' | 'swipe_allowance';

/** Copies the partner code and says so. */
export async function copyShareCode(code: string, source: ShareCodeSource): Promise<void> {
  try {
    await Clipboard.setStringAsync(code);
    trackEvent(Events.PARTNER_CODE_COPIED, { source });
    Alert.alert('Code copied');
  } catch (err) {
    // Clipboard writes can fail (restricted device profile, sandbox). Don't
    // claim success when nothing landed on the clipboard (#223).
    Sentry.captureException(err, { tags: { flow: 'copy_share_code' } });
    Alert.alert("Couldn't copy", 'Tap and hold the code to copy it manually.');
  }
}
