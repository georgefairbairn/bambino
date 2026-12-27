/**
 * Offline replay for the smarter swipe queue (#145, #144, #290). Pure
 * functions, no Convex calls, so the maths is unit-tested on its own and
 * recommender.ts only feeds it rows.
 *
 * Method: each user's swipes are split by time. The first 80% (train) plus
 * everyone else's train swipes build the signals; the user's last 20% (test)
 * are names they really saw. A good scorer ranks their test likes above their
 * test rejects. We report, per scorer:
 *   - auc: mean per-user AUC (0.5 = coin flip, today's queue order within a
 *     tier is random so it is ~0.5 there)
 *   - topLikePct: like rate among each user's top-scored fifth of test cards,
 *     i.e. roughly the like rate if those cards had been shown first
 * Weights for the blend are picked on half the users and reported on the other
 * half, so the blend's number isn't flattered by tuning on its own test set.
 *
 * Only aggregates over many users come out; nothing per user or per name.
 */

export type Swipe = { u: number; n: number; like: 0 | 1; t: number };

export type NameFeatures = {
  rank: number | null; // US rank, lower = more popular
  origin: string;
  firstLetter: string;
  length: number;
  categories: string[];
};

export type ReplayInput = {
  swipes: Swipe[];
  names: NameFeatures[]; // indexed by n
  partnerOf: (number | null)[]; // indexed by u
};

export type ScorerResult = { auc: number; topLikePct: number };

export type ReplayResult = {
  users: number;
  testSwipes: number;
  testLikePct: number;
  scorers: Record<string, ScorerResult>;
  blend: { weights: Record<string, number>; auc: number; topLikePct: number };
  production: ScorerResult;
  partner: {
    linkedUsers: number;
    likePctPartnerLiked: number | null;
    likePctOther: number | null;
    cardsPartnerLiked: number;
  };
};

export const TRAIN_SHARE = 0.8;
export const MIN_TEST_SWIPES = 20;
// Pairs of names liked together by fewer users than this don't count as
// similar, so no similarity can be traced to one or two people.
export const MIN_COLIKERS = 5;
// Prior strength (in swipes) pulling each name's like rate to the average.
export const PRIOR_SWIPES = 20;

// ---- Shared with the live queue (selections.ts getSwipeQueue) ----------

/** Rank stand-in for names with no current rank. */
export const UNRANKED = 20000;

/** Popularity signal: log scale, so rank 1 vs 50 matters more than 5000 vs 5050. */
export function popScore(rank: number | null | undefined): number {
  return -Math.log(Math.max(1, rank ?? UNRANKED));
}

/** Bambino-wide like rate, pulled towards the average p0 for rarely seen names. */
export function smoothedLikeRate(likes: number, swipes: number, p0: number): number {
  return (likes + PRIOR_SWIPES * p0) / (swipes + PRIOR_SWIPES);
}

/**
 * Content features the live queue can read cheaply: origin and categories
 * are denormalized onto every selection row, so a user's taste profile needs
 * no name lookups.
 */
export function contentKeys(origin: string | undefined, categories: readonly string[]): string[] {
  return [`o:${origin ?? ''}`, ...categories.map((c) => `c:${c}`)];
}

export type FeatureCounts = Map<string, { like: number; seen: number }>;

/**
 * Per-user content taste: for each feature, how much more (or less) this
 * user likes it than everyone does, in smoothed log-odds, summed.
 */
export function contentScore(
  keys: readonly string[],
  user: FeatureCounts,
  globalRate: (key: string) => number,
): number {
  const logit = (p: number) => {
    const q = Math.min(0.99, Math.max(0.001, p));
    return Math.log(q / (1 - q));
  };
  let score = 0;
  for (const k of keys) {
    const e = user.get(k);
    if (!e) continue;
    const g = globalRate(k);
    const u = (e.like + 10 * g) / (e.seen + 10);
    score += logit(u) - logit(g);
  }
  return score;
}

/** z-score each signal across the candidates, then take the weighted sum. */
export function zBlend(
  signals: Record<string, number[]>,
  weights: Record<string, number>,
): number[] {
  const keys = Object.keys(weights).filter((k) => weights[k] && signals[k]);
  const n = keys.length ? signals[keys[0]!]!.length : 0;
  const out = new Array<number>(n).fill(0);
  for (const k of keys) {
    const xs = signals[k]!;
    const m = xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
    const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length || 1));
    if (!sd) continue;
    for (let i = 0; i < n; i++) out[i]! += (weights[k]! * (xs[i]! - m)) / sd;
  }
  return out;
}

