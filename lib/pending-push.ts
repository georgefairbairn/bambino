import type { PushPrimingReason } from '@/components/push/push-priming-sheet';

export interface PendingPush {
  reason: PushPrimingReason;
  partnerName?: string | null;
}

// Onboarding renders before the tab tree's push-priming sheet exists, so an
// invite sent (or a link made) there asks for notifications once the tabs
// open instead.
let pending: PendingPush | null = null;

export function setPendingPush(next: PendingPush) {
  pending = next;
}

/** The ask onboarding left behind, once; clears itself. */
export function takePendingPush(): PendingPush | null {
  const next = pending;
  pending = null;
  return next;
}
