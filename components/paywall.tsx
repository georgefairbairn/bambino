import type { ReactNode } from 'react';
import { useState } from 'react';
import { Modal } from 'react-native';
import { PremiumStoryScreen } from '@/components/premium-story';
import { PremiumCelebration } from '@/components/premium-celebration';

interface PaywallProps {
  visible: boolean;
  onClose: () => void;
  trigger?: 'match_limit' | 'swipe_allowance' | 'profile';
  /** Shown above the title (the swipe limit's reset timer). */
  top?: ReactNode;
  /** Mid-task (the swipe limit): a "Not Now" button instead of the X. */
  notNow?: boolean;
  /** Bought or restored; onClose still follows once they leave the confirmation. */
  onPurchased?: () => void;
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
  notNow,
  onPurchased,
}: PaywallProps) {
  const [showCelebration, setShowCelebration] = useState(false);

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
          onPurchased={() => {
            onPurchased?.();
            setShowCelebration(true);
          }}
          onClose={onClose}
          onContinueFree={notNow ? onClose : undefined}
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
