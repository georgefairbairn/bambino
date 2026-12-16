import { useQuery } from 'convex/react';
import { api } from '@/convex/_generated/api';
import { CelebrationModal } from '@/components/matches/celebration-modal';

/**
 * The one confirmation after buying Premium, wherever it was bought (Matches,
 * Profile, the swipe limit, onboarding or after linking). The story screen
 * they bought from already showed how it works, so this never replays it.
 */
export function PremiumCelebration({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const partnerInfo = useQuery(api.partners.getPartnerInfo);
  const partnerName = partnerInfo?.partner?.name;
  const covers = partnerName ? `you and ${partnerName}` : 'you and your partner';
  return (
    <CelebrationModal
      visible={visible}
      onClose={onClose}
      title="Bambino Premium"
      subtitle={`Premium is on for ${covers}.`}
      primaryButtonLabel="Start Exploring"
      onPrimaryPress={onClose}
      hideShare
      variant="premium"
    />
  );
}
