import { useEffect, useRef, useState } from 'react';
import { Alert, AppState } from 'react-native';
import { usePurchases } from '@/hooks/use-purchases';
import { Events, trackEvent } from '@/lib/analytics';
import { useLatestRef } from '@/hooks/use-latest-ref';

/**
 * The buying side of every paywall layout: purchase, restore and Apple offer
 * codes, with their analytics. Shared by the Premium sheet and the animated
 * "Find a name you both love" screen (#674) so both behave the same.
 */
export function usePaywallActions({
  trigger,
  onPurchased,
  onRestored,
}: {
  trigger: string;
  /** A purchase or a redeemed code turned Premium on. */
  onPurchased: () => void;
  onRestored: () => void;
}) {
  const {
    packages,
    purchasePremium,
    restorePurchases,
    redeemOfferCode,
    refreshPremium,
    isLoading,
  } = usePurchases();
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [isCheckingCode, setIsCheckingCode] = useState(false);
  // Set while the person is in the App Store redeeming a code (#658).
  const awaitingCode = useRef(false);
  // The latest callback, so the AppState listener never calls a stale one.
  const purchasedRef = useLatestRef(onPurchased);

  // No hardcoded fallback: priceString is region-localized (e.g. CA$9.99), so
  // show no price until the real one resolves.
  const price = packages[0]?.product.priceString;
  const priceReady = price !== undefined;

  // How long the price took, and how long the screen was open, for analytics.
  const openedAt = useRef<number | null>(null);
  const priceWaitMs = useRef<number | null>(null);
  useEffect(() => {
    openedAt.current ??= Date.now();
    if (priceReady) priceWaitMs.current ??= Date.now() - openedAt.current;
  }, [priceReady]);

  /** Whether the Unlock button was usable, sent when someone leaves or taps buy. */
  const priceStats = () => {
    const waitMs = priceWaitMs.current;
    const openMs = openedAt.current === null ? 0 : Date.now() - openedAt.current;
    return {
      price_ready: waitMs !== null,
      ...(waitMs !== null && { price_wait_ms: waitMs }),
      seconds_open: Math.round(openMs / 1000),
    };
  };

  const ctaLabel = price ? `Unlock for ${price}` : 'Unlock';

  const purchase = async () => {
    setIsPurchasing(true);
    trackEvent(Events.PURCHASE_ATTEMPTED, { trigger, ...priceStats() });
    try {
      if (await purchasePremium()) {
        trackEvent(Events.PURCHASE_COMPLETED, { trigger });
        onPurchased();
      } else {
        trackEvent(Events.PURCHASE_FAILED, { trigger, reason: 'cancelled_or_failed' });
      }
    } finally {
      setIsPurchasing(false);
    }
  };

  const restore = async () => {
    setIsRestoring(true);
    try {
      if (await restorePurchases()) {
        trackEvent(Events.PURCHASE_RESTORED);
        onRestored();
        Alert.alert('Purchase restored', 'Premium is back on.');
      } else {
        Alert.alert('No purchase found', "We couldn't find an earlier purchase to restore.");
      }
    } finally {
      setIsRestoring(false);
    }
  };

  const redeemCode = async () => {
    trackEvent(Events.OFFER_CODE_TAPPED, { trigger });
    awaitingCode.current = await redeemOfferCode();
  };

  // Back from the App Store: if the code went through, Premium is on.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', async (state) => {
      if (state !== 'active' || !awaitingCode.current) return;
      awaitingCode.current = false;
      setIsCheckingCode(true);
      try {
        if (await refreshPremium()) {
          trackEvent(Events.OFFER_CODE_REDEEMED, { trigger });
          purchasedRef.current();
        }
      } finally {
        setIsCheckingCode(false);
      }
    });
    return () => subscription.remove();
  }, [refreshPremium, trigger]);

  return {
    price,
    ctaLabel,
    priceStats,
    hasPackages: packages.length > 0,
    isLoading,
    isPurchasing,
    isRestoring,
    isCheckingCode,
    busy: isPurchasing || isRestoring || isCheckingCode,
    purchase,
    restore,
    redeemCode,
  };
}
