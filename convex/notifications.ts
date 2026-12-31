import { v } from 'convex/values';
import {
  internalAction,
  internalMutation,
  internalQuery,
  type ActionCtx,
} from './_generated/server';
import { internal } from './_generated/api';
import { Id } from './_generated/dataModel';
import { reportError } from './sentry';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';

// Expo recommends giving Apple and Google 15 minutes before reading a receipt.
const RECEIPT_DELAY_MS = 15 * 60 * 1000;

/**
 * Expo answers HTTP 200 even when a single notification fails; the failure is
 * in the ticket (and, once Apple or Google has answered, in the receipt).
 */
type PushResult = {
  status?: string;
  id?: string;
  details?: { error?: string };
};

const PUSH_JSON_HEADERS = {
  Accept: 'application/json',
  'Accept-Encoding': 'gzip, deflate',
  'Content-Type': 'application/json',
};

export const getRecipientPushToken = internalQuery({
  args: {
    userId: v.id('users'),
  },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.userId);
    if (!user) return null;
    if (!user.pushToken) return null;
    return {
      token: user.pushToken,
      platform: user.pushTokenPlatform ?? null,
      // Absent = enabled; only an explicit false opts out (#229).
      enabled: user.pushNotificationsEnabled !== false,
    };
  },
});

/**
 * Forget a token Expo says is dead. Only if it's still the user's token: the
 * app may have registered a new one since. It registers again on next launch.
 */
export const clearPushToken = internalMutation({
  args: { userId: v.id('users'), token: v.string() },
  handler: async (ctx, args) => {
    const user = await ctx.db.get(args.userId);
    if (!user || user.pushToken !== args.token) return;
    await ctx.db.patch(user._id, { pushToken: undefined, pushTokenPlatform: undefined });
  },
});

/**
 * Handle a failed ticket or receipt. A dead token is normal (the app was
 * deleted), so it's cleared quietly; anything else is ours to fix. Expo's
 * `message` contains the push token, so only the error code is reported.
 */
async function handlePushFailure(
  ctx: ActionCtx,
  target: { userId: Id<'users'>; token: string },
  result: PushResult,
  stage: 'ticket' | 'receipt',
): Promise<string> {
  const code = result.details?.error ?? 'unknown';
  if (code === 'DeviceNotRegistered') {
    await ctx.runMutation(internal.notifications.clearPushToken, target);
  } else {
    await reportError(
      new Error(`Expo push ${stage} failed: ${code}`),
      'notifications:sendPushNotification',
      { stage, code },
    );
  }
  return code;
}

export const sendPushNotification = internalAction({
  args: {
    userId: v.id('users'),
    title: v.string(),
    body: v.string(),
    data: v.optional(v.any()),
  },
  handler: async (ctx, args): Promise<{ sent: boolean; reason?: string }> => {
    const recipient: {
      token: string;
      platform: 'ios' | 'android' | null;
      enabled: boolean;
    } | null = await ctx.runQuery(internal.notifications.getRecipientPushToken, {
      userId: args.userId as Id<'users'>,
    });

    if (!recipient) {
      return { sent: false, reason: 'no_token' };
    }

    // Respect the user's in-app notifications toggle (#229).
    if (!recipient.enabled) {
      return { sent: false, reason: 'disabled' };
    }

    try {
      const response = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: PUSH_JSON_HEADERS,
        body: JSON.stringify({
          to: recipient.token,
          title: args.title,
          body: args.body,
          data: args.data ?? {},
          sound: 'default',
          // The app's Android channel (hooks/use-push-registration.ts);
          // iOS ignores it.
          channelId: 'default',
        }),
      });

      if (!response.ok) {
        await reportError(
          new Error(`Expo push send failed: HTTP ${response.status}`),
          'notifications:sendPushNotification',
          { status: response.status },
        );
        return { sent: false, reason: `http_${response.status}` };
      }

      const body = (await response.json().catch(() => null)) as { data?: PushResult } | null;
      const ticket = body?.data;
      const target = { userId: args.userId, token: recipient.token };
      if (ticket?.status === 'error') {
        return { sent: false, reason: await handlePushFailure(ctx, target, ticket, 'ticket') };
      }
      if (ticket?.id) {
        await ctx.scheduler.runAfter(RECEIPT_DELAY_MS, internal.notifications.checkPushReceipt, {
          ...target,
          ticketId: ticket.id,
        });
      }

      return { sent: true };
    } catch (error) {
      await reportError(error, 'notifications:sendPushNotification');
      const message = error instanceof Error ? error.message : 'unknown_error';
      return { sent: false, reason: message };
    }
  },
});

/** Whether Apple or Google accepted a notification Expo took from us. */
export const checkPushReceipt = internalAction({
  args: { userId: v.id('users'), token: v.string(), ticketId: v.string() },
  handler: async (ctx, args): Promise<void> => {
    try {
      const response = await fetch(EXPO_RECEIPTS_URL, {
        method: 'POST',
        headers: PUSH_JSON_HEADERS,
        body: JSON.stringify({ ids: [args.ticketId] }),
      });
      if (!response.ok) {
        throw new Error(`Expo push receipt check failed: HTTP ${response.status}`);
      }
      const body = (await response.json()) as { data?: Record<string, PushResult> };
      const receipt = body.data?.[args.ticketId];
      if (receipt?.status !== 'error') return;
      await handlePushFailure(ctx, { userId: args.userId, token: args.token }, receipt, 'receipt');
    } catch (error) {
      await reportError(error, 'notifications:checkPushReceipt');
    }
  },
});
