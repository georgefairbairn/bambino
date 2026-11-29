// Deleting an account removes the Convex row before the Clerk user, so for a
// moment the account looks like one whose row went missing. While this is set,
// useStoreUser must not put the row back.
let inProgress = false;

export function setAccountDeletionInProgress(value: boolean) {
  inProgress = value;
}

export function isAccountDeletionInProgress() {
  return inProgress;
}
