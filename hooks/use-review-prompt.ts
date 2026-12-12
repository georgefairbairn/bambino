import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as StoreReview from 'expo-store-review';
import * as Sentry from '@sentry/react-native';
import { Events, trackEvent } from '@/lib/analytics';

// Our own record of when we've called Apple's review prompt. Apple shows it
// at most 3 times in 365 days and may silently show nothing, so we pace asks
// ourselves: at most MAX_ASKS_PER_YEAR, at least MIN_GAP_MS apart.
const LOG_KEY = 'bambino_review_prompt_log';
// When a match happened that we still want to ask about (ms timestamp).
const PENDING_MATCH_KEY = 'bambino_review_pending_match';
// Pre-2026-12 builds stored a single once-ever flag under this key.
const LEGACY_FLAG_KEY = 'bambino_review_prompted';

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_ASKS_PER_YEAR = 3;
const MIN_GAP_MS = 60 * DAY_MS;
const YEAR_MS = 365 * DAY_MS;

// Fire after the user has liked this many names. Deliberately NOT 10: the
// one-time partner-invite nudge fires at 10 likes on the same screen, and the
// two stacked on top of each other. Keep these thresholds apart.
const LIKE_THRESHOLD = 25;

// Don't ask the moment a match lands: give people time to look at the match
// and what it means first. The ask waits for a later session (app launch or
// return from background) at least this long after the match.
const MATCH_ASK_DELAY_MS = 60 * 60 * 1000;
// Let the screen settle before Apple's card appears.
const SESSION_START_DELAY_MS = 3000;

export type ReviewTrigger = 'likes' | 'match';

type Log = {
  /** Timestamps (ms) of every ask. */
  asks: number[];
  /** The 25-like ask is one-off; only matches can re-ask. */
  likesAsked: boolean;
};

async function loadLog(): Promise<Log> {
  const raw = await AsyncStorage.getItem(LOG_KEY);
  if (raw) {
    const parsed = JSON.parse(raw) as Partial<Log>;
    return {
      asks: Array.isArray(parsed.asks) ? parsed.asks.filter((t) => typeof t === 'number') : [],
      likesAsked: parsed.likesAsked === true,
    };
  }
  // Someone asked under the old once-ever rule: we don't know when, so count
  // it as now. That keeps the 60-day gap without blocking them for good.
  if (await AsyncStorage.getItem(LEGACY_FLAG_KEY)) {
    return { asks: [Date.now()], likesAsked: true };
  }
  return { asks: [], likesAsked: false };
}

/** Pure pacing rule, exported for reasoning about it in one place. */
export function canAsk(log: Log, trigger: ReviewTrigger, now: number): boolean {
  if (trigger === 'likes' && log.likesAsked) return false;
  const recent = log.asks.filter((t) => now - t < YEAR_MS);
  if (recent.length >= MAX_ASKS_PER_YEAR) return false;
  const last = recent.length ? Math.max(...recent) : null;
  return last === null || now - last >= MIN_GAP_MS;
}

let inFlight = false;

/**
 * Ask for an App Store rating with Apple's native card, if pacing allows.
 * Triggers: the 25th like (once), and a match from an earlier session
 * (repeatable, paced).
 */
export async function maybeRequestReview(
  trigger: ReviewTrigger,
  props?: Record<string, string | number | boolean>,
): Promise<void> {
  if (inFlight) return;
  inFlight = true;
  try {
    const log = await loadLog();
    const now = Date.now();
    if (!canAsk(log, trigger, now)) return;
    if (!(await StoreReview.isAvailableAsync())) return;
    // Save before requesting so a crash mid-prompt can't re-ask.
    const next: Log = {
      asks: [...log.asks.filter((t) => now - t < YEAR_MS), now],
      likesAsked: log.likesAsked || trigger === 'likes',
    };
    await AsyncStorage.setItem(LOG_KEY, JSON.stringify(next));
    await StoreReview.requestReview();
    trackEvent(Events.REVIEW_PROMPT_REQUESTED, {
      trigger,
      ask_number: next.asks.length,
      ...props,
    });
  } catch (err) {
    Sentry.captureException(err, { tags: { phase: 'review_prompt' } });
  } finally {
    inFlight = false;
  }
}

/** Remember a fresh match so a later session can ask about it. */
export async function queueMatchReview(): Promise<void> {
  try {
    // Keep the earliest pending match; a second match doesn't push it back.
    if (await AsyncStorage.getItem(PENDING_MATCH_KEY)) return;
    await AsyncStorage.setItem(PENDING_MATCH_KEY, String(Date.now()));
  } catch (err) {
    Sentry.captureException(err, { tags: { phase: 'review_prompt' } });
  }
}

async function askForPendingMatch(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_MATCH_KEY);
    if (!raw) return;
    const matchedAt = Number(raw);
    const age = Date.now() - matchedAt;
    if (Number.isFinite(matchedAt) && age < MATCH_ASK_DELAY_MS) return;
    // One pending match gets one shot: if pacing says no, drop it rather
    // than asking weeks later out of context.
    await AsyncStorage.removeItem(PENDING_MATCH_KEY);
    await maybeRequestReview('match', {
      hours_since_match: Number.isFinite(age) ? Math.round(age / (60 * 60 * 1000)) : -1,
    });
  } catch (err) {
    Sentry.captureException(err, { tags: { phase: 'review_prompt' } });
  }
}

/**
 * At the start of each session (mount, or the app coming back to the
 * foreground), ask about a match from an earlier session if there is one.
 */
export function useDeferredMatchReview() {
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void askForPendingMatch(), SESSION_START_DELAY_MS);
    };
    schedule();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') schedule();
      else if (timer) clearTimeout(timer);
    });
    return () => {
      if (timer) clearTimeout(timer);
      sub.remove();
    };
  }, []);
}

/** Fires the one-off 25-like ask as the like count crosses the threshold. */
export function useReviewPrompt(likedCount: number | undefined) {
  const attemptedRef = useRef(false);

  useEffect(() => {
    if (attemptedRef.current) return;
    if (likedCount === undefined || likedCount < LIKE_THRESHOLD) return;
    attemptedRef.current = true;
    void maybeRequestReview('likes', { like_count: likedCount });
  }, [likedCount]);
}
