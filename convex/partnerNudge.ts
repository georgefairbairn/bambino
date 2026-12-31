/**
 * "Blake liked 6 new names" (#968, George picked version A): a push to a
 * linked person who has been away for a day while their partner kept swiping.
 *
 * A cron runs once a day per part of the world, at an hour that is daytime
 * there. The server doesn't know anyone's time zone, so it goes by the
 * country setting (popularityCountry).
 */
import { v } from 'convex/values';
import { internal } from './_generated/api';
import { internalMutation, internalQuery } from './_generated/server';
import { maskFor } from './categories';
import { gendersFor } from './genderFilter';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** How long someone must have been away before a nudge. */
const QUIET_MS = DAY;
// Three days between nudges, less an hour so a cron that runs a few minutes
// earlier than last time doesn't push it to a fourth day.
const NUDGE_GAP_MS = 3 * DAY - HOUR;
/** Older likes aren't "new", and couples who both stopped are left alone. */
const NEW_LIKE_MS = 7 * DAY;

// Bounds on the reads for one person. Reaching them undercounts, no more.
const PARTNER_SWIPES_SCAN = 1500;
const MAX_NAMES_CHECKED = 100;

const regionValidator = v.union(v.literal('americas'), v.literal('australia'), v.literal('uk'));
type Region = typeof regionValidator.type;

function regionFor(country: 'us' | 'au' | 'gb' | 'ca' | 'ie' | undefined): Region {
  if (country === 'au') return 'australia';
  if (country === 'gb' || country === 'ie') return 'uk';
  return 'americas';
}

export function nudgeText(partnerName: string | undefined, count: number) {
  const who = partnerName?.trim() || 'Your partner';
  return count === 1
    ? { title: `${who} liked a new name`, body: 'Swipe to see if you like it too.' }
    : {
        title: `${who} liked ${count} new names`,
        body: 'Swipe to see if you like any of them too.',
      };
}

/** Cron entry: hand each linked person in the region to `nudgeOne`. */
export const run = internalMutation({
  args: { region: regionValidator },
  handler: async (ctx, { region }) => {
    const linked = await ctx.db
      .query('users')
      .withIndex('by_partner_id', (q) => q.gt('partnerId', undefined))
      .collect();
    for (const user of linked) {
      if (regionFor(user.popularityCountry) !== region) continue;
      if (!user.pushToken || user.pushNotificationsEnabled === false) continue;
      await ctx.scheduler.runAfter(0, internal.partnerNudge.nudgeOne, { userId: user._id });
    }
  },
});

/** Nudge one person if they've been away and their partner has new likes. */
export const nudgeOne = internalMutation({
  args: { userId: v.id('users') },
  handler: async (ctx, { userId }): Promise<number> => {
    const now = Date.now();
    const user = await ctx.db.get(userId);
    if (!user?.partnerId || !user.pushToken || user.pushNotificationsEnabled === false) return 0;
    // Every origin or category switched off: nothing would be there to swipe.
    if (user.originNone || user.categoryNone) return 0;

    // With notifications on, the app touches the user row on every launch
    // (setPushToken), so this also covers opening the app without swiping.
    if (user.updatedAt > now - QUIET_MS) return 0;
    const lastSwipe = await ctx.db
      .query('selections')
      .withIndex('by_user_updatedAt', (q) => q.eq('userId', userId))
      .order('desc')
      .first();
    if (lastSwipe && lastSwipe.updatedAt > now - QUIET_MS) return 0;

    const lastNudge = await ctx.db
      .query('partnerNudges')
      .withIndex('by_user', (q) => q.eq('userId', userId))
      .order('desc')
      .first();
    if (lastNudge && lastNudge.sentAt > now - NUDGE_GAP_MS) return 0;

    const partner = await ctx.db.get(user.partnerId);
    if (!partner || partner.partnerId !== userId) return 0;

    // Likes since the last nudge only, so the same names never nudge twice.
    const since = Math.max(now - NEW_LIKE_MS, lastNudge?.sentAt ?? 0);
    const partnerSwipes = await ctx.db
      .query('selections')
      .withIndex('by_user_createdAt', (q) => q.eq('userId', partner._id).gt('createdAt', since))
      .order('desc')
      .take(PARTNER_SWIPES_SCAN);

    // Count only names the swipe screen would show with this person's filters.
    const genders = gendersFor(user.genderFilter);
    const origins = user.originFilter?.length ? user.originFilter : null;
    const categories = user.categoryFilter?.length ? maskFor(user.categoryFilter) : null;
    const candidates = partnerSwipes
      .filter(
        (s) =>
          s.selectionType === 'like' &&
          (genders === null || (s.gender !== undefined && genders.includes(s.gender))) &&
          (origins === null || (s.origin !== undefined && origins.includes(s.origin))) &&
          (categories === null || ((s.categoryMask ?? 0) & categories) !== 0),
      )
      .slice(0, MAX_NAMES_CHECKED);
    const seen = await Promise.all(
      candidates.map((s) =>
        ctx.db
          .query('selections')
          .withIndex('by_user_name', (q) => q.eq('userId', userId).eq('nameId', s.nameId))
          .first(),
      ),
    );
    const count = seen.filter((s) => s === null).length;
    if (count === 0) return 0;

    await ctx.db.insert('partnerNudges', { userId, names: count, sentAt: now });
    await ctx.scheduler.runAfter(0, internal.notifications.sendPushNotification, {
      userId,
      ...nudgeText(partner.name, count),
      data: { type: 'partner_nudge' },
    });
    return count;
  },
});

/**
 * Did nudges bring people back? Counts only, so it's safe in a public log.
 * Nudges less than a day old are left out: their day isn't over.
 *
 * Run: npx convex run partnerNudge:readout
 */
export const readout = internalQuery({
  args: {},
  handler: async (ctx) => {
    const nudges = await ctx.db
      .query('partnerNudges')
      .filter((q) => q.lt(q.field('sentAt'), Date.now() - DAY))
      .take(500);
    let swipedWithinDay = 0;
    let matchedWithinDay = 0;
    for (const { userId, sentAt } of nudges) {
      const swipe = await ctx.db
        .query('selections')
        .withIndex('by_user_createdAt', (q) =>
          q
            .eq('userId', userId)
            .gt('createdAt', sentAt)
            .lt('createdAt', sentAt + DAY),
        )
        .first();
      if (!swipe) continue;
      swipedWithinDay++;
      const inDay = (m: { matchedAt: number }) =>
        m.matchedAt > sentAt && m.matchedAt < sentAt + DAY;
      const matches = [
        ...(await ctx.db
          .query('matches')
          .withIndex('by_user1', (q) => q.eq('user1Id', userId))
          .collect()),
        ...(await ctx.db
          .query('matches')
          .withIndex('by_user2', (q) => q.eq('user2Id', userId))
          .collect()),
      ];
      if (matches.some(inDay)) matchedWithinDay++;
    }
    return {
      nudges: nudges.length,
      people: new Set(nudges.map((n) => n.userId)).size,
      swipedWithinDay,
      matchedWithinDay,
    };
  },
});