/** Weights the live queue uses (from the 15 Dec 2026 replay's tuned blend). */
export const QUEUE_WEIGHTS = { pop: 1, glob: 1, content: 1 } as const;

// ---------------------------------------------------------------------------

export function auc(scores: number[], labels: number[]): number | null {
  const pos: number[] = [];
  const neg: number[] = [];
  scores.forEach((s, i) => (labels[i] ? pos : neg).push(s));
  if (!pos.length || !neg.length) return null;
  // Rank-sum (Mann-Whitney) with ties counted as half.
  const all = scores.map((s, i) => ({ s, l: labels[i] })).sort((a, b) => a.s - b.s);
  let rankSumPos = 0;
  for (let i = 0; i < all.length;) {
    let j = i + 1;
    while (j < all.length && all[j]!.s === all[i]!.s) j++;
    const avgRank = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) if (all[k]!.l) rankSumPos += avgRank;
    i = j;
  }
  return (rankSumPos - (pos.length * (pos.length + 1)) / 2) / (pos.length * neg.length);
}

/** Like rate among the top fifth of cards by score (ties broken against the scorer). */
function topFifth(scores: number[], labels: number[]): { likes: number; cards: number } {
  const k = Math.max(1, Math.floor(scores.length / 5));
  const order = scores
    .map((s, i) => ({ s, l: labels[i]! }))
    .sort((a, b) => b.s - a.s || a.l - b.l)
    .slice(0, k);
  return { likes: order.reduce((a, r) => a + r.l, 0), cards: k };
}

function intersectCount(a: Int32Array, b: Int32Array): number {
  let i = 0;
  let j = 0;
  let c = 0;
  while (i < a.length && j < b.length) {
    if (a[i]! < b[j]!) i++;
    else if (a[i]! > b[j]!) j++;
    else {
      c++;
      i++;
      j++;
    }
  }
  return c;
}

function lengthBand(len: number): string {
  return len <= 3 ? 's' : len <= 5 ? 'm' : len <= 7 ? 'l' : 'xl';
}

function featureKeys(f: NameFeatures): string[] {
  return [
    `o:${f.origin}`,
    `f:${f.firstLetter}`,
    `l:${lengthBand(f.length)}`,
    ...f.categories.map((c) => `c:${c}`),
  ];
}

