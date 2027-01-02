import { describe, expect, test } from 'vitest';
import { notificationRoute } from './notification-route';

describe('notificationRoute', () => {
  test('match and proposal notifications open Matches', () => {
    for (const type of [
      'match',
      'proposal',
      'proposal_replaced',
      'proposal_accepted',
      'proposal_declined',
      'chosen_cleared',
    ]) {
      expect(notificationRoute(type)).toBe('/(tabs)/matches');
    }
  });

  test('notifications about swiping open Explore', () => {
    expect(notificationRoute('partner_nudge')).toBe('/(tabs)/explore');
    expect(notificationRoute('swipes_back')).toBe('/(tabs)/explore');
  });

  test('anything else leaves the app where it is', () => {
    for (const type of ['partner_linked', 'from_a_newer_server', undefined, null, 7]) {
      expect(notificationRoute(type)).toBeNull();
    }
  });
});
