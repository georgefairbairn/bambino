import { useCallback, useEffect, useState } from 'react';
import { Share } from 'react-native';
import { useQuery } from 'convex/react';
import * as Sentry from '@sentry/react-native';
import { api } from '@/convex/_generated/api';
import { buildInviteMessage } from '@/constants/links';
import { Events, trackEvent } from '@/lib/analytics';
import { getPendingPartnerCode } from '@/lib/first-launch';
import { OnboardingScreens } from './onboarding-screens';
import { NameIdeasOffer } from './name-ideas-offer';
import { PremiumOffer } from './premium-offer';
import { JoinLink } from './join-link';

type Stage = 'loading' | 'carousel' | 'email' | 'offer' | 'link';

/**
 * Onboarding after sign-up (#394). New users: carousel ending on "works best
 * with two" (invite, enter a partner's code, or later), then an optional
 * Premium offer. Partners who
 * came with a code: a shorter carousel, then they're linked straight away.
 * New users are also asked about the weekly name-ideas email (#682).
 */
export function OnboardingFlow({ onComplete }: { onComplete: () => void }) {
  const [stage, setStage] = useState<Stage>('loading');
  const [pendingCode, setPendingCode] = useState<string | null>(null);
  // Chose "I Have a Code" on the last slide: no saved code, so JoinLink opens
  // on code entry.
  const [enteringCode, setEnteringCode] = useState(false);
  const partnerInfo = useQuery(api.partners.getPartnerInfo);

  useEffect(() => {
    getPendingPartnerCode().then((code) => {
      setPendingCode(code);
      setStage('carousel');
    });
  }, []);

  const handleInvite = useCallback(async () => {
    const shareCode = partnerInfo?.shareCode;
    if (!shareCode) return;
    try {
      const result = await Share.share({ message: buildInviteMessage(shareCode) });
      if (result.action === Share.sharedAction) {
        trackEvent(Events.PARTNER_CODE_SHARED, { source: 'onboarding' });
      }
    } catch (error) {
      Sentry.captureException(error);
    }
  }, [partnerInfo?.shareCode]);

  if (stage === 'loading') return null;

  if (stage === 'email') return <NameIdeasOffer onDone={() => setStage('offer')} />;

  if (stage === 'offer') return <PremiumOffer onDone={onComplete} />;

  if (stage === 'link' && pendingCode) return <JoinLink code={pendingCode} onDone={onComplete} />;

  if (stage === 'link' && enteringCode) {
    return (
      <JoinLink
        code=""
        onDone={onComplete}
        onSkip={() => {
          setEnteringCode(false);
          setStage('email');
        }}
      />
    );
  }

  return (
    <OnboardingScreens
      variant={pendingCode ? 'joining' : 'new'}
      onInvite={handleInvite}
      onHaveCode={() => {
        setEnteringCode(true);
        setStage('link');
      }}
      onComplete={() => setStage(pendingCode ? 'link' : 'email')}
    />
  );
}