export function runReplay(input: ReplayInput): ReplayResult {
  const { swipes, names, partnerOf } = input;

  // Split each user's swipes by time.
  const byUser = new Map<number, Swipe[]>();
  for (const s of swipes) {
    let list = byUser.get(s.u);
    if (!list) byUser.set(s.u, (list = []));
    list.push(s);
  }
  const train: Swipe[] = [];
  const test = new Map<number, Swipe[]>();
  const trainLikes = new Map<number, number[]>();
  for (const [u, list] of byUser) {
    list.sort((a, b) => a.t - b.t);
    const cut = Math.floor(list.length * TRAIN_SHARE);
    const tr = list.slice(0, cut);
    train.push(...tr);
    trainLikes.set(
      u,
      tr.filter((s) => s.like).map((s) => s.n),
    );
    const te = list.slice(cut);
    if (te.length >= MIN_TEST_SWIPES) test.set(u, te);
  }

  // Global signals from train swipes only.
  const likes = new Float64Array(names.length);
  const seen = new Float64Array(names.length);
  const likersList: number[][] = names.map(() => []);
  let trainLikesTotal = 0;
  for (const s of train) {
    seen[s.n]!++;
    if (s.like) {
      likes[s.n]!++;
      likersList[s.n]!.push(s.u);
      trainLikesTotal++;
    }
  }
  const p0 = train.length ? trainLikesTotal / train.length : 0.04;
  const likers = likersList.map((l) => Int32Array.from(new Set(l)).sort());
  const smoothedRate = (n: number) => (likes[n]! + PRIOR_SWIPES * p0) / (seen[n]! + PRIOR_SWIPES);

  // Feature like rates (all users), for the per-user content model's prior.
  const featLikes = new Map<string, number>();
  const featSeen = new Map<string, number>();
  for (const s of train) {
    for (const k of featureKeys(names[s.n]!)) {
      featSeen.set(k, (featSeen.get(k) ?? 0) + 1);
      if (s.like) featLikes.set(k, (featLikes.get(k) ?? 0) + 1);
    }
  }
  const logit = (p: number) => Math.log(p / (1 - p));

  type Row = Record<string, number[]> & { label: number[] };
  const rows = new Map<number, Row>();
  let partnerCardsLiked = 0;
  let partnerCardsLikedLikes = 0;
  let otherCards = 0;
  let otherLikes = 0;
  const linkedUsers = new Set<number>();

  for (const [u, te] of test) {
    // Per-user content profile from this user's train swipes.
    const uf = new Map<string, { like: number; seen: number }>();
    for (const s of byUser.get(u)!.slice(0, byUser.get(u)!.length - te.length)) {
      for (const k of featureKeys(names[s.n]!)) {
        const e = uf.get(k) ?? { like: 0, seen: 0 };
        e.seen++;
        e.like += s.like;
        uf.set(k, e);
      }
    }
    const myLikes = (trainLikes.get(u) ?? []).slice(-50);
    const partner = partnerOf[u] ?? null;
    const partnerLikedBefore = new Map<number, number>();
    if (partner !== null && byUser.has(partner)) {
      linkedUsers.add(u);
      for (const s of byUser.get(partner)!) if (s.like) partnerLikedBefore.set(s.n, s.t);
    }

    const row: Row = {
      label: [],
      pop: [],
      popLog: [],
      glob: [],
      taste: [],
      content: [],
      contentLite: [],
      partner: [],
    } as Row;
    for (const s of te) {
      const f = names[s.n]!;
      row.label.push(s.like);
      row.pop!.push(f.rank === null ? -1e6 : -f.rank);
      row.popLog!.push(popScore(f.rank));
      row.glob!.push(smoothedRate(s.n));

      // Item similarity: cosine over co-likers, pairs with MIN_COLIKERS+ only.
      let taste = 0;
      const a = likers[s.n]!;
      if (a.length >= MIN_COLIKERS) {
        for (const j of myLikes) {
          const b = likers[j]!;
          if (b.length < MIN_COLIKERS) continue;
          const c = intersectCount(a, b);
          if (c >= MIN_COLIKERS) taste += c / Math.sqrt(a.length * b.length);
        }
      }
      row.taste!.push(taste);

      // Content: sum of smoothed log-odds lifts of this user's feature like rates.
      let content = 0;
      for (const k of featureKeys(f)) {
        const fp =
          ((featLikes.get(k) ?? 0) + PRIOR_SWIPES * p0) / ((featSeen.get(k) ?? 0) + PRIOR_SWIPES);
        const e = uf.get(k);
        const up = ((e?.like ?? 0) + 10 * fp) / ((e?.seen ?? 0) + 10);
        content +=
          logit(Math.min(0.99, Math.max(0.001, up))) - logit(Math.min(0.99, Math.max(0.001, fp)));
      }
      row.content!.push(content);
      row.contentLite!.push(
        contentScore(contentKeys(f.origin, f.categories), uf, (k) =>
          smoothedLikeRate(featLikes.get(k) ?? 0, featSeen.get(k) ?? 0, p0),
        ),
      );

      const pt = partnerLikedBefore.get(s.n);
      const pl = pt !== undefined && pt < s.t ? 1 : 0;
      row.partner!.push(pl);
      if (partner !== null) {
        if (pl) {
          partnerCardsLiked++;
          partnerCardsLikedLikes += s.like;
        } else {
          otherCards++;
          otherLikes += s.like;
        }
      }
    }
    rows.set(u, row);
  }

  const SCORERS = ['pop', 'popLog', 'glob', 'taste', 'content', 'contentLite', 'partner'] as const;

  const evaluate = (users: number[], score: (r: Row, i: number) => number): ScorerResult => {
    let aucSum = 0;
    let aucN = 0;
    let tl = 0;
    let tc = 0;
    for (const u of users) {
      const r = rows.get(u)!;
      const scores = r.label.map((_, i) => score(r, i));
      const a = auc(scores, r.label);
      if (a !== null) {
        aucSum += a;
        aucN++;
      }
      const t = topFifth(scores, r.label);
      tl += t.likes;
      tc += t.cards;
    }
    return {
      auc: aucN ? round(aucSum / aucN, 3) : 0.5,
      topLikePct: tc ? round((100 * tl) / tc, 1) : 0,
    };
  };

  const allUsers = [...rows.keys()].sort((a, b) => a - b);
  const scorers: Record<string, ScorerResult> = {};
  for (const k of SCORERS) scorers[k] = evaluate(allUsers, (r, i) => r[k]![i]!);

  // Blend: z-score each signal within each user's test cards, weighted sum.
  const z = new Map<number, Record<string, number[]>>();
  for (const [u, r] of rows) {
    const out: Record<string, number[]> = {};
    for (const k of SCORERS) {
      const xs = r[k]!;
      const m = xs.reduce((a, b) => a + b, 0) / xs.length;
      const sd = Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length) || 1;
      out[k] = xs.map((x) => (x - m) / sd);
    }
    z.set(u, out);
  }
  const tuneUsers = allUsers.filter((_, i) => i % 2 === 0);
  const reportUsers = allUsers.filter((_, i) => i % 2 === 1);
  const grid = [0, 1, 2];
  let best = { w: { pop: 1, glob: 0, taste: 0, content: 0, partner: 0 }, auc: -1 };
  for (const pop of grid)
    for (const glob of grid)
      for (const taste of grid)
        for (const content of grid)
          for (const partner of [0, 1, 3]) {
            if (!pop && !glob && !taste && !content) continue;
            const w = { pop, glob, taste, content, partner };
            const res = evaluate(tuneUsers, blendScore(z, w));
            if (res.auc > best.auc) best = { w, auc: res.auc };
          }
  const blendResult = evaluate(reportUsers, blendScore(z, best.w));
  // The live queue's exact signals and weights, on every user.
  const prodScores = new Map<Row, number[]>();
  const production = evaluate(allUsers, (r, i) => {
    let sc = prodScores.get(r);
    if (!sc) {
      sc = zBlend({ pop: r.popLog!, glob: r.glob!, content: r.contentLite! }, QUEUE_WEIGHTS);
      prodScores.set(r, sc);
    }
    return sc[i]!;
  });

  let testSwipes = 0;
  let testLikes = 0;
  for (const r of rows.values()) {
    testSwipes += r.label.length;
    testLikes += r.label.reduce((a, b) => a + b, 0);
  }

  return {
    users: rows.size,
    testSwipes: roundTo(testSwipes, 100),
    testLikePct: testSwipes ? round((100 * testLikes) / testSwipes, 1) : 0,
    scorers,
    blend: { weights: best.w, ...blendResult },
    production,
    partner: {
      linkedUsers: linkedUsers.size,
      likePctPartnerLiked:
        partnerCardsLiked >= 50
          ? round((100 * partnerCardsLikedLikes) / partnerCardsLiked, 1)
          : null,
      likePctOther: otherCards >= 50 ? round((100 * otherLikes) / otherCards, 1) : null,
      cardsPartnerLiked: roundTo(partnerCardsLiked, 10),
    },
  };

  function blendScore(
    zs: Map<number, Record<string, number[]>>,
    w: Record<string, number>,
  ): (r: Row, i: number) => number {
    // rows and zs share keys; find the user for a row by identity.
    const userOf = new Map<Row, number>();
    for (const [u, r] of rows) userOf.set(r, u);
    return (r, i) => {
      const zz = zs.get(userOf.get(r)!)!;
      let s = 0;
      for (const k of SCORERS) s += (w[k] ?? 0) * zz[k]![i]!;
      return s;
    };
  }
}

