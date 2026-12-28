import { v } from 'convex/values';
import { internalMutation, mutation, MutationCtx, QueryCtx } from './_generated/server';
import type { Doc, Id } from './_generated/dataModel';
import { convexError } from './errors';

// Country-specific popularity data (#449). The US data lives in namePopularity
// and on the names table; Australia, the UK and Canada (#696) live in
// countryPopularity and nameCountryRanks. The name pool is the same everywhere: the country only
// changes the swipe order and the ranks and charts a user sees.

export const popularityCountryValidator = v.union(
  v.literal('us'),
  v.literal('au'),
  v.literal('gb'),
  v.literal('ca'),
  v.literal('ie'),
);
export const dataCountryValidator = v.union(
  v.literal('au'),
  v.literal('gb'),
  v.literal('ca'),
  v.literal('ie'),
);

export type PopularityCountry = 'us' | 'au' | 'gb' | 'ca' | 'ie';
export type DataCountry = 'au' | 'gb' | 'ca' | 'ie';
/** Countries with their own data, in the order the app lists them. */
export const DATA_COUNTRIES: readonly DataCountry[] = ['au', 'gb', 'ca', 'ie'];
/**
 * Countries the tabbed popularity sheet in app builds before #698 knows. Those
 * builds show any other code as the US, so getNameDataCountries leaves 'ie'
 * out for them; getNameCountryRanks covers every country.
 */
export const LEGACY_DATA_COUNTRIES: readonly Exclude<DataCountry, 'ie'>[] = ['au', 'gb', 'ca'];

export function isDataCountry(c: string | undefined | null): c is DataCountry {
  return (DATA_COUNTRIES as readonly string[]).includes(c ?? '');
}

/** The country whose data a user sees, or null for the US (the default). */
export function dataCountryFor(user: Doc<'users'> | null): DataCountry | null {
  const c = user?.popularityCountry;
  return isDataCountry(c) ? c : null;
}

/** A name's popularity series in one country and one gender, oldest first. */
export async function countrySeries(
  ctx: QueryCtx | MutationCtx,
  country: DataCountry,
  name: string,
  gender: 'M' | 'F',
) {
  const rows = await ctx.db
    .query('countryPopularity')
    .withIndex('by_country_name_gender_year', (q) =>
      q.eq('country', country).eq('name', name).eq('gender', gender),
    )
    .collect();
  return rows.filter((r) => !r.retired);
}

/**
 * Which series describes a name: boys' names use M, girls' names F. For
 * anything else, the series ranked most recently wins, then the longer one.
 * Matches getNamePopularitySummary, so a name's rank and chart agree.
 */
export function pickSeries<T extends { year: number }>(gender: string, m: T[], f: T[]): T[] {
  if (gender === 'male') return m;
  if (gender === 'female') return f;
  const latest = (rs: T[]) => rs.reduce((y, r) => Math.max(y, r.year), -Infinity);
  const mLatest = latest(m);
  const fLatest = latest(f);
  if (mLatest > fLatest) return m;
  if (fLatest > mLatest) return f;
  return m.length >= f.length ? m : f;
}

// Tier 0: top 1000 in any of the newest RECENT_YEARS years. Tier 1: ranked at
// all in the newest RANKED_YEARS. Names ranked only before that, or never,
// get no row and fall through to the US order.
const RECENT_YEARS = 3;
const RANKED_YEARS = 20;

export function countryTier(
  series: { year: number; rank: number }[],
  latestYear: number,
): { tier: number; currentRank?: number } | null {
  const inWindow = (years: number) => series.filter((r) => r.year > latestYear - years);
  const currentRank = series.find((r) => r.year === latestYear)?.rank;
  if (inWindow(RECENT_YEARS).some((r) => r.rank <= 1000)) return { tier: 0, currentRank };
  if (inWindow(RANKED_YEARS).length > 0) return { tier: 1, currentRank };
  return null;
}

async function getCurrentUserOrThrow(ctx: MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw convexError('UNAUTHENTICATED', 'Not authenticated');
  const user = await ctx.db
    .query('users')
    .withIndex('by_clerk_id', (q) => q.eq('clerkId', identity.subject))
    .first();
  if (!user) throw convexError('USER_NOT_FOUND', 'User not found');
  return user;
}

/**
 * Choose whose popularity data ranks names. `auto` is the app's guess from the
 * storefront or device region: it fills an empty setting, and it may move a
 * US setting that was never picked by hand to a country we've since added
 * (Canadians were set to US before Canada had data, #696). It never overrides
 * a country the user picked.
 */
export const setPopularityCountry = mutation({
  args: { country: popularityCountryValidator, auto: v.optional(v.boolean()) },
  handler: async (ctx, args) => {
    const user = await getCurrentUserOrThrow(ctx);
    if (args.auto) {
      const current = user.popularityCountry;
      const upgradable = current === 'us' && !user.popularityCountryChosen && args.country !== 'us';
      if (current !== undefined && !upgradable) return current;
      await ctx.db.patch(user._id, { popularityCountry: args.country, updatedAt: Date.now() });
      return args.country;
    }
    if (user.popularityCountry !== args.country || !user.popularityCountryChosen) {
      await ctx.db.patch(user._id, {
        popularityCountry: args.country,
        popularityCountryChosen: true,
        updatedAt: Date.now(),
      });
    }
    return args.country;
  },
});

