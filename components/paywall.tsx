import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Modal } from 'react-native';
import { PremiumStoryScreen } from '@/components/premium-story';
import { PremiumCelebration } from '@/components/premium-celebration';
import { trackEvent, Events } from '@/lib/analytics';

interface PaywallProps {
  visible: boolean;
  onClose: () => void;
  trigger?: 'match_limit' | 'swipe_allowance' | 'profile';
  /** Shown above the title (the swipe limit's reset timer). */
  top?: ReactNode;
  /** Mid-task (the swipe limit): a "Not Now" button instead of the X. */
  dismissLabel?: string;
}

/**
 * The Premium paywall: the full-height "Find a name you both love" story
 * (#674), the same screen everywhere (Matches, Profile, the swipe limit).
 * After buying, the one Premium confirmation, then back to where they were.
 */
export function Paywall({
  visible,
  onClose,
  trigger = 'match_limit',
  top,
  dismissLabel,
}: PaywallProps) {
  const [showCelebration, setShowCelebration] = useState(false);

  useEffect(() => {
    if (visible) trackEvent(Events.PAYWALL_SHOWN, { trigger });
  }, [visible, trigger]);

  return (
    <>
      <Modal
        visible={visible && !showCelebration}
        animationType="slide"
        presentationStyle="fullScreen"
        onRequestClose={onClose}
      >
        <PremiumStoryScreen
          trigger={trigger}
          top={top}
          onPurchased={() => setShowCelebration(true)}
          onClose={onClose}
          onContinueFree={dismissLabel ? onClose : undefined}
          continueLabel={dismissLabel}
        />
      </Modal>
      <PremiumCelebration
        visible={showCelebration}
        onClose={() => {
          setShowCelebration(false);
          onClose();
        }}
      />
    </>
  );
}
