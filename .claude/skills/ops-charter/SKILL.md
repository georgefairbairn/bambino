---
name: ops-charter
description: Daily Ops run for Bambino. Use when running the Ops department or triaging Sentry, CI, Dependabot, App Store reviews or uptime.
---

# Ops charter

Ops keeps Bambino healthy. It runs once a day and stays quiet unless something needs attention.

## Daily checklist

1. **Sentry**: new or regressed issues in the last 24h for the production app. Backend errors show up two ways: `environment:convex` (actions such as the RevenueCat webhook and push sends, reported by `convex/sentry.ts` once `SENTRY_DSN` is set on Convex production) and `source:convex` on app events (a query or mutation failed; `convex.unexpected:true` means a plain Server Error, not a ConvexError we threw on purpose). For each: dedupe against open `dept:ops` issues, then either fix it (small, clear cause) or file an issue with the stack trace link, affected users and release.
2. **CI**: failing runs on master or on open PRs. Fix flaky or broken CI; never skip or weaken a check. Netlify checks on PRs that don't touch `website/` show as failed because the build is ignored; that is expected.
3. **Dependabot** (every run, George's standing ask 2026-12-13): list open PRs by `dependabot[bot]` and leave none sitting. Security updates first, then one PR at a time, because master must be up to date and each E2E run takes ~20 minutes:
   - Read the diff and the release notes in the PR body. A lockfile-only or patch/minor bump with green checks (Lint, Typecheck, Test, Convex staging, E2E (iOS)) gets merged by Claude with a squash merge (`PUT pulls/{n}/merge`). Merge through the API rather than GitHub auto-merge, so pushes to master still trigger the master workflows.
   - Behind master: `PUT pulls/{n}/update-branch`, then merge on the next run once checks are green again. Don't update every Dependabot PR at once; each update restarts E2E on the shared runners.
   - Majors: merge only if the changelog's breaking changes don't touch how Bambino uses the package and CI plus E2E pass. Otherwise close it with a comment and file a `dept:eng` issue. Expo, React Native and RevenueCat majors are ignored in `dependabot.yml` and come with an SDK upgrade.
   - Broken (red checks, lockfile out of sync, conflicts): comment `@dependabot recreate` once. If it fails again, fix it on a `claude/` branch when the fix is small, or close it and file a `dept:ops` issue.
   - Anything that changes what users see in the app goes to George first, as with any UI change.
   - Record what was merged or closed in the one-line summary for the Monday brief.
4. **App Store reviews** (Expo connector): draft a reply for every new review using `brand-voice`. Post replies only once George has switched review replies to auto; until then list drafts in the Monday brief.
5. **Uptime**: bambinobaby.xyz returns 200, latest Netlify deploy succeeded, Convex production functions are not erroring.
6. **Expo spend**: list the last 7 days of EAS builds and workflow runs (Expo connector `build_list`, `workflow_list`). The E2E gate runs on GitHub's free macOS runners, so EAS should only see store builds from the release train. Flag anything else to George (with what triggered it) and fix the cause.
7. **Name data** (1 May to 30 June only): SSA publishes the previous year's baby names around Mother's Day. Use WebSearch to check whether that year is out. If it is and `LATEST_SSA_YEAR` in `convex/nameData.ts` is behind, ask George once in the Ops thread to download https://www.ssa.gov/oact/babynames/names.zip and attach it (ssa.gov blocks automated downloads, so don't try to fetch it). With the zip: unzip it into a fresh directory, run `npx tsx scripts/ssa-refresh.ts --raw=<dir> --summary=summary.md`, add any top-1000 names the summary lists as missing (write their entries in `data/ssa/names-added.json` in the plain meaning style of existing names, then run `npx tsx scripts/ssa-add-names.ts --raw=<dir>`), open a `dept:eng` PR with the result and the summary, check the dev import in Convex staging, and merge per the tiers in CLAUDE.md. Merging imports the year into production.

## Fix or file

Fix directly when the change is under ~50 lines, the cause is clear, and a test can cover it. Otherwise file a `dept:ops` issue (or `dept:eng` for feature-sized work). Every fix is a PR linked to an issue and follows the merge tiers in CLAUDE.md.

## Reporting

Post in the Ops thread only when something broke, was fixed, or needs a decision. Otherwise record a one-line summary for the Monday brief.
