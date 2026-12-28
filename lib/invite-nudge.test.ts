import { describe, expect, test, vi } from 'vitest';

vi.mock('@/constants/swipe', () => ({ REVIEW_LIKE_THRESHOLD: 25 }));

import { isInviteNudgeMoment } from './invite-nudge';

const reject = { type: 'reject' } as const;
const like = { type: 'like' } as const;

describe('isInviteNudgeMoment (#823)', () => {
  test('fires at swipe 40 with 3 likes, not before', () => {
    expect(isInviteNudgeMoment(reject, { liked: 3, total: 39 })).toBe(false);
    expect(isInviteNudgeMoment(reject, { liked: 3, total: 40 })).toBe(true);
  });

  test('past swipe 40 it waits for the 3rd like', () => {
    expect(isInviteNudgeMoment(reject, { liked: 2, total: 75 })).toBe(false);
    expect(isInviteNudgeMoment(like, { liked: 3, total: 76 })).toBe(true);
  });

  test('needs a swipe saved this session and loaded counts', () => {
    expect(isInviteNudgeMoment(null, { liked: 9, total: 90 })).toBe(false);
    expect(isInviteNudgeMoment(like, undefined)).toBe(false);
    expect(isInviteNudgeMoment(like, null)).toBe(false);
  });

  test('leaves the like that asks for a review alone, then fires on the next swipe', () => {
    expect(isInviteNudgeMoment(like, { liked: 25, total: 60 })).toBe(false);
    expect(isInviteNudgeMoment(reject, { liked: 25, total: 61 })).toBe(true);
  });
});
