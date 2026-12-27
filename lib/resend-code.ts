/** How long people wait before they can ask for another email code (#917). */
export const RESEND_CODE_WAIT_SECONDS = 30;

/**
 * Seconds until another code can be sent; 0 means now. Worked out from when the
 * last one went, not counted down, because timers stop while someone is in
 * their mail app looking for the code.
 */
export function secondsUntilResend(sentAt: number, now: number): number {
  const left = Math.ceil(RESEND_CODE_WAIT_SECONDS - (now - sentAt) / 1000);
  return Math.min(RESEND_CODE_WAIT_SECONDS, Math.max(0, left));
}
