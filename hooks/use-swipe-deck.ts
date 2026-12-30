import { useCallback, useEffect, useRef, useState } from 'react';
import { useConvex, useQuery } from 'convex/react';
import { useFocusEffect } from 'expo-router';
import * as Sentry from '@sentry/react-native';
import { api } from '@/convex/_generated/api';
import type { Doc } from '@/convex/_generated/dataModel';
import { useLatestRef } from '@/hooks/use-latest-ref';
import { isUsedUp, needsBatch, updateDeck, type LastBatch } from '@/lib/swipe-deck';

const BATCH_SIZE = 50;

/** While a partner is swiping, look for their new likes at most this often. */
const PARTNER_REFRESH_MS = 20_000;

/**
 * The swipe deck, filled in batches (#957).
 *
 * getSwipeQueue reads hundreds of documents, and every swipe changes what it
 * reads. Subscribing to it with useQuery re-ran the whole thing after each
 * swipe just to add one card, which was most of Bambino's database traffic.
 * So fetch it once, then again when the deck runs low, when the partner likes
 * something new (their likes go near the front, #946), and on coming back to
 * an empty deck.
 *
 * The caller remounts on a filter change (the key in explore/index), which
 * starts a new deck with a new seed.
 */
export function useSwipeDeck() {
  const convex = useConvex();
  const [randomSeed] = useState(() => Math.random());
  const [deck, setDeck] = useState<Doc<'names'>[]>([]);
  const [last, setLast] = useState<LastBatch | null>(null);
  const [error, setError] = useState<unknown>(null);
  const deckRef = useLatestRef(deck);
  const lastRef = useLatestRef(last);
  // Every name this deck has held, so a swiped one can't come back while its
  // swipe is still saving.
  const seenRef = useRef<Set<string>>(new Set());
  const loadingRef = useRef(false);
  const mountedRef = useRef(true);
  const fetchedAtRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    fetchedAtRef.current = Date.now();
    const askedAt = deckRef.current.length;
    try {
      const batch = await convex.query(api.selections.getSwipeQueue, {
        limit: BATCH_SIZE,
        randomSeed,
      });
      loadingRef.current = false;
      if (!mountedRef.current) return;
      const seen = new Set(seenRef.current);
      batch.forEach((name) => seenRef.current.add(name._id));
      setDeck((prev) => updateDeck(prev, batch, seen));
      setLast({ askedAt, hadNew: batch.some((name) => !seen.has(name._id)) });
    } catch (e) {
      loadingRef.current = false;
      if (!mountedRef.current) return;
      // With cards still to swipe, try again as the deck runs down. With none,
      // hand it to the screen's error boundary, as useQuery would.
      if (deckRef.current.length === 0) {
        setError(e);
      } else {
        Sentry.captureException(e);
        setLast({ askedAt, hadNew: false });
      }
    }
  }, [convex, randomSeed, deckRef]);

  const remaining = deck.length;
  useEffect(() => {
    if (needsBatch(remaining, last)) void load();
  }, [remaining, last, load]);

  // Changes when the partner links, unlinks or likes another name.
  const partnerLike = useQuery(api.selections.getLatestPartnerLike);
  const knownPartnerLikeRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (partnerLike === undefined) return;
    const known = knownPartnerLikeRef.current;
    if (known === partnerLike) return;
    if (known === undefined || partnerLike === null) {
      knownPartnerLikeRef.current = partnerLike;
      return;
    }
    const wait = Math.max(0, fetchedAtRef.current + PARTNER_REFRESH_MS - Date.now());
    const timer = setTimeout(() => {
      knownPartnerLikeRef.current = partnerLike;
      void load();
    }, wait);
    return () => clearTimeout(timer);
  }, [partnerLike, load]);

  // Coming back to an empty deck: names put back from the Shortlist can be
  // swiped again, so forget what this deck has held and look again.
  useFocusEffect(
    useCallback(() => {
      if (deckRef.current.length === 0 && lastRef.current !== null) {
        seenRef.current.clear();
        void load();
      }
    }, [deckRef, lastRef, load]),
  );

  if (error) throw error;

  return {
    deck,
    setDeck,
    /** The first batch is in. */
    ready: last !== null,
    /** No names left for these filters. */
    usedUp: isUsedUp(remaining, last),
  };
}
