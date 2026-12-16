import { useEffect, useState } from 'react';
import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { PremiumCelebration } from '@/components/premium-celebration';
import { GradientBackground } from '@/components/ui/gradient-background';
import { PremiumStoryScreen, UnlockedStoryScreen, StoryProgress } from '@/components/premium-story';
import { useEffectivePremium } from '@/hooks/use-effective-premium';
import { Events, trackEvent } from '@/lib/analytics';

/**
 * The last onboarding step (#394): the animated "Find a name you both love"
 * screen (#674), the one explainer of matches, proposing and Premium. Free
 * users choose to buy for both of them or carry on free; someone who already
 * has Premium (replaying onboarding from Settings) sees it unlocked.
 */
export function PremiumOffer({
  onDone,
  progress,
}: {
  onDone: () => void;
  progress?: StoryProgress;
}) {
  const { isPremium, isLoading } = useEffectivePremium();
  const partnerInfo = useQuery(api.partners.getPartnerInfo);

  useEffect(() => {
    if (!isLoading && !isPremium) trackEvent(Events.PAYWALL_SHOWN, { trigger: 'onboarding' });
  }, [isLoading, isPremium]);

  // Bought here: the one Premium confirmation, then into the app (#686).
  const [celebrating, setCelebrating] = useState(false);

  const finish = (action: 'purchased' | 'free') => {
    trackEvent(Events.ONBOARDING_OFFER_ACTION, { action });
    onDone();
  };

  if (celebrating) {
    return (
      <>
        <GradientBackground animateEntrance={false}>{null}</GradientBackground>
        <PremiumCelebration visible onClose={() => finish('purchased')} />
      </>
    );
  }

  if (isPremium) {
    return (
      <UnlockedStoryScreen
        partnerName={partnerInfo?.partner?.name}
        buttonLabel="Start Swiping"
        progress={progress}
        onDone={onDone}
      />
    );
  }

  return (
    <PremiumStoryScreen
      trigger="onboarding"
      progress={progress}
      onPurchased={() => setCelebrating(true)}
      onContinueFree={() => finish('free')}
    />
  );
}
