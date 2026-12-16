<!--
App Review notes, uploaded with every store release by scripts/asc-release.mjs
(this comment is stripped). Keep them true to the app: any PR that changes a
flow described here (pricing, the paywall, the demo account's state, sign-in,
account deletion, user-generated content, privacy) updates this file too.
Placeholders: {{VERSION}}, {{WHATS_NEW}} (from releases/store/<version>.md),
{{DEMO_EMAIL}} and {{DEMO_PASSWORD}} (copied from the live version's review
details, never stored here: this repo is public).
-->
WHAT'S NEW IN {{VERSION}}
{{WHATS_NEW}}

Pricing: a one-time purchase, shared by linked partners, unlocks every match after the first and proposing or accepting a final name. There's no subscription. The shortlist and partner linking are free. Free users get 100 swipes a day. Linking a partner gives each of them 100 extra swipes once. After the daily swipes run out, a sheet offers to invite a partner or open the Premium page; Premium (the same one-time purchase, covering both partners) removes the daily limit. The Premium page also has "Have a discount code?", which opens Apple's offer code redemption page.

DEMO ACCOUNT (Guideline 2.1: the in-app purchase is testable here)

Email: {{DEMO_EMAIL}}
Password: {{DEMO_PASSWORD}}

Linked to partner "Alex", with 8 matches and a pending proposal. Free tier, so the paywall and purchase flow are available.

HOW IT WORKS

Partners swipe separately. Names both like become matches, and either can propose one as the final pick for the other to accept or decline.

SUGGESTED REVIEW FLOW

1. On the welcome screen, tap Log In ("Already have an account?") and sign in with the account above. New users instead choose "Start on my own" or "My partner sent me a code"; the second asks for the partner's 8-character code before sign-up and links the two accounts once the account exists.
2. Explore: swipe right to like, left to pass. The demo account has the free daily limit of 100 swipes; after that the limit sheet appears and the Premium page can be opened from it. Tap a name for its meaning and popularity. Filters narrow by gender, origin or category, and "Popularity data" in Filters switches rankings and charts between the United States, Australia and the United Kingdom (official birth records).
3. Matches: the first match shows in full. The other 7 are blurred placeholders, locked on the free tier. Propose shows a lock on the free tier.
4. Tap a blurred row (or the locked Propose) to open the paywall, a short animated story of how matches and proposals work, and buy with your Sandbox Apple ID. All 8 unlock and Propose unlocks.
5. Alex's proposal sits at the top of Matches. Declining is free. Accept shows a lock on the free tier and opens the same paywall; after buying, it can be accepted.
6. Settings: linked partner, share code, "How Matches Work" (replays the story), the name-ideas email switch, feedback form and Delete Account.

When two accounts link, both see a one-time "You're linked" screen explaining what linking gives them. The demo account is already linked, so it won't appear there.

SIGN-IN
Email and password (use this for review), Sign in with Apple, or Google.

ACCOUNT DELETION
Settings, then Delete Account, permanently removes the account and its data (Guideline 5.1.1(v)).

USER-GENERATED CONTENT
A note on matched names and an optional message on proposals, visible only to two partners linked by an 8-character share code. No public profiles, following, comments or messaging. Share on Matches makes a link to a card on bambinobaby.xyz showing the couple's top names; it only shows names from Bambino's own list, never anything a user typed.

PRIVACY
Analytics, crash reporting, purchases through RevenueCat, and Meta's ad-measurement SDK, all in the privacy labels. No tracking, IDFA or in-app ads. The weekly name-ideas email is opt-in only (an onboarding step and a Settings switch); it uses the account's email address and every email has a one-tap unsubscribe. Privacy policy and terms: linked from sign-up and Settings.

CONTACT
George Fairbairn, hello@bambinobaby.xyz
