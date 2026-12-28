import { v } from 'convex/values';
import { internalMutation, query, QueryCtx, MutationCtx } from './_generated/server';
import { LATEST_SSA_YEAR } from './nameData';
import {
  countrySeries,
  DATA_COUNTRIES,
  LEGACY_DATA_COUNTRIES,
  dataCountryFor,
  isDataCountry,
  pickSeries,
  popularityCountryValidator,
  type DataCountry,
  type PopularityCountry,
} from './countries';

// #201: catalog data is public-domain SSA data (no PII), but these queries
// were reachable by anyone with the deployment URL. Require auth to drop the
// unauthenticated scrape surface — a no-op for the app, which always
// authenticates. internalMutations above are already private.
async function requireAuth(ctx: QueryCtx): Promise<void> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new Error('Not authenticated');
  }
}

// Tier boundaries used by the swipe queue. Keep in sync with the swipe
// queue logic in convex/selections.ts.
export const TIER_TOP = 0; // ranks 1–1000
export const TIER_MID = 1; // ranks 1001–5000
export const TIER_LONG_TAIL = 2; // ranks 5001+

export function rankToTier(rank: number | undefined | null): number | undefined {
  if (rank === undefined || rank === null) return undefined;
  if (rank <= 1000) return TIER_TOP;
  if (rank <= 5000) return TIER_MID;
  return TIER_LONG_TAIL;
}

// The signed-in user's popularity country (#449), or null for the US.
async function viewerCountry(ctx: QueryCtx): Promise<DataCountry | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  const user = await ctx.db
    .query('users')
    .withIndex('by_clerk_id', (q) => q.eq('clerkId', identity.subject))
    .first();
  return dataCountryFor(user);
}

// The country a popularity query reads: the one the caller asked to look at
// (#534: the sheet's country tabs, view-only), else the viewer's setting.
async function queryCountry(
  ctx: QueryCtx,
  requested: PopularityCountry | undefined,
): Promise<DataCountry | null> {
  if (requested === 'us') return null;
  if (isDataCountry(requested)) return requested;
  return viewerCountry(ctx);
}

// One name's series for one gender, from the US table or the viewer's country.
async function seriesFor(
  ctx: QueryCtx,
  country: DataCountry | null,
  name: string,
  gender: string,
): Promise<{ year: number; rank: number; count: number; gender: string }[]> {
  if (country && (gender === 'M' || gender === 'F')) {
    return countrySeries(ctx, country, name, gender);
  }
  return ctx.db
    .query('namePopularity')
    .withIndex('by_name_gender', (q) => q.eq('name', name).eq('gender', gender))
    .collect();
}

const popularityRecordValidator = v.object({
  name: v.string(),
  gender: v.string(),
  year: v.number(),
  rank: v.number(),
  count: v.number(),
});

export const seedPopularity = internalMutation({
  args: { records: v.array(popularityRecordValidator) },
  handler: async (ctx, args) => {
    const now = Date.now();
    let inserted = 0;
    let skipped = 0;

    for (const record of args.records) {
      const existing = await ctx.db
        .query('namePopularity')
        .withIndex('by_name_gender_year', (q) =>
          q.eq('name', record.name).eq('gender', record.gender).eq('year', record.year),
        )
        .first();

      if (existing) {
        skipped++;
        continue;
      }

      await ctx.db.insert('namePopularity', {
        name: record.name,
        gender: record.gender,
        year: record.year,
        rank: record.rank,
        count: record.count,
        createdAt: now,
      });
      inserted++;
    }

    return { inserted, skipped };
  },
});

// A name's most recent popularity record for one SSA gender. Reads one row
// (the index is ordered by year), so it stays cheap across a 500-name page.
async function mostRecentRecord(ctx: MutationCtx, name: string, gender: 'M' | 'F') {
  return ctx.db
    .query('namePopularity')
    .withIndex('by_name_gender_year', (q) => q.eq('name', name).eq('gender', gender))
    .order('desc')
    .first();
}

