import { useEffect, useState } from 'react';
import { SignedIn, SignedOut, useClerk } from '@clerk/clerk-expo';
import { Redirect } from 'expo-router';

import { LoadingScreen } from '@/components/ui/loading-screen';
import { Events, trackEvent } from '@/lib/analytics';
import { isReturningDevice } from '@/lib/first-launch';

/**
 * Signed out: a phone that has never signed in gets the welcome screen (new
 * or joining a partner); one that has goes straight to sign-in (#394).
 */
function SignedOutRedirect() {
  const { client } = useClerk();
  const clerkLastStrategy = client?.lastAuthenticationStrategy;
  const [seenBefore, setSeenBefore] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    isReturningDevice(clerkLastStrategy).then((returning) => {
      if (cancelled) return;
      trackEvent(Events.SIGNED_OUT_LAUNCH, { returning });
      setSeenBefore(returning);
    });
    return () => {
      cancelled = true;
    };
  }, [clerkLastStrategy]);
  if (seenBefore === null) return null;
  return <Redirect href={seenBefore ? '/(auth)/sign-in' : '/(auth)/welcome'} />;
}

export default function Index() {
  // Paint the loader (not a blank screen) while the auth redirect resolves.
  // index.tsx is the active route for a beat after the root AuthGate hands off
  // and before (tabs)/_layout mounts its own loader. Rendering only <Redirect>
  // here left the bare navigator background showing — a white flash between the
  // two loading animations on cold launch. The shared bounce clock keeps this
  // loader in-phase with the one before and after it, so it reads as continuous.
  return (
    <>
      <LoadingScreen />
      <SignedIn>
        <Redirect href="/(tabs)/explore" />
      </SignedIn>
      <SignedOut>
        <SignedOutRedirect />
      </SignedOut>
    </>
  );
}
