import { describe, expect, test } from 'vitest';
import { secondsUntilResend } from './resend-code';

describe('secondsUntilResend', () => {
  const sentAt = 1_000_000;

  test('counts down whole seconds from 30', () => {
    expect(secondsUntilResend(sentAt, sentAt)).toBe(30);
    expect(secondsUntilResend(sentAt, sentAt + 5_500)).toBe(25);
    expect(secondsUntilResend(sentAt, sentAt + 29_001)).toBe(1);
  });

  test('is 0 once the wait is over, however long ago that was', () => {
    expect(secondsUntilResend(sentAt, sentAt + 30_000)).toBe(0);
    expect(secondsUntilResend(sentAt, sentAt + 600_000)).toBe(0);
  });

  test('never waits longer than 30 seconds if the clock is behind', () => {
    expect(secondsUntilResend(sentAt, sentAt - 5_000)).toBe(30);
  });
});