// Sets currentRank (and tier) from the given year. A name with no record in
// that year falls back to its most recent record, so after a data refresh a
// name that dropped out of the newest list doesn't keep an older year's rank
// by accident (it gets its true latest one).
export const updateNamesWithCurrentRank = internalMutation({
  args: {
    year: v.number(),
    limit: v.optional(v.number()),
    cursor: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const pageSize = args.limit ?? 500;
    const result = await ctx.db
      .query('names')
      .paginate({ numItems: pageSize, cursor: (args.cursor as any) ?? null });

    let updated = 0;

    for (const name of result.page) {
      if (name.gender === 'neutral') {
        const maleRecord = await ctx.db
          .query('namePopularity')
          .withIndex('by_name_gender_year', (q) =>
            q.eq('name', name.name).eq('gender', 'M').eq('year', args.year),
          )
          .first();
        const femaleRecord = await ctx.db
          .query('namePopularity')
          .withIndex('by_name_gender_year', (q) =>
            q.eq('name', name.name).eq('gender', 'F').eq('year', args.year),
          )
          .first();

        if (!maleRecord && !femaleRecord) {
          // Same rule as backfillCurrentRankFromMostRecent: prefer the gender
          // with the more recent record, then the better rank.
          const mr = await mostRecentRecord(ctx, name.name, 'M');
          const fr = await mostRecentRecord(ctx, name.name, 'F');
          const useMale =
            mr && (!fr || mr.year > fr.year || (mr.year === fr.year && mr.rank <= fr.rank));
          const chosen = useMale ? mr : fr;
          if (chosen) {
            await ctx.db.patch(name._id, {
              currentRank: chosen.rank,
              primaryGender: useMale ? 'male' : 'female',
              popularityTier: rankToTier(chosen.rank),
            });
            updated++;
          }
          continue;
        }

        const maleRank = maleRecord?.rank ?? Infinity;
        const femaleRank = femaleRecord?.rank ?? Infinity;

        // No non-null assertions (#207): maleRank/femaleRank already fold
        // the null case into Infinity, and at least one record exists here,
        // so the smaller rank is finite and correct.
        const isMaleBetter = maleRank <= femaleRank;
        const chosenRank = isMaleBetter ? maleRank : femaleRank;
        await ctx.db.patch(name._id, {
          currentRank: chosenRank,
          primaryGender: isMaleBetter ? 'male' : 'female',
          popularityTier: rankToTier(chosenRank),
        });
        updated++;
        continue;
      }

      const ssaGender = name.gender === 'male' ? 'M' : 'F';

      const popularityRecord = await ctx.db
        .query('namePopularity')
        .withIndex('by_name_gender_year', (q) =>
          q.eq('name', name.name).eq('gender', ssaGender).eq('year', args.year),
        )
        .first();

      const chosen = popularityRecord ?? (await mostRecentRecord(ctx, name.name, ssaGender));
      if (chosen) {
        await ctx.db.patch(name._id, {
          currentRank: chosen.rank,
          popularityTier: rankToTier(chosen.rank),
        });
        updated++;
      }
    }

    return {
      updated,
      processed: result.page.length,
      isDone: result.isDone,
      continueCursor: result.continueCursor,
    };
  },
});