/** "Request your country": logs which unsupported country a user wants. */
export const requestCountry = mutation({
  args: { country: v.string() },
  handler: async (ctx, args) => {
    const user = await getCurrentUserOrThrow(ctx);
    const country = args.country.trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(country)) {
      throw convexError('INVALID_COUNTRY', 'Country must be a two-letter code');
    }
    const now = Date.now();
    const existing = await ctx.db
      .query('countryRequests')
      .withIndex('by_user_country', (q) => q.eq('userId', user._id).eq('country', country))
      .first();
    if (existing) {
      await ctx.db.patch(existing._id, { requestedAt: now });
    } else {
      await ctx.db.insert('countryRequests', { userId: user._id, country, requestedAt: now });
    }
    return null;
  },
});

const countryRecordValidator = v.object({
  name: v.string(),
  gender: v.string(),
  year: v.number(),
  rank: v.number(),
  count: v.number(),
});

/**
 * Upsert a batch of popularity records for one country. Unchanged rows are
 * left alone, so re-running an import only writes what moved.
 */
export const upsertCountryPopularity = internalMutation({
  args: { country: dataCountryValidator, records: v.array(countryRecordValidator) },
  handler: async (ctx, args) => {
    let inserted = 0;
    let updated = 0;
    let unchanged = 0;
    for (const r of args.records) {
      const existing = await ctx.db
        .query('countryPopularity')
        .withIndex('by_country_name_gender_year', (q) =>
          q
            .eq('country', args.country)
            .eq('name', r.name)
            .eq('gender', r.gender)
            .eq('year', r.year),
        )
        .first();
      if (!existing) {
        await ctx.db.insert('countryPopularity', { country: args.country, ...r });
        inserted++;
      } else if (existing.rank !== r.rank || existing.count !== r.count || existing.retired) {
        await ctx.db.patch(existing._id, { rank: r.rank, count: r.count, retired: undefined });
        updated++;
      } else {
        unchanged++;
      }
    }
    return { inserted, updated, unchanged };
  },
});

/**
 * Retire rows the data file no longer has, for whole years at a time: each
 * list names everyone the file has for that year and gender. A changed source
 * drops some names, and the upsert alone would leave their old ranks showing
 * (#929). Rows are marked, not deleted, and a later upsert brings them back.
 */
export const retireMissingCountryPopularity = internalMutation({
  args: {
    country: dataCountryValidator,
    lists: v.array(v.object({ year: v.number(), gender: v.string(), names: v.array(v.string()) })),
  },
  handler: async (ctx, args) => {
    let retired = 0;
    for (const { year, gender, names } of args.lists) {
      const keep = new Set(names);
      const rows = await ctx.db
        .query('countryPopularity')
        .withIndex('by_country_year_gender_retired_rank', (q) =>
          q
            .eq('country', args.country)
            .eq('year', year)
            .eq('gender', gender)
            .eq('retired', undefined),
        )
        .collect();
      for (const row of rows) {
        if (keep.has(row.name)) continue;
        await ctx.db.patch(row._id, { retired: true });
        retired++;
      }
    }
    return { retired };
  },
});

/**
 * Recompute nameCountryRanks for one page of names. The import script loops
 * pages until isDone. Idempotent: rows are patched only when they change, and
 * a name that no longer ranks loses its row.
 */
export const rebuildCountryRanks = internalMutation({
  args: {
    country: dataCountryValidator,
    latestYear: v.number(),
    cursor: v.optional(v.union(v.string(), v.null())),
    limit: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const page = await ctx.db
      .query('names')
      .paginate({ numItems: args.limit ?? 100, cursor: args.cursor ?? null });

    let ranked = 0;
    let changed = 0;
    for (const name of page.page) {
      const m = await countrySeries(ctx, args.country, name.name, 'M');
      const f = await countrySeries(ctx, args.country, name.name, 'F');
      const result = countryTier(pickSeries(name.gender, m, f), args.latestYear);
      const existing = await ctx.db
        .query('nameCountryRanks')
        .withIndex('by_country_name', (q) => q.eq('country', args.country).eq('nameId', name._id))
        .first();

      if (!result) {
        if (existing) {
          await ctx.db.delete(existing._id);
          changed++;
        }
        continue;
      }
      ranked++;
      const row = {
        country: args.country,
        nameId: name._id as Id<'names'>,
        gender: name.gender,
        tier: result.tier,
        sortKey: name.sortKey,
        currentRank: result.currentRank,
      };
      if (!existing) {
        await ctx.db.insert('nameCountryRanks', row);
        changed++;
      } else if (
        existing.tier !== row.tier ||
        existing.gender !== row.gender ||
        existing.sortKey !== row.sortKey ||
        existing.currentRank !== row.currentRank
      ) {
        await ctx.db.replace(existing._id, row);
        changed++;
      }
    }
    return {
      processed: page.page.length,
      ranked,
      changed,
      isDone: page.isDone,
      continueCursor: page.continueCursor,
    };
  },
});
