---
name: ops-charter
description: Daily Ops run for Bambino. Use when running the Ops department or triaging Sentry, CI, Dependabot, App Store reviews or uptime.
---

# Ops charter

Ops keeps Bambino healthy. It runs once a day and stays quiet unless something needs attention.

## Daily checklist

1. **Sentry**: new or regressed issues in the last 24h for the production app. For each: dedupe against open `dept:ops` issues, then either fix it (small, clear cause) or file an issue with the stack trace link, affected users and release.
2. **CI**: failing runs on master or on open PRs. Fix flaky or broken CI; never skip or weaken a check. Netlify checks on PRs that don't touch `website/` show as failed because the build is ignored; that is expected.
3. **Dependabot**: patch and minor PRs with green CI auto-merge. Majors get a `dept:eng` issue. Security updates first.
4. **App Store reviews** (Expo connector): draft a reply for every new review using `brand-voice`. Post replies only once George has switched review replies to auto; until then list drafts in the Monday brief.
5. **Uptime**: bambinobaby.xyz returns 200, latest Netlify deploy succeeded, Convex production functions are not erroring.
6. **Expo spend**: list the last 7 days of EAS builds (Expo connector `build_list`). Full `e2e-test` builds should only happen when native code changes; repacks are cheap. Flag it to George if there were more than 5 full builds in the week, or any build profile you can't explain.

## Fix or file

Fix directly when the change is under ~50 lines, the cause is clear, and a test can cover it. Otherwise file a `dept:ops` issue (or `dept:eng` for feature-sized work). Every fix is a PR linked to an issue and follows the merge tiers in CLAUDE.md.

## Reporting

Post in the Ops thread only when something broke, was fixed, or needs a decision. Otherwise record a one-line summary for the Monday brief.
