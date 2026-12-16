import { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import * as Sentry from '@sentry/react-native';
import { api } from '@/convex/_generated/api';
import { useEffectivePremium } from '@/hooks/use-effective-premium';
import { usePushPrimingPrompt } from '@/contexts/push-priming-context';
import { PartnerLinkedModal } from './partner-linked-modal';

/**
 * Shows the "You're linked" screen and tour (#674) whenever this user has an
 * unseen link celebration: right after entering a code, or the next time the
 * code's owner opens the app. Mounted once, inside the tab tree.
 */
export function PartnerLinkedHost() {
  const celebration = useQuery(api.partners.getLinkCelebration);
  const me = useQuery(api.users.getCurrentUser);
  const { isPremium } = useEffectivePremium();
  const dismiss = useMutation(api.partners.dismissLinkCelebration);
  const unlink = useMutation(api.partners.unlinkPartner);
  const promptForPush = usePushPrimingPrompt();
  // Hide at once on close rather than waiting for the query to clear.
  const [closed, setClosed] = useState(false);

  const visible = !!celebration && !closed;

  const finish = async () => {
    setClosed(true);
    try {
      await dismiss();
    } catch (err) {
      Sentry.captureException(err, { tags: { flow: 'link_celebration' } });
    }
    setClosed(false);
  };

  return (
    <PartnerLinkedModal
      visible={visible}
      mode="celebration"
      me={{ name: me?.name, imageUrl: me?.imageUrl }}
      partnerName={celebration?.partnerName}
      partnerImageUrl={celebration?.partnerImageUrl}
      bonusSwipes={celebration?.bonusSwipes}
      partnerHasPremium={celebration?.partnerHasPremium}
      isPremium={isPremium}
      onWrongPerson={async () => {
        setClosed(true);
        try {
          // Unlinking clears the celebration on both sides.
          await unlink();
        } catch (err) {
          Sentry.captureException(err, { tags: { flow: 'link_celebration_unlink' } });
          await dismiss().catch(() => {});
        }
        setClosed(false);
      }}
      onClose={async () => {
        const name = celebration?.partnerName?.trim().split(/\s+/)[0] ?? null;
        await finish();
        // Now that matches mean something, ask about notifications.
        promptForPush('linked', name);
      }}
    />
  );
}
