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

Pricing: one non-subscription purchase, shared by linked partners, unlocks every match after the first, proposing or accepting a final name, and unlimited swipes. Free: the shortlist, partner linking, 100 swipes a day (+100 once when partners link). When swipes run out, a screen replaces the cards with a countdown, the partner code (if not linked), Explore Premium and Remind Me Tomorrow. The Premium page has "Have a discount code?", which opens Apple's offer code redemption.

DEMO ACCOUNT (Guideline 2.1: the in-app purchase is testable here)

Email: {{DEMO_EMAIL}}
Password: {{DEMO_PASSWORD}}

Linked to partner "Alex", with 8 matches and a pending proposal. Free tier, so the paywall and purchase flow are available.

SUGGESTED REVIEW FLOW

1. On the welcome screen, tap Log In and use the account above. (New users choose "Start on my own" or "My partner sent me a code", which links them to their partner on sign-up. Setup ends with an optional Premium offer comparing Free and Premium; Not Now skips it.)
2. Explore: swipe right to like, left to pass (100 free a day). Tap a name for its meaning and popularity. Filters narrow by gender, origin or category, and switch popularity data between the US, Canada, the UK, Ireland and Australia. The speaker button reads a name aloud.
3. Matches: the first match shows in full; the other 7 are blurred, and Propose shows a lock.
4. Tap a blurred row or the locked Propose to open the paywall (a short animated story of matches and proposals) and buy with a Sandbox Apple ID. All 8 unlock, as does Propose.
5. Alex's proposal is at the top of Matches. Declining is free; Accept is locked on the free tier and opens the same paywall.
6. Settings: partner, share code, voice (US or UK accent, female or male), "How It Works" (replays the story), name-ideas email switch, feedback and Delete Account.

Newly linked partners see a one-time "You're linked" screen; the demo account is already linked.

SIGN-IN
Email and password (use this for review), Sign in with Apple, or Google.

ACCOUNT DELETION
Settings, then Delete Account, permanently removes the account and its data (Guideline 5.1.1(v)).

USER-GENERATED CONTENT
Match notes and proposal messages, visible only to the two linked partners. No public profiles, following, comments or messaging. Share on Matches links to a card on bambinobaby.xyz that shows only names from Bambino's own list, never user text.

PRIVACY
Analytics, crash reporting, purchases through RevenueCat, and Meta's ad-measurement SDK, all in the privacy labels. No tracking, IDFA or in-app ads. The weekly name-ideas email is opt-in (onboarding step and Settings switch), with one-tap unsubscribe. Privacy policy and terms: linked from sign-up and Settings.

CONTACT
George Fairbairn, hello@bambinobaby.xyz
