import { useEffect, useState, useCallback } from 'react';
import { Linking, Platform } from 'react-native';
import Purchases, { PurchasesPackage, CustomerInfo, LOG_LEVEL } from 'react-native-purchases';
import { useAction } from 'convex/react';
import * as Sentry from '@sentry/react-native';
import { api } from '@/convex/_generated/api';
import { ENTITLEMENT_ID } from '@/constants/purchases';
import { getMetaAnonymousID } from '@/lib/meta';

// RevenueCat has one public key per store. The e2e Test Store key works on
// both platforms, so e2e builds use it on Android too. Otherwise Android uses
// the Play Store app's public SDK key (#575). It's public by design, and keeping
// it in code means `eas update` bundles get it as well as store builds.
const PLAY_STORE_KEY = 'goog_XnnEPNRtmPJCSveXNiiNIPCYakE';
const IOS_KEY = process.env.EXPO_PUBLIC_REVENUECAT_API_KEY ?? '';
const ANDROID_KEY =
  process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY ??
  (process.env.EXPO_PUBLIC_E2E === '1' ? IOS_KEY : PLAY_STORE_KEY);
const REVENUECAT_API_KEY = Platform.OS === 'android' ? ANDROID_KEY : IOS_KEY;

let isConfigured = false;

/**
 * Apple's offer-code redemption page for Bambino. RevenueCat's in-app sheet
 * uses StoreKit 1's presentCodeRedemptionSheet, which Apple documents for
 * subscription codes only, so codes for our one-time Premium purchase are
 * redeemed in the App Store and picked up when the person comes back (#658).
 */
const OFFER_CODE_REDEEM_URL = 'https://apps.apple.com/redeem?ctx=offercodes&id=6773164657';

const OFFERINGS_ATTEMPTS = 3;

/** Waits between tries of syncPremium, in ms. Four tries over about 10 seconds. */
const SYNC_RETRY_DELAYS = [1000, 3000, 6000];

/**
 * Tells the server about a purchase the store has already granted (#398).
 * A failure here must never look like a failed purchase: the person has paid,
 * and the RevenueCat webhook grants Premium on the server anyway. So it
 * retries a few times, reports the last failure to Sentry and never throws.
 * Callers wait for it only briefly (syncPremiumBriefly), so a slow or failed
 * sync never holds up the success screen.
 */
async function syncPremiumWithRetry(syncPremium: () => Promise<unknown>): Promise<void> {
  for (let attempt = 0; attempt <= SYNC_RETRY_DELAYS.length; attempt++) {
    try {
      await syncPremium();
      return;
    } catch (error) {
      if (attempt === SYNC_RETRY_DELAYS.length) {
        Sentry.captureException(error, { tags: { area: 'premium_sync' } });
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, SYNC_RETRY_DELAYS[attempt]));
    }
  }
}

/** Longest the caller waits for the first sync before reporting success. */
const SYNC_WAIT_MS = 2500;

/**
 * Starts syncPremiumWithRetry and waits for it, but never longer than
 * SYNC_WAIT_MS. When the sync is quick (the usual case) the server already
 * knows about Premium when the success screen opens, as before #398. The wait
 * also lets the store's purchase sheet finish closing: opening the success
 * modal while Android's Test Store dialog is still dismissing left a blank
 * screen in E2E (Android).
 */
async function syncPremiumBriefly(syncPremium: () => Promise<unknown>): Promise<void> {
  await Promise.race([
    syncPremiumWithRetry(syncPremium),
    new Promise((resolve) => setTimeout(resolve, SYNC_WAIT_MS)),
  ]);
}

/** Resolves to whether RevenueCat logged the person in. Enough to ask for prices. */
let loggedIn: Promise<boolean> = Promise.resolve(false);

/**
 * Resolves once RevenueCat also has their details and ad attribution.
 * Buying and restoring wait for this, so purchases land on their account.
 */
let identified: Promise<void> = Promise.resolve();

function configurePurchases(): boolean {
  if (isConfigured) return true;
  if (!REVENUECAT_API_KEY || (Platform.OS !== 'ios' && Platform.OS !== 'android')) return false;
  if (__DEV__) {
    Purchases.setLogLevel(LOG_LEVEL.DEBUG);
  }
  Purchases.configure({ apiKey: REVENUECAT_API_KEY });
  isConfigured = true;
  return true;
}

/**
 * Logs the purchaser in to RevenueCat as their Clerk id, which is how the
 * webhook and syncPremium find their account. Email and name make them
 * recognisable in RevenueCat's Customers page. The device identifiers and
 * Meta's anonymous id let RevenueCat's Meta integration attribute purchases
 * to ads. Anything bought before sign-in moves to this account.
 */
export function identifyPurchaser(user: { id: string; email?: string; name?: string }) {
  if (!configurePurchases()) return;
  loggedIn = Purchases.logIn(user.id).then(
    () => true,
    (error) => {
      Sentry.captureException(error);
      return false;
    },
  );
  // Ask for the price now, so the SDK has it cached by the time an upgrade
  // screen opens. A failure is fine: usePurchases asks again, with retries.
  loggedIn.then(() => Purchases.getOfferings()).catch(() => {});
  identified = (async () => {
    if (!(await loggedIn)) return;
    try {
      if (user.email) await Purchases.setEmail(user.email);
      if (user.name) await Purchases.setDisplayName(user.name);
      await Purchases.collectDeviceIdentifiers();
      const metaId = await getMetaAnonymousID();
      if (metaId) await Purchases.setFBAnonymousID(metaId);
    } catch (error) {
      Sentry.captureException(error);
    }
  })();
}