function round(x: number, dp: number): number {
  const f = 10 ** dp;
  return Math.round(x * f) / f;
}

function roundTo(x: number, step: number): number {
  return Math.round(x / step) * step;
}

export type QueueSource = 'ranked' | 'explore' | 'partner';

/**
 * Interleave the live queue: about 1 card in 8 comes from `explore` (the
 * popularity-walk order, so the queue never narrows into one style and the
 * ranked cards have a within-user baseline; it was 1 in 4 until the first
 * two weeks showed people like ranked names clearly more often, #913), up to 1 in 5 from `partner`
 * (names the partner liked; George's pick, 15 Dec 2026), the rest from
 * `ranked`. A name appears once, tagged with the list it came from. When a
 * list runs out, the others fill in.
 */
export function mixQueue<T extends { _id: string }>(
  ranked: readonly T[],
  explore: readonly T[],
  partner: readonly T[],
  limit: number,
): (T & { queueSource: QueueSource })[] {
  const out: (T & { queueSource: QueueSource })[] = [];
  const used = new Set<string>();
  const lists: Record<QueueSource, readonly T[]> = { ranked, explore, partner };
  const next: Record<QueueSource, number> = { ranked: 0, explore: 0, partner: 0 };
  const take = (src: QueueSource): boolean => {
    const list = lists[src];
    while (next[src] < list.length) {
      const item = list[next[src]++]!;
      if (used.has(item._id)) continue;
      used.add(item._id);
      out.push({ ...item, queueSource: src });
      return true;
    }
    return false;
  };
  for (let pos = 0; out.length < limit; pos++) {
    const first: QueueSource = pos % 5 === 2 ? 'partner' : pos % 8 === 3 ? 'explore' : 'ranked';
    const order: QueueSource[] = [first, 'ranked', 'explore', 'partner'];
    if (!order.some((src) => take(src))) break;
  }
  return out;
}
