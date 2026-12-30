import type { QueueSource } from '@/convex/recommenderEval';

/** The two cards on screen (the top card and the one behind it) never change. */
const ON_SCREEN = 2;

/** At most 1 card in 5 is a partner card, the same as the server's mixQueue. */
const CARDS_BETWEEN_PARTNER_CARDS = 4;

interface DeckCard {
  _id: string;
  /** Missing on older backends, which leaves the deck in the order it arrived. */
  queueSource?: QueueSource;
}

const isPartner = (card: DeckCard) => card.queueSource === 'partner';

/**
 * Fold a new getSwipeQueue result into the cards already drawn (#946).
 *
 * New names go on the end, so the deck never reshuffles under someone's thumb.
 * Names their partner liked are the exception: the deck holds about 50 cards,
 * so on the end they'd only turn up 50 swipes after the partner joined or
 * liked them. They go in right behind the cards on screen, still at most 1 in
 * 5, and so does a name already waiting in the deck that the partner has since
 * liked.
 *
 * `seen` is every name this deck has ever held: a name in it but not in `deck`
 * was swiped, and must not come back while that swipe is still saving.
 * Returns `deck` itself when nothing changes.
 */
export function updateDeck<T extends DeckCard>(
  deck: T[],
  incoming: readonly T[],
  seen: ReadonlySet<string>,
): T[] {
  const fresh = incoming.filter((card) => !seen.has(card._id));
  if (deck.length === 0) return fresh.length > 0 ? fresh : deck;

  const onScreen = deck.slice(0, ON_SCREEN);
  const waiting = deck.slice(ON_SCREEN);
  const waitingById = new Map(waiting.map((card) => [card._id, card]));

  // Partner cards the deck doesn't have as partner cards yet, newest like first.
  const newPartner = incoming.filter((card) => {
    if (!isPartner(card)) return false;
    const inDeck = waitingById.get(card._id);
    return inDeck ? !isPartner(inDeck) : !seen.has(card._id);
  });
  if (newPartner.length === 0) return fresh.length > 0 ? [...deck, ...fresh] : deck;

  const moved = new Set(newPartner.map((card) => card._id));
  const partner = [...newPartner, ...waiting.filter(isPartner)];
  const others = [
    ...waiting.filter((card) => !isPartner(card) && !moved.has(card._id)),
    ...fresh.filter((card) => !isPartner(card)),
  ];

  // Cards since the last partner card. With none on screen, the one just
  // swiped may have been, so only the cards on screen count.
  const lastPartner = onScreen.map(isPartner).lastIndexOf(true);
  let gap = onScreen.length - 1 - lastPartner;

  const out = [...onScreen];
  let nextPartner = 0;
  let nextOther = 0;
  while (nextPartner < partner.length || nextOther < others.length) {
    const partnerDue = gap >= CARDS_BETWEEN_PARTNER_CARDS || nextOther >= others.length;
    if (partnerDue && nextPartner < partner.length) {
      out.push(partner[nextPartner++]!);
      gap = 0;
    } else {
      out.push(others[nextOther++]!);
      gap++;
    }
  }
  return out;
}

/** Ask for more cards once the deck is down to this many. */
export const REFILL_AT = 20;

/** How the last getSwipeQueue fetch went. */
export interface LastBatch {
  /** Cards left in the deck when it was asked for. */
  askedAt: number;
  /** It brought at least one name the deck hadn't held. */
  hadNew: boolean;
}

/**
 * Whether the deck should fetch another batch now. A batch is 50 cards, so
 * this comes to about one fetch every 30 swipes.
 *
 * When a batch brings nothing new the filters are (nearly) used up, so ask
 * again only each time the deck halves, and once more when it's empty.
 */
export function needsBatch(remaining: number, last: LastBatch | null): boolean {
  if (!last) return true;
  if (remaining > REFILL_AT) return false;
  if (last.hadNew) return true;
  return remaining < last.askedAt && remaining <= last.askedAt / 2;
}

/** Nothing left to show: an empty deck asked for more and got nothing. */
export function isUsedUp(remaining: number, last: LastBatch | null): boolean {
  return remaining === 0 && last !== null && !needsBatch(0, last);
}