// Backfill currentRank for names that have no rank yet — uses each name's
// most recent year of popularity data as a fallback. Run AFTER
// updateNamesWithCurrentRank for the target year, so this only touches
// names that didn't have a record in that year (e.g. names popular in
// 1950 but no longer in the SSA top list).
//
// Records primaryGender for neutral names based on which gender's record
// is more recent (or higher-ranked if tied on year).
export const backfillCurrentRankFromMostRecent = internalMutation({
  args: {
    limit: v.optional(v.number()),
    cursor: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const pageSize = args.limit ?? 500;
    const result = await ctx.db
      .query('names')
      .paginate({ numItems: pageSize, cursor: (args.cursor as string | null) ?? null });

    let updated = 0;
    let alreadyRanked = 0;
    let stillRankless = 0;

    for (const name of result.page) {
      if (name.currentRank !== undefined && name.currentRank !== null) {
        alreadyRanked++;
        continue;
      }

      async function mostRecentForGender(g: 'M' | 'F') {
        const records = await ctx.db
          .query('namePopularity')
          .withIndex('by_name_gender', (q) => q.eq('name', name.name).eq('gender', g))
          .collect();
        if (records.length === 0) return null;
        // Pick highest year; tiebreaker = lower rank (more popular).
        return records.reduce((best, r) => {
          if (r.year > best.year) return r;
          if (r.year === best.year && r.rank < best.rank) return r;
          return best;
        });
      }

      if (name.gender === 'neutral') {
        const mr = await mostRecentForGender('M');
        const fr = await mostRecentForGender('F');
        if (!mr && !fr) {
          stillRankless++;
          continue;
        }
        // Prefer the gender with the more recent record, then better rank
        let chosen: { rank: number; year: number } | null = null;
        let chosenGender: 'male' | 'female' = 'male';
        if (mr && fr) {
          if (mr.year > fr.year || (mr.year === fr.year && mr.rank <= fr.rank)) {
            chosen = mr;
            chosenGender = 'male';
          } else {
            chosen = fr;
            chosenGender = 'female';
          }
        } else if (mr) {
          chosen = mr;
          chosenGender = 'male';
        } else if (fr) {
          chosen = fr;
          chosenGender = 'female';
        }
        if (chosen) {
          await ctx.db.patch(name._id, {
            currentRank: chosen.rank,
            primaryGender: chosenGender,
            popularityTier: rankToTier(chosen.rank),
          });
          updated++;
        }
        continue;
      }

      const ssaGender = name.gender === 'male' ? 'M' : 'F';
      const fallback = await mostRecentForGender(ssaGender);
      if (fallback) {
        await ctx.db.patch(name._id, {
          currentRank: fallback.rank,
          popularityTier: rankToTier(fallback.rank),
        });
        updated++;
      } else {
        stillRankless++;
      }
    }

    return {
      processed: result.page.length,
      updated,
      alreadyRanked,
      stillRankless,
      isDone: result.isDone,
      continueCursor: result.continueCursor,
    };
  },
});

// One-time backfill: walks the names table and sets popularityTier
// derived from the existing currentRank value. Idempotent; only patches
// rows where the computed tier differs from what's there. Paginated.
export const backfillPopularityTier = internalMutation({
  args: {
    limit: v.optional(v.number()),
    cursor: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const pageSize = args.limit ?? 500;
    const result = await ctx.db
      .query('names')
      .paginate({ numItems: pageSize, cursor: (args.cursor as string | null) ?? null });

    let updated = 0;
    let alreadyCorrect = 0;
    let unranked = 0;

    for (const name of result.page) {
      const expectedTier = rankToTier(name.currentRank);

      if (expectedTier === undefined) {
        if (name.popularityTier === undefined) {
          unranked++;
        } else {
          // currentRank was cleared somehow but tier still set; reset it
          await ctx.db.patch(name._id, { popularityTier: undefined });
          updated++;
        }
        continue;
      }

      if (name.popularityTier === expectedTier) {
        alreadyCorrect++;
        continue;
      }

      await ctx.db.patch(name._id, { popularityTier: expectedTier });
      updated++;
    }

    return {
      processed: result.page.length,
      updated,
      alreadyCorrect,
      unranked,
      isDone: result.isDone,
      continueCursor: result.continueCursor,
    };
  },
});

export const getNamePopularity = query({
  args: {
    name: v.string(),
    gender: v.string(),
    startYear: v.optional(v.number()),
    endYear: v.optional(v.number()),
    country: v.optional(popularityCountryValidator),
  },
  handler: async (ctx, args) => {
    await requireAuth(ctx); // #201
    // Map app gender to SSA gender format
    const ssaGender = args.gender === 'male' ? 'M' : args.gender === 'female' ? 'F' : args.gender;

    const country = await queryCountry(ctx, args.country);
    const records = await seriesFor(ctx, country, args.name, ssaGender);

    // Clients compile in LATEST_SSA_YEAR. One built before a data refresh asks
    // for a window ending at an older year; slide it forward so it still shows
    // the newest data (the live 1.3.1 binary sends endYear 2023).
    const shift =
      args.endYear !== undefined && args.endYear < LATEST_SSA_YEAR
        ? LATEST_SSA_YEAR - args.endYear
        : 0;
    const startYear = args.startYear !== undefined ? args.startYear + shift : undefined;
    const endYear = args.endYear !== undefined ? args.endYear + shift : undefined;

    let filtered = records;

    if (startYear !== undefined) {
      filtered = filtered.filter((r) => r.year >= startYear);
    }

    if (endYear !== undefined) {
      filtered = filtered.filter((r) => r.year <= endYear);
    }

    // Sort by year ascending
    filtered.sort((a, b) => a.year - b.year);

    return filtered.map((r) => ({
      year: r.year,
      rank: r.rank,
      count: r.count,
    }));
  },
});

