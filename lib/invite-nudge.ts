import { REVIEW_LIKE_THRESHOLD } from '@/constants/swipe';

// Early enough that people see it before the 100-swipe limit, late enough
// that they have a few likes to show for it (#823).
export const NUDGE_MIN_SWIPES = 40;
export const NUDGE_MIN_LIKES = 3;

/** A swipe the server has saved since the swipe screen opened. */
export interface SavedSwipe {
  type: 'like' | 'reject';
}

/**
 * Whether the swipe just saved is the moment for the one-time partner invite:
 * swipe 40 with 3 or more likes, otherwise the 3rd like after that.
 *
 * Needs a saved swipe, so it never opens over the app's launch prompts or for
 * a swipe the daily limit refused. The like that triggers Apple's review card
 * is left alone; the next swipe qualifies instead.
 */
export function isInviteNudgeMoment(
  lastSwipe: SavedSwipe | null,
  counts: { liked: number; total: number } | null | undefined,
): boolean {
  if (!lastSwipe || !counts) return false;
  if (lastSwipe.type === 'like' && counts.liked === REVIEW_LIKE_THRESHOLD) return false;
  return counts.total >= NUDGE_MIN_SWIPES && counts.liked >= NUDGE_MIN_LIKES;
}
