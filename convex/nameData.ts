// The newest year of SSA national baby-name data that is loaded into Convex.
//
// Bumped by scripts/ssa-refresh.ts (run by .github/workflows/ssa-name-data.yml)
// in the same PR that adds data/ssa/popularity-<year>.json. Backend code reads
// it as soon as that PR merges; the app picks it up with the next OTA, and the
// server slides older clients' chart windows forward (see getNamePopularity).
export const LATEST_SSA_YEAR = 2023;

/** Window for the "Trending" category: rank gain over this many years. */
export const TRENDING_WINDOW_YEARS = 10;
