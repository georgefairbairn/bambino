import { useEffect } from 'react';
import { PremiumStoryScreen } from '@/components/premium-story';
import { Events, trackEvent } from '@/lib/analytics';

/**
 * Optional Premium offer at the end of onboarding for new users (#394). Since
 * #674 it is the same animated "Find a name you both love" screen as the
 * Matches paywall, so the offer shows what Premium is for. One decision: buy
 * for both of you, or carry on free.
 */
export function PremiumOffer({ onDone }: { onDone: () => void }) {
  useEffect(() => {
    trackEvent(Events.PAYWALL_SHOWN, { trigger: 'onboarding' });
  }, []);

  const finish = (action: 'purchased' | 'free') => {
    trackEvent(Events.ONBOARDING_OFFER_ACTION, { action });
    onDone();
  };

  return (
    <PremiumStoryScreen
      trigger="onboarding"
      onPurchased={() => finish('purchased')}
      onContinueFree={() => finish('free')}
    />
  );
}
