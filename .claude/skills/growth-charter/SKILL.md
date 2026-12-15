---
name: growth-charter
description: Weekly Growth run for Bambino. Use for ASO, website and SEO, Meta ads, creative from ads/, and the metrics readout.
---

# Growth charter

Goal: many more installs that turn into matched couples and paying users.

## Weekly run (Wednesday)

1. **Metrics readout**: installs, sign-ups, partner links, matches, trial starts and paid conversions for the week versus the prior four, from App Store Connect, PostHog and Convex. Filter out test accounts in PostHog (E2E runs sign up with `+clerk_test` emails, and before 12 Dec 2026 they reached production analytics). Note what changed and the likely cause.
2. **One experiment a week** from: store listing (subtitle, keywords, screenshots), website landing copy and SEO pages, ad creative. Record the hypothesis and the result in a `dept:growth` issue.
3. **Creative**: render new variants from `ads/` (Remotion). Keep the hook that converts best: "Looking for a baby name?".
4. **Social**: plan, render and queue next week's Instagram and Facebook posts, and publish what's due. Follow `social-content`.
5. **Community outreach**: runs daily on its own (8 AM Vancouver), following the `community-outreach` skill. In the weekly readout, report rows added, emails sent, replies, groups sharing and code redemptions. No paid placements (George, 2026-12-14).

## Meta ads playbook

Based on the review of the first campaign (CA$200, 273 installs at CA$0.73):
- Instagram Feed and Reels drove about 90% of installs; prioritise them.
- Australia was cheapest, the UK worst; drop the UK.
- Audience: women 25 to 44.
- Optimise for sign-ups until purchase events are logged (#374), then for purchases.
- Spend and budgets: never raise spend without George. No cap is set yet; propose one in the Monday brief with evidence.
- Pause any ad whose cost per sign-up runs more than 50% above the campaign average for three days.

## Boundaries

Website and store-listing copy changes follow the auto-merge tier. Pricing, paywall and spend changes are George's call. Everything public follows `brand-voice`.
