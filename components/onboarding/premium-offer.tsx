import { useState } from 'react';
import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { PremiumCelebration } from '@/components/premium-celebration';
import { GradientBackground } from '@/components/ui/gradient-background';
import { PremiumStoryScreen, UnlockedStoryScreen, StoryProgress } from '@/components/premium-story';
import { PremiumOfferTable } from './premium-offer-table';
import { useEffectivePremium } from '@/hooks/use-effective-premium';
import { Events, isFlagOn, trackEvent } from '@/lib/analytics';

/**
 * Off switch for the Free / Premium table (#955): create this flag in PostHog
 * and turn it on to go back to the animated screen without an app update.
 */
const OLD_OFFER_FLAG = 'onboarding-offer-animated';

/**
 * The last onboarding step (#394): what Premium adds, side by side with free
 * (#955). Learn More opens the animated "Find a name you both love" screen
 * (#674). Free users choose to buy for both of them or carry on free; someone
 * who already has Premium (replaying onboarding from Settings) sees the
 * animated screen unlocked.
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

  // Bought here: the one Premium confirmation, then into the app (#686).
  const [celebrating, setCelebrating] = useState(false);

  const [learnMore, setLearnMore] = useState(false);
  // Read once, so the screen can't change under someone.
  const [oldOffer] = useState(() => isFlagOn(OLD_OFFER_FLAG));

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

  // Wait for Premium status, so a couple who already paid never sees a price.
  if (isLoading) return null;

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

  if (learnMore) {
    // Its own trigger, so the offer's own numbers stay comparable.
    return (
      <PremiumStoryScreen
        trigger="onboarding_learn_more"
        onPurchased={() => setCelebrating(true)}
        onBack={() => setLearnMore(false)}
      />
    );
  }

  if (oldOffer) {
    return (
      <PremiumStoryScreen
        trigger="onboarding"
        progress={progress}
        onPurchased={() => setCelebrating(true)}
        onContinueFree={() => finish('free')}
      />
    );
  }

  return (
    <PremiumOfferTable
      progress={progress}
      onPurchased={() => setCelebrating(true)}
      onLearnMore={() => setLearnMore(true)}
      onContinueFree={() => finish('free')}
    />
  );
}
