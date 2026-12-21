/**
 * The device's local calendar day as YYYY-MM-DD. The daily swipe allowance
 * (#394) is counted per local day, so it refills at the user's own midnight.
 */
export function localDayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Milliseconds from `now` until the next local midnight. */
export function msUntilLocalMidnight(now: Date = new Date()): number {
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  return midnight.getTime() - now.getTime();
}

/** "6h 12m", "12m", or "under a minute". */
export function formatCountdown(ms: number): string {
  const totalMinutes = Math.floor(ms / 60000);
  if (totalMinutes < 1) return 'under a minute';
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours > 0 ? `${hours}h ${minutes}m` : `${minutes}m`;
}

const REMINDER_HOUR = 10;

/** 10 AM on the next local day, when a used-up swipe allowance has refilled. */
export function swipesReminderTime(now: Date = new Date()): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, REMINDER_HOUR);
}
