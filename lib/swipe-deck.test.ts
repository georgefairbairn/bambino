import { describe, expect, it } from 'vitest';
import type { QueueSource } from '@/convex/recommenderEval';
import { updateDeck } from './swipe-deck';

type Card = { _id: string; queueSource?: QueueSource };

const card = (_id: string, queueSource?: QueueSource): Card =>
  queueSource ? { _id, queueSource } : { _id };
const cards = (prefix: string, n: number, source?: QueueSource) =>
  Array.from({ length: n }, (_, i) => card(`${prefix}${i}`, source));
const ids = (deck: Card[]) => deck.map((c) => c._id);
const seenIn = (deck: Card[]) => new Set(ids(deck));

describe('updateDeck', () => {
  it('uses the server order for a new deck', () => {
    const incoming = [card('a', 'ranked'), card('b', 'partner'), card('c', 'explore')];
    expect(updateDeck([], incoming, new Set())).toEqual(incoming);
  });

  it('adds new names to the end', () => {
    const deck = cards('r', 6, 'ranked');
    const next = updateDeck(deck, [...deck.slice(1), card('new', 'ranked')], seenIn(deck));
    expect(ids(next)).toEqual([...ids(deck), 'new']);
  });

  it('returns the same deck when nothing changed', () => {
    const deck = [...cards('r', 6, 'ranked'), card('p', 'partner')];
    expect(updateDeck(deck, [deck[6]!, ...deck.slice(0, 6)], seenIn(deck))).toBe(deck);
  });

  it('shows names the partner liked within the next few cards, 1 in 5', () => {
    const deck = cards('r', 50, 'ranked');
    const next = updateDeck(deck, [...cards('p', 10, 'partner'), ...deck], seenIn(deck));
    const at = next.flatMap((c, i) => (c.queueSource === 'partner' ? [i] : []));
    expect(at).toEqual([4, 9, 14, 19, 24, 29, 34, 39, 44, 49]);
    expect(next.filter((c) => c.queueSource === 'partner').map((c) => c._id)[0]).toBe('p0');
    expect(next).toHaveLength(60);
    expect(new Set(ids(next)).size).toBe(60);
  });

  it('never touches the two cards on screen', () => {
    const deck = cards('r', 10, 'ranked');
    const liked = [card('r0', 'partner'), card('r1', 'partner'), card('p', 'partner')];
    const next = updateDeck(deck, liked, seenIn(deck));
    expect(next[0]).toBe(deck[0]);
    expect(next[1]).toBe(deck[1]);
    expect(ids(next).filter((id) => id === 'r0' || id === 'r1')).toHaveLength(2);
    expect(next[4]!._id).toBe('p');
  });

  it('moves up a waiting name the partner has since liked', () => {
    const deck = cards('r', 40, 'ranked');
    const next = updateDeck(deck, [card('r30', 'partner')], seenIn(deck));
    expect(next[4]).toEqual(card('r30', 'partner'));
    expect(next).toHaveLength(40);
    expect(new Set(ids(next)).size).toBe(40);
  });

  it('keeps partner cards 1 in 5 after one that is still on screen', () => {
    const deck = [card('r0', 'ranked'), card('p0', 'partner'), ...cards('s', 10, 'ranked')];
    const next = updateDeck(deck, [card('p1', 'partner')], seenIn(deck));
    expect(next.findIndex((c) => c._id === 'p1')).toBe(6);
  });

  it('puts newer partner likes ahead of the ones already waiting', () => {
    const deck = [...cards('r', 4, 'ranked'), card('old', 'partner'), ...cards('s', 8, 'ranked')];
    const next = updateDeck(deck, [card('new', 'partner'), card('old', 'partner')], seenIn(deck));
    expect(next[4]!._id).toBe('new');
    expect(next[9]!._id).toBe('old');
  });

  it('does not bring back a name that was just swiped', () => {
    const deck = cards('r', 10, 'ranked');
    const seen = seenIn(deck);
    seen.add('swiped');
    expect(updateDeck(deck, [card('swiped', 'partner')], seen)).toBe(deck);
  });

  it('keeps partner cards when there is nothing else left', () => {
    const deck = cards('r', 2, 'ranked');
    const next = updateDeck(deck, cards('p', 3, 'partner'), seenIn(deck));
    expect(ids(next)).toEqual(['r0', 'r1', 'p0', 'p1', 'p2']);
  });

  it('works with older backends that send no source', () => {
    const deck = cards('r', 5);
    const next = updateDeck(deck, [...deck, card('new')], seenIn(deck));
    expect(ids(next)).toEqual([...ids(deck), 'new']);
  });
});
