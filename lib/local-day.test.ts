import { describe, expect, test } from 'vitest';
import { swipesReminderTime } from './local-day';

describe('swipes reminder time', () => {
  test('is 10 AM the next day', () => {
    expect(swipesReminderTime(new Date(2026, 11, 21, 21, 30))).toEqual(new Date(2026, 11, 22, 10));
  });

  test('just after midnight still waits for the next refill', () => {
    expect(swipesReminderTime(new Date(2026, 11, 21, 0, 5))).toEqual(new Date(2026, 11, 22, 10));
  });

  test('rolls over the end of the year', () => {
    expect(swipesReminderTime(new Date(2026, 11, 31, 12))).toEqual(new Date(2027, 0, 1, 10));
  });
});
