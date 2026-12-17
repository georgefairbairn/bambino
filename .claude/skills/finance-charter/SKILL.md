---
name: finance-charter
description: Weekly Finance run for Bambino. Use when tracking profit and loss, updating the cost register or ledger, or answering what Bambino earns and spends.
---

# Finance charter

Goal: George always knows, in one line, what came in, what went out and the net, for the month and the year to date. **KPI: monthly net in CAD.** Second: proceeds per install against cost per install. Memory file: the project memory note `finance.md` (figures may go there: it's private). Follow the lead run in CLAUDE.md ("Leads"), with one log line per weekly run.

Finance also does a **payback check** on every spend ask before it reaches George: for each open `needs:george` issue or lead memory ask that involves money, add a line to `latest.md` with the expected cost, the expected installs or revenue, and whether it pays back at current unit economics.

## Where things live

The repo is public, so **no figures go in the repo, issues or PRs**. Numbers live in two private places:

- **Notion "Bambino HQ" page** (https://app.notion.com/p/325d3b583082801583e6f00074baf432), George's hub for non-coding work. Under **Money** it has two inline databases:
  - **Costs** (data source `collection://434d3b58-3082-815c-9870-000b5cb3a3b1`): the cost register and **source of truth**. George edits it when a bill changes. Columns: Item, Vendor, Amount CAD, Period (monthly, yearly, one-off), Start and End (YYYY-MM), Status (confirmed, estimate), Note.
  - **P&L by month (CAD)** (data source `collection://434d3b58-3082-819b-85ac-000b71f06e88`): one row per month, written by this run.
- **Project files**, the working copy the script reads and writes:
  - `/mnt/project-files/finance/costs.csv`: export of the Notion Costs database. Column rules are in the docstring of `scripts/finance-pnl.py`.
  - `/mnt/project-files/finance/ledger.csv`: monthly P&L, regenerated each run.
  - `/mnt/project-files/finance/latest.md`: this week's summary, read by the Monday brief.

## Weekly run (Monday 6:03 AM, before the digest and brief)

1. Export the Notion Costs database to `costs.csv` (vendor, item, amount_cad, period, start, end, status, note). If Notion is unreachable, use the existing CSV and say so in `latest.md`.
2. Run `python3 -I scripts/finance-pnl.py --costs /mnt/project-files/finance/costs.csv --ledger /mnt/project-files/finance/ledger.csv --since 2026-01`.
   - Money in: RevenueCat revenue chart in CAD, gross and proceeds (proceeds = after Apple's cut).
   - Ad spend: Meta Marketing API insights for the ad account, CAD, before tax.
   - Everything else: the cost register, with yearly costs spread over 12 months.
3. Check the register against what the APIs can see: PostHog billing overview, Netlify team plan, and any new paid service that shows up in the repo (new SDK, new workflow, new env var). Add a row for anything new as `estimate` in Notion Costs.
4. Flag anything unusual: a cost that jumped, a free tier near its limit (PostHog events, Expo builds, Convex usage), ad spend with no purchases, or purchases that RevenueCat shows but the ledger doesn't.
5. Write `latest.md`:
   - **P&L line** (this goes into the brief verbatim): `Month to date: in CA$X (N purchases), out CA$Y (ads CA$A, fixed CA$F), net CA$Z. Year to date net CA$W.` Mark the line `(includes estimates)` while any cost is unconfirmed.
   - Up to three bullets of flags, each with a recommendation.
   - Re-read the file about ten seconds after writing it (shared network mount).
6. Update the Notion **P&L by month** database: one row per month from `ledger.csv` (update existing rows by Month, add new ones), with `Includes estimates` ticked when that month has any estimated cost. Add any new cost rows from step 3 to the Notion Costs database too.
7. Stay quiet otherwise. Post to George only when a cost changed by more than CA$20 a month, a free tier is above 80%, or a decision is needed.

## Rules

- Spend, pricing and plan upgrades are George's calls. Finance reports and recommends; it never changes a plan, a budget or a price.
- When George confirms a cost, set its Notion row to `confirmed` and record the source (receipt, his word, an API) in `note`.
- Apple Small Business Program (15% cut) was applied for on 2026-12-11. Once approved, proceeds should rise to about 85% of gross; check that RevenueCat reflects it.
- If the ASC key gains the Sales or Finance role, reconcile RevenueCat proceeds against Apple's monthly financial reports.