export const getPopularNamesForYear = query({
  args: {
    year: v.number(),
    gender: v.optional(v.string()),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    await requireAuth(ctx); // #201
    const limit = args.limit ?? 10;
    let records;

    if (args.gender) {
      // Map app gender to SSA gender format
      const ssaGender = args.gender === 'male' ? 'M' : args.gender === 'female' ? 'F' : args.gender;

      records = await ctx.db
        .query('namePopularity')
        .withIndex('by_year_gender', (q) => q.eq('year', args.year).eq('gender', ssaGender))
        .collect();
    } else {
      records = await ctx.db
        .query('namePopularity')
        .withIndex('by_year_gender', (q) => q.eq('year', args.year))
        .collect();
    }

    // Sort by rank ascending (best ranks first)
    records.sort((a, b) => a.rank - b.rank);

    return records.slice(0, limit).map((r) => ({
      name: r.name,
      gender: r.gender,
      rank: r.rank,
      count: r.count,
    }));
  },
});

export const getNamePopularitySummary = query({
  args: {
    name: v.string(),
    gender: v.string(),
    country: v.optional(popularityCountryValidator),
  },
  handler: async (ctx, args) => {
    await requireAuth(ctx); // #201
    // Determine which SSA gender(s) to query. For 'male'/'female' it's a
    // direct mapping. For 'neutral' (or any other value), fetch both M and F
    // and pick the series whose most recent record is more recent — matches
    // the backfill logic so currentRank and the sparkline come from the
    // same gender that update-ranks chose.
    const country = await queryCountry(ctx, args.country);
    const fetchByGender = (g: 'M' | 'F') => seriesFor(ctx, country, args.name, g);

    let records: Awaited<ReturnType<typeof fetchByGender>>;
    if (args.gender === 'male') {
      records = await fetchByGender('M');
    } else if (args.gender === 'female') {
      records = await fetchByGender('F');
    } else {
      const m = await fetchByGender('M');
      const f = await fetchByGender('F');
      const mLatest = m.reduce((y, r) => Math.max(y, r.year), -Infinity);
      const fLatest = f.reduce((y, r) => Math.max(y, r.year), -Infinity);
      // Tiebreaker: more records wins (broader history)
      if (mLatest > fLatest) records = m;
      else if (fLatest > mLatest) records = f;
      else records = m.length >= f.length ? m : f;
    }

    const emptyResult = {
      currentRank: null,
      trend: null as 'rising' | 'falling' | 'steady' | null,
      peakYear: null as number | null,
      peakRank: null as number | null,
      sparklinePoints: [] as number[],
      totalRankedNames: 0,
    };

    if (records.length === 0) {
      return emptyResult;
    }

    // Sort by year ascending
    records.sort((a, b) => a.year - b.year);

    // records is non-empty here, but indexed access is still `T | undefined`
    // under noUncheckedIndexedAccess — pull the endpoints once, with a guard.
    const mostRecent = records[records.length - 1];
    const first = records[0];
    if (!mostRecent || !first) {
      return emptyResult; // unreachable: records.length > 0
    }

    // Current rank: most recent year's rank
    const currentRank = mostRecent.rank;

    // Peak year: year with lowest (best) rank
    const peak = records.reduce((best, r) => (r.rank < best.rank ? r : best), first);
    const peakYear = peak.year;

    // Trend: compare most recent rank to rank 5 years prior
    const fiveYearsAgo = records.find((r) => r.year === mostRecent.year - 5);
    let trend: 'rising' | 'falling' | 'steady' | null = null;
    if (fiveYearsAgo) {
      const diff = mostRecent.rank - fiveYearsAgo.rank;
      if (diff <= -10)
        trend = 'rising'; // rank number decreased = improved
      else if (diff >= 10)
        trend = 'falling'; // rank number increased = worsened
      else trend = 'steady';
    }

    // Sparkline: last 10 years of data, inverted so lower rank = higher point
    const last10 = records.filter((r) => r.year > mostRecent.year - 10);
    const maxRank = Math.max(...last10.map((r) => r.rank));
    const sparklinePoints = last10.map((r) => maxRank - r.rank + 1);

    // Get the highest rank for the chosen gender in the most recent year (1 record via index)
    const highestRankRecord = country
      ? await ctx.db
          .query('countryPopularity')
          .withIndex('by_country_year_gender_retired_rank', (q) =>
            q
              .eq('country', country)
              .eq('year', mostRecent.year)
              .eq('gender', mostRecent.gender)
              .eq('retired', undefined),
          )
          .order('desc')
          .first()
      : await ctx.db
          .query('namePopularity')
          .withIndex('by_year_gender_rank', (q) =>
            q.eq('year', mostRecent.year).eq('gender', mostRecent.gender),
          )
          .order('desc')
          .first();
    const totalRankedNames = highestRankRecord?.rank ?? 0;

    return {
      currentRank,
      trend,
      peakYear,
      peakRank: peak.rank,
      sparklinePoints,
      totalRankedNames,
    };
  },
});

