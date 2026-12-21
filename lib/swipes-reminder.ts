import * as Notifications from 'expo-notifications';
import * as Sentry from '@sentry/react-native';
import { FREE_DAILY_SWIPES } from '@/constants/purchases';
import { localDayKey, swipesReminderTime } from '@/lib/local-day';

// One fixed id, so there is never more than one waiting.
const REMINDER_ID = 'swipes-back';

/**
 * "Your swipes are back", the morning after running out (#822). Scheduled on
 * the phone rather than pushed by the server: the allowance refills at the
 * phone's own midnight, and it still arrives offline.
 */
export async function scheduleSwipesReminder(): Promise<void> {
  try {
    await Notifications.scheduleNotificationAsync({
      identifier: REMINDER_ID,
      content: {
        title: 'Your swipes are back',
        body: `You have ${FREE_DAILY_SWIPES} free swipes today.`,
        sound: 'default',
        data: { type: 'swipes_back', scheduledOn: localDayKey() },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: swipesReminderTime(),
        // The same Android channel as every other notification.
        channelId: 'default',
      },
    });
  } catch (error) {
    Sentry.captureException(error, { tags: { flow: 'swipes_reminder' } });
  }
}

export async function cancelSwipesReminder(): Promise<void> {
  try {
    await Notifications.cancelScheduledNotificationAsync(REMINDER_ID);
  } catch (error) {
    Sentry.captureException(error, { tags: { flow: 'swipes_reminder' } });
  }
}

/** Back in the app on a later day, before the reminder: no need to send it. */
export async function cancelSwipesReminderIfBack(): Promise<void> {
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const reminder = scheduled.find((n) => n.identifier === REMINDER_ID);
    if (reminder && reminder.content.data?.scheduledOn !== localDayKey()) {
      await cancelSwipesReminder();
    }
  } catch (error) {
    Sentry.captureException(error, { tags: { flow: 'swipes_reminder' } });
  }
}
