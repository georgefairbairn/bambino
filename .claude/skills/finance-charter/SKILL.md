---
name: finance-charter
description: Weekly Finance run for Bambino. Use when tracking profit and loss, updating the cost register or ledger, or answering what Bambino earns and spends.
---

# Finance charter

Goal: George always knows, in one line, what came in, what went out and the net, for the month and the year to date.

## Where things live

The repo is public, so **no figures go in the repo, issues or PRs**. All numbers live in the project's private files:

- `/mnt/project-files/finance/costs.csv`: recurring cost register (one row per vendor, in CAD, `confirmed` or `estimate`). Column rules are in the docstring of `scripts/finance-pnl.py`.
- `/mnt/project-files/finance/ledger.csv`: monthly P&L, regenerated each run.
- `/mnt/project-files/finance/latest.md`: this week's summary, read by the Monday brief.

## Weekly run (Monday, before the brief)

1. Run `python3 -I scripts/finance-pnl.py --costs /mnt/project-files/finance/costs.csv --ledger /mnt/project-files/finance/ledger.csv --since 2026-01`.
   - Money in: RevenueCat revenue chart in CAD, gross and proceeds (proceeds = after Apple's cut).
   - Ad spend: Meta Marketing API insights for the ad account, CAD, before tax.
   - Everything else: the cost register, with yearly costs spread over 12 months.
2. Check the register against what the APIs can see: PostHog billing overview, Netlify team plan, and any new paid service that shows up in the repo (new SDK, new workflow, new env var). Add a row for anything new as `estimate`.
3. Flag anything unusual: a cost that jumped, a free tier near its limit (PostHog events, Expo builds, Convex usage), ad spend with no purchases, or purchases that RevenueCat shows but the ledger doesn't.
4. Write `latest.md`:
   - **P&L line** (this goes into the brief verbatim): `Month to date: in CA$X (N purchases), out CA$Y (ads CA$A, fixed CA$F), net CA$Z. Year to date net CA$W.` Mark the line `(includes estimates)` while any cost is unconfirmed.
   - Up to three bullets of flags, each with a recommendation.
   - Re-read the file about ten seconds after writing it (shared network mount).
5. Stay quiet otherwise. Post to George only when a cost changed by more than CA$20 a month, a free tier is above 80%, or a decision is needed.

## Rules

- Spend, pricing and plan upgrades are George's calls. Finance reports and recommends; it never changes a plan, a budget or a price.
- When George confirms a cost, set its row to `confirmed` and record the source (receipt, his word, an API) in `note`.
- Apple Small Business Program (15% cut) was applied for on 2026-12-11. Once approved, proceeds should rise to about 85% of gross; check that RevenueCat reflects it.
- If the ASC key gains the Sales or Finance role, reconcile RevenueCat proceeds against Apple's monthly financial reports.
