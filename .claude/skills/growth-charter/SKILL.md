---
name: growth-charter
description: Daily and weekly Growth runs for Bambino. Use for ASO, website and SEO, Meta ads, creative from ads/, and the metrics readout.
---

# Growth charter

Goal: many more installs that turn into matched couples and paying users.

## Daily run

George asked for a daily Growth run (2026-12-14) until installs grow; the scheduled task "Bambino Growth daily" runs it at about 1 PM Vancouver. Each day:

1. **Numbers**: Search Console (the `GSC_SERVICE_ACCOUNT_B64` service account owns `sc-domain:bambinobaby.xyz`), Bing Webmaster, App Store downloads, PostHog installs, sign-ups and purchases (test accounts filtered), website views and App Store clicks, and ad spend if a test is running. Compare with yesterday and the 7-day average, in two or three lines.
2. **Watch**: In-App Events, press and outreach replies that need George, and anything broken (sitemap errors, pages dropping out of the index, feeds).
3. **Act**: one concrete growth task from the growth ledger: the top free item that needs no UI change. Update its status.

Community outreach and social posts have their own scheduled tasks; read their results rather than redo them.

## Weekly run (Wednesday)

1. **Metrics readout**: installs, sign-ups, partner links, matches, trial starts and paid conversions for the week versus the prior four, from App Store Connect, PostHog and Convex. Filter out test accounts in PostHog (E2E runs sign up with `+clerk_test` emails, and before 12 Dec 2026 they reached production analytics). Note what changed and the likely cause.
2. **One experiment a week** from: store listing (subtitle, keywords, screenshots), website landing copy and SEO pages, ad creative. Record the hypothesis and the result in a `dept:growth` issue.
3. **Creative**: render new variants from `ads/` (Remotion). Keep the hook that converts best: "Looking for a baby name?".
4. **Social**: plan, render and queue next week's Instagram and Facebook posts, and publish what's due. Follow `social-content`.
5. **Community outreach**: runs daily on its own (8 AM Vancouver), following the `community-outreach` skill. In the weekly readout, report rows added, emails sent, replies, groups sharing and code redemptions. No paid placements (George, 2026-12-14).

## Growth scout (every Wednesday run, after the readout)

George wants new growth ideas to surface without him asking (2026-12-15). Spend about 30 minutes:

1. **Scan.** Platform news (Apple developer news and App Store Connect release notes, ads.apple.com, Meta, Google Play, Pinterest, TikTok); the App Store's "baby names" search in the US, CA, UK and AU (new rivals, their screenshots, prices, rating counts, In-App Events); news hooks for the next 8 weeks (name data releases, celebrity babies, seasons and holidays); and the readout's biggest drop-off.
2. **Log.** Add each idea worth doing to the growth opportunities ledger (the private artifact named in the project memory note `growth-opportunities.md`), with evidence, impact, effort and cost. Re-rank it. Drop ideas the data has killed.
3. **Act.** Start the top free idea that needs no UI change in the same run, within the autonomy tiers. UI changes go to George as mockups first; anything that costs money goes to him with the expected cost and payback. At most two new asks of George a week.
4. **Unit economics check.** A paid channel only makes sense if its cost per install is below what an install earns (proceeds per install, about CA$0.20 in Dec 2026 at 2.8% install-to-purchase and CA$6.99 proceeds). Recompute this monthly before proposing spend.
5. **Report.** One line in the Monday brief: the best new idea and what was started.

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