/**
 * Which countries have any popularity data for a name (#534), so the
 * popularity sheet can offer only those. Gender as in getNamePopularity:
 * 'male'/'female', anything else checks both series.
 */
/**
 * A name's newest rank in every country with data for it (#698), for the
 * country list on the popularity sheet: "#12 in 2025". Countries with no data
 * for the name are left out. Uses the same series choice as
 * getNamePopularitySummary, so the list and the sheet agree.
 */
export const getNameCountryRanks = query({
  args: { name: v.string(), gender: v.string() },
  handler: async (
    ctx,
    args,
  ): Promise<{ country: PopularityCountry; rank: number; year: number }[]> => {
    await requireAuth(ctx);
    const out: { country: PopularityCountry; rank: number; year: number }[] = [];
    for (const country of [null, ...DATA_COUNTRIES]) {
      const get = (g: 'M' | 'F') =>
        args.gender === (g === 'M' ? 'female' : 'male')
          ? Promise.resolve([])
          : seriesFor(ctx, country, args.name, g);
      const series = pickSeries(args.gender, await get('M'), await get('F'));
      const newest = series.reduce<(typeof series)[number] | null>(
        (best, r) => (best === null || r.year > best.year ? r : best),
        null,
      );
      if (newest) out.push({ country: country ?? 'us', rank: newest.rank, year: newest.year });
    }
    return out;
  },
});

export const getNameDataCountries = query({
  args: { name: v.string(), gender: v.string() },
  handler: async (ctx, args): Promise<PopularityCountry[]> => {
    await requireAuth(ctx);
    const genders: ('M' | 'F')[] =
      args.gender === 'male' ? ['M'] : args.gender === 'female' ? ['F'] : ['M', 'F'];
    const out: PopularityCountry[] = [];
    for (const country of [null, ...LEGACY_DATA_COUNTRIES]) {
      for (const g of genders) {
        const row = country
          ? await ctx.db
              .query('countryPopularity')
              .withIndex('by_country_name_gender_year', (q) =>
                q.eq('country', country).eq('name', args.name).eq('gender', g),
              )
              .filter((q) => q.neq(q.field('retired'), true))
              .first()
          : await ctx.db
              .query('namePopularity')
              .withIndex('by_name_gender', (q) => q.eq('name', args.name).eq('gender', g))
              .first();
        if (row) {
          out.push(country ?? 'us');
          break;
        }
      }
    }
    return out;
  },
});