/** On sign-out, so the next account on this device doesn't inherit the purchases. */
export async function resetPurchaser() {
  if (!isConfigured) return;
  try {
    // logOut throws for a purchaser who was never logged in.
    if (!(await Purchases.isAnonymous())) await Purchases.logOut();
  } catch (error) {
    Sentry.captureException(error);
  }
}

export function usePurchases() {
  const [isPremium, setIsPremium] = useState(false);
  const [packages, setPackages] = useState<PurchasesPackage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const syncPremium = useAction(api.revenuecat.syncPremium);

  const checkEntitlement = useCallback((customerInfo: CustomerInfo) => {
    const hasPremium = customerInfo.entitlements.active[ENTITLEMENT_ID] !== undefined;
    setIsPremium(hasPremium);
  }, []);

  useEffect(() => {
    async function init() {
      if (!configurePurchases()) {
        setIsLoading(false);
        return;
      }

      // The Unlock button is disabled until the price is here, and most people
      // leave within seconds, so the price waits for nothing but the login.
      await loggedIn;
      Purchases.getCustomerInfo()
        .then((customerInfo) => {
          if (!cancelled) checkEntitlement(customerInfo);
        })
        .catch((error) => Sentry.captureException(error));

      // Offerings are fetched once per paywall, so a single failed request
      // (a slow network, or RevenueCat still starting up) used to leave
      // "Unable to load pricing" up until the app restarted. Retry a few
      // times before giving up.
      for (let attempt = 1; attempt <= OFFERINGS_ATTEMPTS; attempt++) {
        if (cancelled) return;
        try {
          const offerings = await Purchases.getOfferings();
          const available = offerings.current?.availablePackages ?? [];
          if (available.length > 0 || attempt === OFFERINGS_ATTEMPTS) {
            if (!cancelled) setPackages(available);
            break;
          }
        } catch (error) {
          if (attempt === OFFERINGS_ATTEMPTS) Sentry.captureException(error);
        }
        await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
      }
      if (!cancelled) setIsLoading(false);
    }

    let cancelled = false;
    init();
    return () => {
      cancelled = true;
    };
  }, [checkEntitlement]);

  const purchasePremium = useCallback(async () => {
    const pkg = packages[0];
    if (!pkg) return false;

    try {
      await identified;
      const { customerInfo } = await Purchases.purchasePackage(pkg);
      const hasPremium = customerInfo.entitlements.active[ENTITLEMENT_ID] !== undefined;

      if (hasPremium) {
        setIsPremium(true);
        // The server checks with RevenueCat before granting premium.
        await syncPremiumBriefly(syncPremium);
      }

      return hasPremium;
    } catch (error: unknown) {
      const purchaseError = error as { userCancelled?: boolean };
      if (!purchaseError.userCancelled) {
        Sentry.captureException(error);
      }
      return false;
    }
  }, [packages, syncPremium]);

  const restorePurchases = useCallback(async () => {
    try {
      await identified;
      const customerInfo = await Purchases.restorePurchases();
      const hasPremium = customerInfo.entitlements.active[ENTITLEMENT_ID] !== undefined;

      setIsPremium(hasPremium);
      await syncPremiumBriefly(syncPremium);

      return hasPremium;
    } catch (error) {
      Sentry.captureException(error);
      return false;
    }
  }, [syncPremium]);

  /** Opens the App Store's offer-code screen (iOS only). */
  const redeemOfferCode = useCallback(async () => {
    try {
      await Linking.openURL(OFFER_CODE_REDEEM_URL);
      return true;
    } catch (error) {
      Sentry.captureException(error);
      return false;
    }
  }, []);

  /**
   * Checks for Premium again after a code was redeemed outside the app.
   * The cached CustomerInfo predates the redemption, so it is refreshed, and
   * the App Store receipt is synced if RevenueCat hasn't seen the purchase yet.
   * Never prompts the person to sign in to the App Store.
   */
  const refreshPremium = useCallback(async () => {
    if (!configurePurchases()) return false;
    try {
      await identified;
      await Purchases.invalidateCustomerInfoCache();
      let customerInfo = await Purchases.getCustomerInfo();
      if (customerInfo.entitlements.active[ENTITLEMENT_ID] === undefined) {
        await Purchases.syncPurchases();
        customerInfo = await Purchases.getCustomerInfo();
      }
      const hasPremium = customerInfo.entitlements.active[ENTITLEMENT_ID] !== undefined;
      if (hasPremium) {
        setIsPremium(true);
        await syncPremiumBriefly(syncPremium);
      }
      return hasPremium;
    } catch (error) {
      Sentry.captureException(error);
      return false;
    }
  }, [syncPremium]);

  return {
    isPremium,
    packages,
    isLoading,
    purchasePremium,
    restorePurchases,
    redeemOfferCode,
    refreshPremium,
  };
}

/** The App Store or Google Play storefront's country (ISO 3166-1 alpha-3, e.g. "AUS"), or null. */
export async function getStorefrontCountry(): Promise<string | null> {
  if (!configurePurchases()) return null;
  try {
    const storefront = await Purchases.getStorefront();
    return storefront?.countryCode ?? null;
  } catch {
    return null;
  }
}
