import { v } from 'convex/values';
import { internalMutation, type MutationCtx } from './_generated/server';
import type { Doc } from './_generated/dataModel';
import { deriveCategories, maskFor, orderCategories } from './categories';
import { countrySeries, countryTier, DATA_COUNTRIES, pickSeries } from './countries';
import { LATEST_SSA_YEAR } from './nameData';
import { rankToTier } from './popularity';

type Series = { year: number; rank: number; count: number }[];

/** The rank a name shows: its newest-year one, else its most recent one. */
function rankIn(series: Series): { rank: number; year: number } | null {
  let best: { rank: number; year: number } | null = null;
  for (const r of series) if (!best || r.year > best.year) best = r;
  return best;
}

/** Same rule as popularity:updateNamesWithCurrentRank. */
function primaryFor(gender: string, m: Series, f: Series): 'male' | 'female' | undefined {
  if (gender === 'male' || gender === 'female') return gender;
  const mr = rankIn(m);
  const fr = rankIn(f);
  if (!mr && !fr) return undefined;
  const useMale = mr && (!fr || mr.year > fr.year || (mr.year === fr.year && mr.rank <= fr.rank));
  return useMale ? 'male' : 'female';
}

async function moveCounts(ctx: MutationCtx, from: Doc<'names'>, to: Doc<'names'>) {
  const now = Date.now();
  for (const [name, by] of [
    [from, -1],
    [to, 1],
  ] as const) {
    const { origin, gender } = name;
    const categoryMask = name.categoryMask ?? 0;
    const byOrigin = await ctx.db
      .query('nameOriginStats')
      .withIndex('by_origin_gender', (q) => q.eq('origin', origin).eq('gender', gender))
      .unique();
    if (byOrigin) {
      if (byOrigin.count + by <= 0) await ctx.db.delete(byOrigin._id);
      else await ctx.db.patch(byOrigin._id, { count: byOrigin.count + by, updatedAt: now });
    } else if (by > 0) {
      await ctx.db.insert('nameOriginStats', { origin, gender, count: 1, updatedAt: now });
    }
    const byMask = await ctx.db
      .query('nameCategoryStats')
      .withIndex('by_mask_gender_origin', (q) =>
        q.eq('categoryMask', categoryMask).eq('gender', gender).eq('origin', origin),
      )
      .unique();
    if (byMask) {
      if (byMask.count + by <= 0) await ctx.db.delete(byMask._id);
      else await ctx.db.patch(byMask._id, { count: byMask.count + by, updatedAt: now });
    } else if (by > 0) {
      await ctx.db.insert('nameCategoryStats', {
        categoryMask,
        gender,
        origin,
        count: 1,
        updatedAt: now,
      });
    }
  }
}

/**
 * Correct which sex a name is labelled with (#864), and everything copied or
 * worked out from that label: the rank and tier, the categories (Unisex comes
 * from the label), the Filters counts, the country ranks, and the copy on each
 * swipe. Likes and matches point at the name itself, so they are untouched.
 * A name that already has the label is a noop, and correcting it back to
 * 'neutral' undoes it. Each name reads its full popularity history, so send
 * about 10 at a time.
 */
export const applyGenderCorrections = internalMutation({
  args: {
    corrections: v.array(
      v.object({
        name: v.string(),
        gender: v.union(v.literal('male'), v.literal('female'), v.literal('neutral')),
      }),
    ),
    // Newest year of each country's data, as in countries:rebuildCountryRanks.
    countryYears: v.object({
      au: v.number(),
      gb: v.number(),
      ca: v.number(),
      ie: v.number(),
    }),
  },
  handler: async (ctx, args) => {
    let applied = 0;
    let noop = 0;
    let selectionsUpdated = 0;
    const notFound: string[] = [];

    for (const { name, gender } of args.corrections) {
      const row = await ctx.db
        .query('names')
        .withIndex('by_name', (q) => q.eq('name', name))
        .first();
      if (!row) {
        notFound.push(name);
        continue;
      }
      if (row.gender === gender) {
        noop++;
        continue;
      }

      const usSeries = (g: 'M' | 'F') =>
        ctx.db
          .query('namePopularity')
          .withIndex('by_name_gender', (q) => q.eq('name', name).eq('gender', g))
          .collect();
      const seriesM = (await usSeries('M')).filter((r) => r.year <= LATEST_SSA_YEAR);
      const seriesF = (await usSeries('F')).filter((r) => r.year <= LATEST_SSA_YEAR);
      const primaryGender = primaryFor(gender, seriesM, seriesF);
      const newest = rankIn(primaryGender === 'female' ? seriesF : seriesM);
      const currentRank = newest?.rank;

      const derived = deriveCategories({ gender, primaryGender, currentRank, seriesM, seriesF });
      const categories = orderCategories(
        (row.categories ?? []).includes('celebrity') ? [...derived, 'celebrity'] : derived,
      );
      const patch = {
        gender,
        primaryGender,
        categories,
        categoryMask: maskFor(categories),
        // Names never in the US data keep the tier they were added with.
        ...(currentRank !== undefined && {
          currentRank,
          popularityTier: rankToTier(currentRank),
        }),
      };
      await ctx.db.patch(row._id, patch);
      await moveCounts(ctx, row, { ...row, ...patch });

      for (const country of DATA_COUNTRIES) {
        const existing = await ctx.db
          .query('nameCountryRanks')
          .withIndex('by_country_name', (q) => q.eq('country', country).eq('nameId', row._id))
          .first();
        const m = await countrySeries(ctx, country, name, 'M');
        const f = await countrySeries(ctx, country, name, 'F');
        const result = countryTier(pickSeries(gender, m, f), args.countryYears[country]);
        if (!result) {
          if (existing) await ctx.db.delete(existing._id);
          continue;
        }
        const rankRow = {
          country,
          nameId: row._id,
          gender,
          tier: result.tier,
          sortKey: row.sortKey,
          currentRank: result.currentRank,
        };
        if (existing) await ctx.db.replace(existing._id, rankRow);
        else await ctx.db.insert('nameCountryRanks', rankRow);
      }

      const swipes = await ctx.db
        .query('selections')
        .withIndex('by_name', (q) => q.eq('nameId', row._id))
        .collect();
      for (const s of swipes) {
        await ctx.db.patch(s._id, { gender, categoryMask: patch.categoryMask });
        selectionsUpdated++;
      }
      applied++;
    }
    return { applied, noop, notFound, selectionsUpdated };
  },
});
