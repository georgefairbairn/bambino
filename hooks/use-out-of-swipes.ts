import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { localDayKey, msUntilLocalMidnight } from '@/lib/local-day';

/** Today's local day key, kept current across midnight and app resumes. */
function useLocalDayKey(): string {
  const [dayKey, setDayKey] = useState(() => localDayKey());
  useEffect(() => {
    const refresh = () => setDayKey(localDayKey());
    // A second past midnight, so the timer can't fire just before it.
    const timer = setTimeout(refresh, msUntilLocalMidnight() + 1000);
    // Timers don't run while the app is in the background.
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, [dayKey]);
  return dayKey;
}

/**
 * Whether a free user has no swipes left today (#921). Live: turns false at
 * local midnight, when linking adds bonus swipes, and when Premium starts.
 * `undefined` only until the first answer. After that a reload (a new day)
 * counts as not out; the server still refuses a swipe past the limit.
 */
export function useOutOfSwipes(): boolean | undefined {
  const allowance = useQuery(api.selections.getSwipeAllowance, { dayKey: useLocalDayKey() });
  const [answered, setAnswered] = useState(false);
  if (allowance !== undefined && !answered) setAnswered(true);

  if (allowance === undefined) return answered ? false : undefined;
  return allowance?.remaining === 0;
}
