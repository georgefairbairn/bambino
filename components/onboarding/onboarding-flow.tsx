import { useCallback, useEffect, useState } from 'react';
import { Modal, Platform } from 'react-native';
import { useMutation, useQuery } from 'convex/react';
import * as Sentry from '@sentry/react-native';
import { api } from '@/convex/_generated/api';
import { Events, trackEvent } from '@/lib/analytics';
import { getPendingPartnerCode } from '@/lib/first-launch';
import { setPendingPush } from '@/lib/pending-push';
import { shareInvite } from '@/lib/share-invite';
import { OnboardingScreens } from './onboarding-screens';
import { NameIdeasOffer } from './name-ideas-offer';
import { PremiumOffer } from './premium-offer';
import { JoinLink } from './join-link';

type Stage = 'loading' | 'carousel' | 'link' | 'email' | 'offer';

/**
 * Onboarding after sign-up (#394), one flow with step dots throughout:
 * - New users (4 steps): Swipe to Decide, "works best with two" (invite, enter
 *   a partner's code in a sheet, or later), the weekly name-ideas email (#682),
 *   then "Find a name you both love" (#674), the one explainer of matches,
 *   proposing and Premium.
 * - Partners who came with a code (3 steps): Swipe to Decide, linking with the
 *   saved code, then "Find a name you both love".
 * "How It Works" in Settings replays it.
 */
export function OnboardingFlow({ onComplete }: { onComplete: () => void }) {
  const [stage, setStage] = useState<Stage>('loading');
  const [pendingCode, setPendingCode] = useState<string | null>(null);
  const [codeSheet, setCodeSheet] = useState(false);
  const partnerInfo = useQuery(api.partners.getPartnerInfo);
  const dismissCelebration = useMutation(api.partners.dismissLinkCelebration);
  const linked = !!partnerInfo?.partner;
  const partnerFirstName = partnerInfo?.partner?.name?.trim().split(/\s+/)[0] || null;

  useEffect(() => {
    getPendingPartnerCode().then((code) => {
      setPendingCode(code);
      setStage('carousel');
    });
  }, []);

  const handleInvite = useCallback(async () => {
    const shareCode = partnerInfo?.shareCode;
    if (!shareCode) return;
    // Onboarding sits outside the push-priming sheet, so remember the invite
    // and ask for notifications once the tabs open (#725).
    if (await shareInvite(shareCode, 'onboarding')) setPendingPush({ reason: 'invite' });
  }, [partnerInfo?.shareCode]);

  // Onboarding already showed "Find a name you both love", so a link made
  // during it doesn't need the "You're linked" screens again afterwards. Those
  // hold the notifications ask, so leave that for when the tabs open (#822).
  const finish = useCallback(async () => {
    if (linked) {
      setPendingPush({ reason: 'linked', partnerName: partnerFirstName });
      try {
        await dismissCelebration();
      } catch (error) {
        Sentry.captureException(error);
      }
    }
    onComplete();
  }, [linked, partnerFirstName, dismissCelebration, onComplete]);

  // Carousel slides report via onboarding_slide_advanced; these are the
  // steps after it, so the funnel shows where people stop (#686).
  useEffect(() => {
    if (stage === 'link' || stage === 'email' || stage === 'offer') {
      trackEvent(Events.ONBOARDING_STEP_VIEWED, { step: stage, joining: !!pendingCode, linked });
    }
    // Once per stage; linked/joining are context only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  if (stage === 'loading') return null;

  const joining = !!pendingCode;
  const steps = joining ? 3 : 4;
  const storyStep = { count: steps, index: steps - 1 };

  if (stage === 'link' && pendingCode) {
    return (
      <JoinLink
        code={pendingCode}
        progress={{ count: steps, index: 1 }}
        onDone={() => setStage('offer')}
      />
    );
  }

  if (stage === 'email') {
    return (
      <NameIdeasOffer progress={{ count: steps, index: 2 }} onDone={() => setStage('offer')} />
    );
  }

  if (stage === 'offer') return <PremiumOffer progress={storyStep} onDone={finish} />;

  return (
    <>
      <OnboardingScreens
        variant={joining ? 'joining' : 'new'}
        stepCount={steps}
        linked={linked}
        onInvite={handleInvite}
        onHaveCode={() => setCodeSheet(true)}
        onComplete={() => setStage(joining ? 'link' : 'email')}
      />
      {/* "I Have a Code": a sheet over the step, so dragging it down (or
          Cancel) goes straight back. Linking closes it and the step shows
          who they're linked with. */}
      <Modal
        visible={codeSheet}
        animationType="slide"
        presentationStyle={Platform.OS === 'ios' ? 'pageSheet' : undefined}
        onRequestClose={() => setCodeSheet(false)}
      >
        <JoinLink
          code=""
          variant="sheet"
          onDone={() => setCodeSheet(false)}
          onSkip={() => setCodeSheet(false)}
        />
      </Modal>
    </>
  );
}
