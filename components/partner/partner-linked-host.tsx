import { useEffect, useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import * as Sentry from '@sentry/react-native';
import { api } from '@/convex/_generated/api';
import { useEffectivePremium } from '@/hooks/use-effective-premium';
import { usePushPrimingContext } from '@/contexts/push-priming-context';
import { Events, trackEvent } from '@/lib/analytics';
import { PartnerLinkedModal } from './partner-linked-modal';

/**
 * Shows the "You're linked" flow (#674) whenever this user has an unseen link
 * celebration: right after entering a code, or the next time the code's owner
 * opens the app. Now that matches mean something, it includes a step asking
 * for notifications (#822) unless they've already answered. Mounted once,
 * inside the tab tree.
 */
export function PartnerLinkedHost() {
  const celebration = useQuery(api.partners.getLinkCelebration);
  const me = useQuery(api.users.getCurrentUser);
  const { isPremium } = useEffectivePremium();
  const dismiss = useMutation(api.partners.dismissLinkCelebration);
  const { shouldPrime, allowPush, declinePush, isSheetBusy, holdSheet } = usePushPrimingContext();
  // Hide at once on close rather than waiting for the query to clear.
  const [closed, setClosed] = useState(false);
  // Settled before the flow opens and kept until it closes, so the step dots
  // don't change midway. null = not settled yet.
  const [askForPush, setAskForPush] = useState<boolean | null>(null);

  const pending = !!celebration && !closed;
  const visible = pending && askForPush !== null;
  // iOS can't present this and the notifications sheet at once: wait for the
  // sheet to go before opening, and keep it away while this is up.
  useEffect(() => {
    if (!pending || isSheetBusy || askForPush !== null) return;
    let cancelled = false;
    shouldPrime('linked').then((ask) => {
      if (!cancelled) setAskForPush(ask);
    });
    return () => {
      cancelled = true;
    };
  }, [pending, isSheetBusy, askForPush, shouldPrime]);
  useEffect(() => {
    holdSheet(visible);
    return () => holdSheet(false);
  }, [visible, holdSheet]);

  const finish = async () => {
    setClosed(true);
    try {
      await dismiss();
    } catch (err) {
      Sentry.captureException(err, { tags: { flow: 'link_celebration' } });
    }
    setAskForPush(null);
    setClosed(false);
  };

  return (
    <PartnerLinkedModal
      visible={visible}
      me={{ name: me?.name, imageUrl: me?.imageUrl }}
      partnerName={celebration?.partnerName}
      partnerImageUrl={celebration?.partnerImageUrl}
      isPremium={isPremium}
      askForPush={askForPush === true}
      onPushShown={() => trackEvent(Events.PUSH_PROMPT_SHOWN, { reason: 'linked' })}
      onAllowPush={() => allowPush('linked')}
      onDeclinePush={() => declinePush('linked')}
      onClose={finish}
    />
  );
}
