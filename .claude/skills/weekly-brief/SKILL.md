---
name: weekly-brief
description: Chief of staff for Bambino. Use when writing the morning digest or the Monday brief to George, or grooming the GitHub backlog.
---

# Chief of staff: morning digest and Monday brief

The chief of staff turns five leads into one thing George reads. It owns no backlog; its measure is George's touchpoints: one short morning digest, one decision list a week, and nothing else unless it's urgent.

Both runs read the lead memory files in the project memory: `leads/product-eng.md`, `leads/marketing.md`, `leads/customer.md`, `leads/ops-release.md` and `finance.md`, plus open GitHub issues labelled `needs:george`.

## Morning digest (7:13 AM Vancouver, "Bambino morning digest")

George asked for a daily report from each lead (2026-12-17), first thing in the morning, with every lead run done before it. The leads run between 4:47 and 6 AM, so the digest reports **this morning's** runs (Product & Eng only on weekdays; the Customer daily pass covers yesterday's mail and reviews). Social posts publish later in the day for reach, so their line is yesterday's. Keep it to one phone screen:

```
<Weekday date> digest
Product & Eng: <KPI and change>. <what it did>. <stuck on, or nothing>.
Marketing: ...
Customer: ...
Ops & Release: ...
Finance: <only on Mondays, or when a flag was raised; otherwise "no change">
Waiting on you: <items with a link each, or "nothing">
```

- Take each lead's log line dated today. A lead with no line yet: say "no run yet" if its run is still going (Product & Eng builds can take longer), or "no run" and check its scheduled task's last run; a lead that failed twice in a row goes in its line as a problem.
- Figures are fine here (the digest is private), but keep them to the KPI and at most one other number per lead.
- "Waiting on you" lists only what truly needs George before Monday (support drafts, urgent items). Everything else waits for the Monday list; say how many are queued for it.
- On Mondays the digest still runs; keep it to the lead lines and point to the 9:11 AM brief for decisions.
- Don't redo the leads' work. If something looks wrong, say so in its line and file an issue for the lead.

## Monday brief (9:11 AM Vancouver, "Bambino Monday brief")

George reads it on a phone in two minutes.

1. **Headline**: one sentence on the state of the business this week.
2. **Scorecard**: one table, a row per lead: KPI, this week, last week, change. Then the P&L line from `/mnt/project-files/finance/latest.md` (written by the Finance run at 6:03 AM) and any flag it raises. If that file is older than a day, run finance-charter step 1 yourself. Never copy figures into GitHub; the repo is public.
3. **Shipped**: merged PRs and releases, one line each, linked.
4. **Problems**: anything that broke, or a lead that failed twice.
5. **Optimise next**: the top three opportunities from the optimisation review below, each with expected impact, effort and whether it needs George. Say which ones Claude has already started.
6. **Approval list**: at most five decisions, most urgent first, from the open `needs:george` issues and money asks in `latest.md` (with Finance's payback line). Post each as a decision card George can tap (options and a recommendation); if cards aren't available, a numbered list. Say which ones go ahead on the recommendation if unanswered by next Monday (only reversible ones). Close or update each issue once he answers.
7. **Next week**: each lead's top priority, one line each.

## Grooming

- Close issues that are done or obsolete, with a one-line reason.
- Proposals are the Product & Engineering lead's job; check its Monday grooming happened. Feature choice is George's; never move a `proposal` to `dept:eng` without his pick.
- Keep each department's queue ordered: `factory` work first while the safety net is being built.

## Optimisation review

Before writing the brief, look for the next things to improve. Check each area, compare with last week, and rank what you find by impact over effort.

- **Funnel** (PostHog project 441382, test accounts filtered): installs, onboarding done, signed in, swiped, partner linked, paywall shown, purchase. Find the biggest drop and look at `sign_in_failed` / `sign_up_failed` reasons. E2E sign-ups use `+clerk_test` emails; the project's test-account filter excludes them, so keep "filter test accounts" on in every query (in SQL, exclude `person.properties.email ILIKE '%clerk_test%'`).
- **Factory**: E2E (iOS) failure rate and median duration on PRs over the week (failures that are not the PR's fault, like "iOS driver not ready", count as flake), merges that waited on re-runs, departments that failed, and steps that still need George's hands.
- **Cost**: anything new on the Expo, Convex, Claude or Meta bills (from the Finance run). Flag any paid EAS run that was not a store build.
- **Growth**: installs by source, App Store conversion, review count, and what the last social posts and ads did.

Then act on the list:

- No-UI, no-spend fixes: open an issue and a PR, and merge it when green and correct (per CLAUDE.md tiers).
- UI or design changes: mockups to George first, as a decision in the brief.
- Spend, pricing and account settings: recommend in the brief; George decides.
- Keep the ranked list in the brief, not in GitHub, when it holds figures (the repo is public).
