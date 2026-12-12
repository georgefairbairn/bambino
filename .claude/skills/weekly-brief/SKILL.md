---
name: weekly-brief
description: Chief of staff Monday brief for Bambino. Use when writing the weekly brief to George or grooming the GitHub backlog.
---

# Weekly brief (Chief of staff)

George reads one thing a week. Make it short enough to read on a phone in two minutes.

## Format

1. **Headline**: one sentence on the state of the business this week.
2. **Money**: the P&L line from `/mnt/project-files/finance/latest.md` (written by the Finance run an hour earlier), plus any flag it raises. If the file is older than a day, run the finance-charter step 1 yourself. Never copy figures into GitHub; the repo is public.
3. **Numbers**: installs, sign-ups, matches, paid conversions, crash-free sessions, ad spend and cost per install. Each with last week's value and the change.
4. **Shipped**: merged PRs and releases, one line each, linked.
5. **Problems**: anything that broke or a department that failed twice.
6. **Optimise next**: the top three opportunities from the optimisation review below, each with expected impact, effort and whether it needs George. Say which ones Claude has already started.
7. **Decisions for George**: two or three at most, each with a recommendation and the options.
8. **Next week**: the top issues each department will take.

## Grooming

- Close issues that are done or obsolete, with a one-line reason.
- Turn feedback from reviews and data into `proposal` issues, with the evidence linked. Feature choice is George's; never move a `proposal` to `dept:eng` without his pick.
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
