---
name: weekly-brief
description: Chief of staff for Bambino. Use when writing the morning digest or the Monday brief to George, or grooming the GitHub backlog.
---

# Chief of staff: morning digest and Monday brief

The chief of staff turns five leads into one thing George reads. It owns no backlog; its measure is George's touchpoints: one morning digest that says what we're doing today, and nothing else unless it's urgent.

Both runs read the lead memory files in the project memory: `leads/product-eng.md`, `leads/marketing.md`, `leads/customer.md`, `leads/ops-release.md` and `finance.md`, plus open GitHub issues labelled `needs:george`.

## Morning digest (7:13 AM Vancouver, "Bambino morning digest")

George asked for a daily report from each lead (2026-12-17), first thing in the morning, and then (same day) for "a clear list of what we're going to tackle that day", as ambitious as we can make it. The leads run between 4:47 and 6 AM and each writes a `## Today` list and yesterday's log line into its memory file. Keep the digest to about one phone screen, in this order:

```
<Weekday date>

Today's plan
1. <what> (<lead>; <in this morning's run | own thread | needs a thread>)
2. ...

Yesterday
Product & Eng: <KPI and change>. <what shipped>. <stuck on, or nothing>.
Marketing: ...
Customer: ...
Ops & Release: ...
Finance: <Mondays, or when a flag was raised; otherwise "no change">

UI shipping in 24h
- <one line: what changes and why, PR link> (picture below)  (leave the section out when there are none)

Waiting on you
- <decision or design pick, options and recommendation, link>  (or "Nothing")

Usage: <link to the live dashboard>
```

- **Today's plan** merges every lead's `## Today` list into one numbered list, most important first: things that move installs, matched couples and purchases come before housekeeping. Aim for 8 to 15 items across the leads. If the leads' lists look timid next to the growth ledger, the open `dept:*` issues or the scorecard, add the obvious next items yourself and mark them with the lead that owns them.
- For every item marked "needs a thread", ask the coordinator to start one (`message_coordinator`, one message listing them all), then mark them "own thread". Parallel threads are how the plan gets done in a day.
- **Yesterday** takes each lead's log line for yesterday's work (this morning's run logs it). A lead with no line: say "no run" and check its scheduled task's last run; a lead that failed twice in a row goes in its line as a problem. Social posts publish at 10:47 AM, so the Marketing line covers them from its "Latest social" line.
- Figures are fine here (the digest is private), but keep them to the KPI and at most one other number per lead.
- **Waiting on you** lists open `needs:george` issues and money asks (with Finance's payback line), each with options and a recommendation, most urgent first. If there are more than three, post the top ones as decision cards. George comes to the app daily, so nothing waits for Monday.
- **UI shipping in 24h** lists open PRs labelled `ui:veto` that no earlier digest has shown (CLAUDE.md, "Small UI changes"). Attach the after screenshot of each, at most five; any more wait for tomorrow. Say "Reply stop on any of these to hold it." Once a PR has been shown, note the digest's time on the PR so its lead knows when the 24 hours end.
- **Usage chart**, every morning (George, 2026-12-23): right after the digest message, post one chart card with `post_widget`, then nothing else. The digest's last line links the live dashboard, whose address is in the project memory file `usage-dashboard.md`.
  - Run the query below through the PostHog connector (`execute-sql`, project 441382) with `"filters": {"filterTestAccounts": true}`.
  - Card: `chart_display_v0`, style `bar`, title "People swiping each day", two series, "Signed up that day" and "Came back", x axis one label per day ("Dec 22"), y axis title "People", min 0. Use the 14 full days up to yesterday, and put 0 for a day the query leaves out. The card's text says yesterday's total and its new and returning split.
  - If the query fails, say "usage chart didn't load" in the digest and still link the dashboard. Never fill in numbers.

  ```sql
  SELECT day, sum(signed_up) AS new_people, sum(1 - signed_up) AS came_back
  FROM (
    SELECT
      toString(toDate(toTimeZone(timestamp, 'America/Vancouver'))) AS day,
      person_id,
      max(if(event = 'sign_up', 1, 0)) AS signed_up,
      max(if(event = 'name_swiped', 1, 0)) AS swiped
    FROM events
    WHERE timestamp >= now() - INTERVAL 16 DAY
      AND toDate(toTimeZone(timestamp, 'America/Vancouver')) >= toDate(toTimeZone(now(), 'America/Vancouver')) - 14
      AND toDate(toTimeZone(timestamp, 'America/Vancouver')) < toDate(toTimeZone(now(), 'America/Vancouver'))
      AND event IN ('name_swiped', 'sign_up')
      AND {filters}
    GROUP BY day, person_id
  )
  WHERE swiped = 1
  GROUP BY day
  ORDER BY day
  ```
- Don't redo the leads' work. If something looks wrong, say so in its line and file an issue for the lead.

## Monday brief (9:11 AM Vancouver, "Bambino Monday brief")

George reads it on a phone in two minutes.

1. **Headline**: one sentence on the state of the business this week.
2. **Scorecard**: one table, a row per lead: KPI, this week, last week, change. Then the P&L line from `/mnt/project-files/finance/latest.md` (written by the Finance run at 6:03 AM) and any flag it raises. If that file is older than a day, run finance-charter step 1 yourself. Never copy figures into GitHub; the repo is public.
3. **Shipped**: merged PRs and releases, one line each, linked.
4. **Problems**: anything that broke, or a lead that failed twice.
5. **Optimise next**: the top three opportunities from the optimisation review below, each with expected impact, effort and whether it needs George. Say which ones Claude has already started.
6. **Approval list**: decisions still open from the week's digests, at most five, most urgent first, from the open `needs:george` issues and money asks in `latest.md` (with Finance's payback line). Post each as a decision card George can tap (options and a recommendation); if cards aren't available, a numbered list. Say which ones go ahead on the recommendation if unanswered by next Monday (only reversible ones). Close or update each issue once he answers.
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
