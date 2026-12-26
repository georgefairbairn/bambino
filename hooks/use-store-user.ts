import { isClerkAPIResponseError, useClerk, useUser } from '@clerk/clerk-expo';
import { useConvexAuth, useMutation, useQuery } from 'convex/react';
import { useCallback, useEffect } from 'react';
import * as Sentry from '@sentry/react-native';

import { api } from '@/convex/_generated/api';
import { Events, identifyUser, trackEvent } from '@/lib/analytics';
import { isAccountDeletionInProgress } from '@/lib/account-deletion';
import { forgetSignIn, rememberSignInEmail } from '@/lib/auth-handoff';
import { deviceLanguageProperties } from '@/lib/device-locale';
import { logMetaRegistration } from '@/lib/meta';
import { identifyPurchaser } from '@/hooks/use-purchases';

type ClerkUser = NonNullable<ReturnType<typeof useUser>['user']>;

function signUpMethod(user: ClerkUser): string {
  const provider = user.externalAccounts[0]?.provider;
  if (provider === 'google' || provider === 'apple') return provider;
  return 'email';
}

// How long the row may be missing before checking why, and between checks.
const MISSING_ROW_CHECK_MS = 5000;

export function useStoreUser() {
  const { isSignedIn, user } = useUser();
  const { signOut } = useClerk();
  const { isAuthenticated } = useConvexAuth();
  const createOrUpdateUser = useMutation(api.users.createOrUpdateUser);
  const convexUser = useQuery(api.users.getCurrentUser, isSignedIn ? {} : 'skip');

  const syncUser = useCallback(async () => {
    if (!user) return;
    try {
      const { created } = await createOrUpdateUser({
        email: user.primaryEmailAddress?.emailAddress ?? '',
        name: user.fullName ?? undefined,
        imageUrl: user.imageUrl ?? undefined,
      });
      // Only true for the call that inserted the row, so each account
      // counts as a sign-up once, whichever screen it signed up from. The
      // auth screens can't tell: Apple/Google SSO from Sign In creates new
      // accounts too, and from Sign Up can land on an existing one.
      if (created) {
        trackEvent(Events.SIGN_UP, { method: signUpMethod(user) });
        logMetaRegistration();
      }
    } catch (error) {
      Sentry.captureException(error);
    }
  }, [user, createOrUpdateUser]);

  useEffect(() => {
    if (!isSignedIn || !user) {
      return;
    }

    const email = user.primaryEmailAddress?.emailAddress ?? '';
    const name = user.fullName ?? undefined;

    Sentry.setUser({ id: user.id, email });
    identifyUser(user.id, {
      ...(email ? { email } : {}),
      ...deviceLanguageProperties(),
    });
    identifyPurchaser({ id: user.id, email, name });
    // Filled in on the "Welcome back" sign-in after the weekly sign-out (#890).
    if (email && user.passwordEnabled) void rememberSignInEmail(email);

    syncUser();
  }, [isSignedIn, user, syncUser]);

  // The tabs wait on the loader for this row, so one that stays missing has to be
  // resolved here: either creating it failed (try again), or the account was
  // deleted on another device (sign out). Clerk says which. `isAuthenticated`
  // rules out a lapsed token, which also makes getCurrentUser return null.
  const rowMissing = isAuthenticated && convexUser === null;
  useEffect(() => {
    if (!rowMissing || !user) return;
    const check = async () => {
      if (isAccountDeletionInProgress()) return;
      try {
        await user.reload();
      } catch (error) {
        const status = isClerkAPIResponseError(error) ? error.status : undefined;
        if (status === 401 || status === 404) {
          await forgetSignIn();
          await signOut().catch((err) => Sentry.captureException(err));
        }
        return;
      }
      if (!isAccountDeletionInProgress()) await syncUser();
    };
    const interval = setInterval(check, MISSING_ROW_CHECK_MS);
    return () => clearInterval(interval);
  }, [rowMissing, user, signOut, syncUser]);
}
