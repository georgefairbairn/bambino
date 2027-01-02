# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm start                # Start Expo dev server
npm run ios              # Build & run on iOS (dev client)
npm run android          # Build & run on Android (dev client)
npm run lint             # Run ESLint with Prettier
npm test                 # Convex backend tests (convex-test + vitest; fixtures in convex/test.helpers.ts)
npx convex dev           # Start Convex backend dev server (must run alongside Expo)
npm run seed:names       # Seed baby names into Convex
npm run seed:popularity  # Seed historical popularity data
npm run process:ssa      # Process raw SSA data files
npm run extract-names    # Extract candidate names from SSA data files
npm run enrich-names     # Enrich extracted names via Claude API (needs ANTHROPIC_API_KEY)
```

Name popularity comes from the SSA national baby-name data (ssa.gov/oact/babynames). 1880-2023 is in `data/popularity.json` + `data/popularity-new.json`; each later year is `data/ssa/popularity-<year>.json`, and `LATEST_SSA_YEAR` in `convex/nameData.ts` is the newest loaded year. ssa.gov refuses automated downloads (403 from GitHub runners and the Claude sandbox), so a person downloads `names.zip` and Claude runs `npx tsx scripts/ssa-refresh.ts --raw=<unzipped dir>` and opens a PR with the new year file. Names new to the SSA top 1000 go in `data/ssa/names-added.json`, and `scripts/ssa-add-names.ts` adds them with their history. The PR's Convex staging check imports it into dev; merging runs `ssa-name-import.yml` (`scripts/import-ssa-data.ts`) against production. Ops & Release watches for the yearly release (see `ops-charter`). The same person-downloaded step covers the state data (`namesbystate.zip`): `python3 scripts/process-us-states.py --raw=<unzipped dir>` writes `data/us/states.json` (each state's top 100s for its last 3 years), which feeds the US state ranking pages on the website (`REGIONS` in `scripts/website-names-data.py`; rebuild with that script and `node website/build.mjs`). The Canadian and Irish ranking pages (#912) use `data/ca/provinces.json` and `data/ie/national.json`, full top 100s written by the `ca-name-data.yml` and `ie-name-data.yml` jobs described below; the Canada page (#927) and the app's Canadian popularity (#929) use Statistics Canada's national table, and the app sums the provinces for years before 1991.

Australian and UK popularity (issue #289) live in `data/au/popularity.json` and `data/uk/popularity.json`, in the same record shape, ranked within Bambino's names. `au-name-data.yml` and `uk-name-data.yml` download the state registry lists (NSW, VIC, QLD) and the ONS and NRS full lists in Actions (the sandbox can't reach those hosts), run `scripts/process-au-data.py` / `process-uk-data.py`, and commit the output to the branch they run on. They rerun on pushes to `claude/**` branches, but only when the branch differs from master in `data/names.json` or the pipeline files. A bot commit doesn't trigger PR checks, so push a commit of your own after it. Convex holds them in `countryPopularity` (charts) and `nameCountryRanks` (swipe order and card rank), loaded by `scripts/import-country-data.ts`: Convex staging runs it on the PR, and `country-data-import.yml` runs it against production on merge. Irish data (#698) comes the same way from the CSO (`ie-name-data.yml`, `scripts/process-ie-data.py`, every name given 3+ times since 1964) into `data/ie/`, imported the same way as 'ie'. A user's `popularityCountry` ('us' default, 'au', 'gb', 'ca', 'ie') picks which data `getSwipeQueue` and the popularity queries use; the name pool itself is the same for every country. New names for the pool go in `data/name-additions/*.json` (and `data/names.json`): Convex staging imports them into dev on the PR, and `name-additions-import.yml` imports them into production on merge.

E2E tests are Maestro flows in `.maestro/` (shared steps in `.maestro/subflows/`). "E2E (Android)" (below) is the per-PR gate (George, 2026-12-18, #766). The "E2E (iOS)" check runs the flows on a PR only when it changes native code (no cached app for its fingerprint), `.maestro/`, `releases/` or iOS-only files, otherwise it passes on Linux; it also runs nightly on master and on demand. It uses `.github/workflows/e2e-ios.yml` on GitHub's free macOS runners (no EAS spend): a simulator build with the `e2e-test` profile env (Clerk dev + Convex dev, purchases going to RevenueCat's Test Store product `bambino_premium_test`, attached to the `premium` entitlement and the default offering). The built app is cached by fingerprint and repacked with new JS when native code is unchanged. The fingerprint and cache lookup run on Linux, so a PR only takes a Mac for the build when native code changed, and screenshots are published from a Linux job (#762). Check out shallow in workflows (`fetch-depth: 2` and `git diff HEAD^1 HEAD` on a PR's merge commit for changed files): `fetch-depth: 0` also pulls the e2e-screenshots branch, which is gigabytes. Each flow signs up a fresh account and costs minutes on the runner, so gate checks extend the single journey in `.maestro/core-journey.yml` (sign-up, swipe, Shortlist, purchase) or start from its end; only add a separate flow (and a line in that workflow's flow list) when it truly needs a fresh account. To put an account in a state that would take many slow steps (each Maestro swipe costs ~18s on the runners), call a dev-only test hook in `convex/e2e.ts` from a Maestro script (see `.maestro/scripts/set-swipes-remaining.js`); hooks refuse any deployment but the e2e dev one and any account that isn't a `+clerk_test` one. Flows run in Maestro's single-flow mode, so the job log shows each step live. E2E (iOS), E2E (Android) and Convex staging share the Convex dev deployment through `scripts/e2e-convex-dev.sh` (#403): each takes a lease (`convex/e2eLock.ts`) before deploying, jobs whose `convex/` is identical share it, and a job with different backend code waits its turn. Convex staging holds it through its deploy and smoke test only: its data imports keep it only when they call `convex/` code the PR changes (`scripts/convex-import-deps.mjs`), import only the countries whose data changed, and are skipped when an earlier run on the PR already imported the same data and code (#768). If dev holds a field from another unmerged branch's schema, the deploy goes ahead with schema validation off for that run. The iOS job boots the simulator and warms up Maestro's driver (pinned version) in the background while dependencies install, so the first flow doesn't hit the cold-simulator "iOS driver not ready" timeout (#444). Every run signs up fresh Clerk accounts, and the Clerk development instance refuses sign-ups past 500 users ("user quota exceeded" on the verify-email screen), so `clerk-dev-cleanup.yml` (`scripts/clerk-dev-e2e-cleanup.mjs`, repository secret `CLERK_SECRET_KEY_DEV`) deletes old e2e test accounts daily; run it by hand if that error shows up (#746). Runs of E2E (iOS) and Android build that fail on a known runner flake (a job GitHub never gave a runner, the Maestro "iOS driver not ready in time" flake #444 or a driver warm-up that never opened, a system-app ANR like "Pixel Launcher isn't responding" on the Android emulator, or an emulator that never started because its SDK download broke off) are re-run automatically by `e2e-rerun.yml` (`scripts/e2e-flake-rerun.sh`), up to 3 attempts; real test failures are never re-run. Commenting `/rerun-e2e` on a PR runs the same check by hand (cloud sessions can't call the rerun API). Don't ask George to re-run CI. Never move this gate back onto EAS builds without George's OK (cost). Design screenshots for UI PRs come from the same run: `takeScreenshot` steps (put review-only flows in `.maestro/screenshots/`; a PR runs only the screenshot flows it adds or changes, so touch a flow to get fresh shots of its screens) are published to the `e2e-screenshots` branch under `pr-<number>/` (links in the run's summary and log; fetch them from raw.githubusercontent.com, since Actions artifacts can't be downloaded from Claude's sandbox). Don't use Expo cloud simulators or EAS builds for checks or screenshots (George, 2026-12-12: they cost money).

Names are read aloud from pre-generated Kokoro clips (#764) in four voices (US/UK, female/male), served by the website at `bambinobaby.xyz/audio/names/<voice>/<slug>.m4a` and played with `expo-audio` (`lib/name-audio.ts`, phone voice as fallback). `name-audio.yml` renders new or changed names on `claude/**` pushes, publishes them to the `name-audio` branch and bot-commits `website/data/name-audio.json`; pronunciation overrides come from each name's `phonetic` respelling (`data/name-audio/pronunciations.json`, rebuilt by `scripts/name-audio/build-pronunciations.py`) and hand fixes in `data/name-audio/manual.json`. The workflow rebuilds pronunciations.json before rendering, but commit the rebuilt file with any `data/names.json` change so the repo matches the clips.

The weekly name-ideas email (#612) lives in `website/newsletter/` (see its README): a website signup form (shown only when Netlify builds with `NEWSLETTER=on`), double opt-in through the Netlify function `website/netlify/functions/newsletter.mjs`, and the Netlify scheduled function `newsletter-weekly.mjs` sending each Friday's issue through Resend (free tier, 1,000 contacts, domain news.bambinobaby.xyz) once the Netlify env var `NEWSLETTER_SEND` is `on`; keys live only in Netlify (`newsletter.yml` just previews). Every email needs a postal address and one-tap unsubscribe (CASL).

The "Android build" check (`.github/workflows/android-build.yml`, #570) proves the app still compiles for Android: on PRs that touch the app it runs `expo prebuild --platform android` and a local Gradle release build (x86_64, debug-signed) on a free Ubuntu runner with the same `e2e-test` env, and uploads the APK as an artifact. No EAS. Like iOS, the APK is cached by Android fingerprint and repacked with new JS when native code is unchanged (#766). Its "E2E (Android)" job then runs `.maestro/core-journey.yml` and the notification taps (`.maestro/notification-taps/`, #990) on an API 34 emulator via `scripts/e2e-android-run.sh`, recording the screen; clips and screenshots go to `e2e-screenshots` under `pr-<n>-android/`. It is the E2E gate for every app PR: wait for it to be green before merging. The CI APK is marked debuggable, because RevenueCat closes non-debuggable apps that use a Test Store key. Maestro's blind taps for iOS's invisible Save Password alert are guarded with `platform: iOS`. Google Play launch work is tracked in #412.

## Architecture

**Bambino** is an Expo React Native app for baby name discovery. Partners swipe on names (Tinder-style), and mutual likes become matches.

### Tech Stack

- **Expo SDK 54** with React Native 0.81 (new architecture enabled)
- **Convex** - Backend (database, server functions, real-time sync)
- **Clerk** - Authentication (email/password + Google SSO + Apple SSO)
- **NativeWind 4** - Tailwind CSS for React Native via `className` props
- **expo-router** - File-based routing with typed routes
- **react-native-reanimated** + **react-native-gesture-handler** - Swipe card animations

### Project Structure

```
app/
  _layout.tsx              # Root layout (providers, fonts, cssInterop)
  index.tsx                # Auth redirect (signed in -> tabs, signed out -> auth)
  (auth)/                  # Auth screens (sign-in, sign-up)
  (tabs)/                  # Main app with bottom tab navigator
    dashboard.tsx          # Liked/rejected names lists
    matches.tsx            # Mutual matches with partner
    profile.tsx            # User settings, account, partner linking
    explore/               # Swipe interface
      index.tsx            # Swipe card stack
      filters.tsx          # Gender/origin filters
components/                # UI components organized by feature
  swipe/                   # Card stack, swipe buttons, header
  dashboard/               # Liked/rejected name cards, headers
  matches/                 # Match cards, proposals, celebration modal
  name-detail/             # Name detail modal, gender badge
  partner/                 # Share code, link/unlink UI
  search/                  # Gender filter, origin picker
  popularity/              # Charts, sparklines, rank badges
  onboarding/              # First-time user screens
  push/                    # Push notification priming
  settings/                # Theme picker, voice settings
  ui/                      # Shared primitives (loading screen, offline banner)
  paywall.tsx              # RevenueCat premium paywall
contexts/
  theme-context.tsx        # Candy theme (persisted to AsyncStorage)
  voice-settings-context.tsx  # TTS voice preference (persisted to AsyncStorage)
  skin-tone-context.tsx    # Emoji skin tone (persisted to AsyncStorage)
  onboarding-context.tsx   # Onboarding completion state
convex/
  schema.ts                # Database schema (8 tables)
  auth.config.ts           # Clerk JWT configuration
  users.ts                 # User sync with Clerk + filters + share codes
  selections.ts            # Swipe decisions + queue management
  matches.ts               # Mutual match detection + proposals
  partners.ts              # Partner linking via share code
  premium.ts               # RevenueCat premium status
  names.ts                 # Name lookup + seeding
  popularity.ts            # Historical popularity queries
  notifications.ts         # Push notification registration
  feedback.ts              # In-app feedback submissions
constants/
  theme.ts                 # Candy themes, colors, platform-specific fonts
  swipe.ts                 # Card dimensions, gesture thresholds, animation config
hooks/                     # useStoreUser, useCardAnimation, useSwipeGesture, useOnboarding, usePurchases, useEffectivePremium
lib/                       # Shared utilities (analytics, formatting, SSO, convex errors)
scripts/                   # Data processing and seeding (seed-names, seed-popularity, process-ssa-data)
```

### Provider Stack (root layout)

```
GestureHandlerRootView
  ErrorBoundary (bare fallback)
    ClerkProvider
      ThemeProvider
        ErrorBoundary (themed)
          AuthGate
            ConvexProviderWithClerk (keyed on Clerk user.id)
              SkinToneProvider
                VoiceSettingsProvider
                  OnboardingProvider
                    Slot (expo-router) + OfflineBanner
```

### Convex Backend

**Schema tables:** `users`, `names`, `namePopularity`, `selections`, `matches`, `nameOriginStats`, `shareCodeAttempts`, `feedbackRateLimits`

**Data model:** Each user has a single global liked/rejected list (filtered by gender/origin on the `users` record); there is no per-search model. Partners link at the account level via an 8-character share code, and mutual likes create `matches` (stored with canonical `user1Id < user2Id` ordering).

**Data fetching pattern:** Use `useQuery` and `useMutation` from `convex/react` with function references from `@/convex/_generated/api`:

```ts
const partner = useQuery(api.partners.getPartnerInfo);
const updateFilters = useMutation(api.users.updateFilters);
```

Auth is handled via Clerk JWT tokens passed to Convex automatically by `ConvexProviderWithClerk`. Server functions access the authenticated user via `ctx.auth.getUserIdentity()`.

### State Management

- **Convex** - All persistent data (names, selections, matches, partner links)
- **AsyncStorage** - Local preferences (candy theme, voice settings, skin tone)
- **React Context** - `ThemeContext`, `VoiceSettingsContext`, `SkinToneContext`, `OnboardingContext`

### Styling Pattern

NativeWind enables `className` on RN components. `cssInterop` is configured in `app/_layout.tsx` for `ExpoImage`, `Animated.Text`, and `Animated.View`.

### Path Aliases

`@/*` maps to the project root (e.g., `@/components/swipe/swipe-card`).

### Environment Variables

- `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` - Clerk authentication
- `EXPO_PUBLIC_CONVEX_URL` - Convex backend URL
- `CLERK_JWT_ISSUER_DOMAIN` - Set in Convex dashboard for JWT validation

## Workflow

Bambino is run as a "software factory": Claude departments do the work, George sets direction and makes high-level calls. Gates (CI, tests, rollouts, monitoring) replace routine human approval.

### Backlog

- All work lives in **GitHub Issues**. Every PR links an issue (`Closes #n`).
- What shipped in which version: GitHub Releases and closed milestones (one per App Store version and per OTA update, recorded by the release workflows; see `releases/README.md`).
- Labels: `dept:eng` (Product & Engineering), `dept:marketing`, `dept:customer`, `dept:ops` and `dept:release` (Ops & Release), `dept:finance`. Finance figures never go in GitHub (public repo); they live in the project files. `proposal` = a feature idea waiting for George to pick it. `factory` = work on the factory itself. `needs:george` = an ask for George's weekly approval list.
- Notion's private **Bambino HQ** page is the hub for non-coding work: finance (costs and P&L), department overview, key docs, and legal pages until they move to the website. Backlog stays in GitHub. There is no PLAN.md.

### Leads

Five leads run the business (George picked this structure on 2026-12-17), with a GM above them who owns profit (proposed 2026-12-19). Every lead runs daily, first thing, between 4:47 and 6 AM Vancouver, and the 7:13 AM digest opens with **Today's plan**: the numbered list of everything the leads are tackling that day (George, 2026-12-17: "I want to come to this app every day and us to have a clear list of what we're going to tackle that day... get as much done as we can"). Be ambitious: do work today rather than spreading it over days, and run big items in parallel. Each owns one KPI, works from its charter skill in `.claude/skills/` (load it before doing that lead's work) and keeps a memory file in the project memory under `leads/`.

| Lead | KPI | Cadence | Charter | Memory |
| --- | --- | --- | --- | --- |
| Product & Engineering | Matched couples per week | Daily 5:23 AM Vancouver | `product-eng-charter` | `leads/product-eng.md` |
| Marketing | First-time App Store downloads per week | Daily 5:07 AM (readout and scout Wednesday); Outreach 5:53 AM; social posts publish 10:47 AM for reach | `marketing-charter`, `social-content`, `community-outreach` | `leads/marketing.md` |
| Customer | Median first-reply time, 7 AM to 10 PM | Hourly inbox check 7 AM to 10 PM; daily pass 5:37 AM | `customer-charter` | `leads/customer.md` |
| Ops & Release | Crash-free sessions (99.5%+), days since last release | Daily 4:47 AM; release train on Tuesdays | `ops-charter`, `release-charter` | `leads/ops-release.md` |
| Finance | Monthly net (CAD) | Monday 6:03 AM | `finance-charter` | `finance.md` |
| GM | Monthly net (CAD), acting on it: scale, fix or kill work across the leads | Monday 6:33 AM | `gm-charter` | `leads/gm.md` |
| Chief of staff | George's touchpoints | Morning digest 7:13 AM (this morning's runs); Monday brief 9:11 AM | `weekly-brief` | none (reads the others) |

Every lead run, in order:

1. **Read** CLAUDE.md, the lead's charter and its memory file (goal, scorecard, priorities, open asks, run log). Treat the memory as notes to verify, not facts.
2. **Plan today, ambitiously.** Write a `## Today` section in the memory file (replace yesterday's): a numbered list of 3 to 6 concrete things this lead will ship or finish today, each one line with its expected effect on the KPI. Pick the biggest set that can be done properly today, not one item a day. If the GM left a `From GM:` line (weekly target and the initiatives to push), keep it at the top and plan around it. Then do the charter's checklist and start the list in this run.
   - Anything too big to finish in this run (a feature, a page set, a campaign) gets its own thread so it runs in parallel: ask the coordinator with `message_coordinator` ("start a thread for <item>: <what done looks like>"), and mark the item "own thread". If that tool isn't available, mark it "needs a thread" and the digest asks for it.
3. **Write back** to the memory file before finishing: update the scorecard if the run measured it, the top three priorities, open asks of George, and one log line for today (`YYYY-MM-DD: KPI <value> (<change>); did <what>; stuck on <what or nothing>`). Keep the last seven log lines and the file under 4 KB. The morning digest reads this line.
4. **Asks of George** don't go to him directly. File a GitHub issue labelled `needs:george` (options and a recommendation in the body; figures stay out of GitHub, so money asks go in `/mnt/project-files/finance/latest.md`). They reach him in the next morning digest's "Waiting on you", so bundle options and lead with a recommendation; never let work stall waiting for Monday. Interrupt him outside the digest only for: production down or user data at risk, an inbound press or partner offer with a deadline, or a George-only item that can't wait.
5. **Finish** with a short summary ending in "Waiting on you: ..." or "Nothing needed from you; next: ...". Keep it to one line when nothing happened.

Scheduled task prompts stay three lines (who you are, load the charter, read the memory file), so changing how a lead works is a PR to its charter, not a prompt edit.

Anything public-facing (review replies, store copy, website, ads, social) follows `brand-voice`.

### Autonomy tiers

Merging to master deploys Convex to production and redeploys the website (Netlify), so every merge must pass its gates first.

| Tier | Scope | Gate |
| --- | --- | --- |
| Claude alone | Branches, PRs, issues, triage, drafts, analysis | None |
| Claude merges | Any PR that Claude has reviewed and judges correct: `website/`, `ads/`, docs, `.claude/`, Dependabot, app code, `convex/` | CI green, no conflicts, plus Convex tests and Maestro e2e once those gates exist |
| George in the loop | Design decisions and anything that changes what users see in the app UI, except small UI changes | George OKs the design (screenshots in the PR) before merge |
| Veto window | Small UI changes (see "Small UI changes" below) | Screenshots in the morning digest; merges 24 hours after the digest that showed it, unless George says stop |
| Gated release | OTA updates, store builds | Gates above, then a merged release file (`releases/`), staged OTA rollout or 7-day phased release, and the release watchdog. No George step (his call, 2026-12-11); see `release-charter` |
| George only | Raising ad spend, pricing/paywall, deleting user data, credentials and account settings | Always George |

George gave standing approval on 2026-12-11 for Claude to merge PRs it judges correct. Judging means reading the diff against its issue, not just waiting for green checks, since tests are still thin.

### Small UI changes (veto window)

George OK'd this wording on 2026-12-29. A small UI change keeps what a screen is for and how its flow goes, and uses components and styles the app already has. Only these count:

- Copy fixes in `brand-voice`: typos, clearer or more accurate wording, a label that matches what a button does. Not new selling or pricing copy.
- Fixes that bring a screen back to its agreed design: spacing, alignment, clipping, contrast, dark-mode colours, accessibility labels, text sizes.
- Empty, loading and error states that reuse existing components.
- Small tweaks inside an existing screen: swapping an icon for its filled version, reordering or hiding a settings row, bringing Android in line with the iOS design.

Always to George first, mockups before code (his rules of 2026-12-12 and 2026-12-28):

- A new screen, sheet, pop-up, prompt or onboarding step, or a change to a flow's steps or to what a screen is for.
- Paywall, price, purchase button, offers and codes (these stay George only).
- The swipe card, tab bar and home layout; new colours, fonts, illustrations or visual styles; the app icon, store screenshots and store listing.
- Anything George picked before: show him the picture again rather than build on an old pick.
- Anything the lead isn't sure about.

How it works:

1. The PR carries the label `ui:veto` and before and after screenshots from the E2E run (Android always; iOS when the run has them).
2. The next morning digest lists it under **UI shipping in 24h**: one picture each, one line on what changes and why. At most five a day.
3. The 24 hours start when that digest posts, not when the PR opens. If George says stop (a word in any thread, or a comment on the PR), the change becomes a normal mockups-first item. If nobody stops it, the lead merges it once its gates are green and it ships with the next release.
4. If George stops something that already shipped, revert it in the next OTA.
5. The GM counts veto-window changes and stops each month. If George stops two in a row, the GM narrows this list and tells him.

### Hard rules

- Never skip, disable or weaken a test or gate to get green.
- Never force-push master or rewrite shared history.
- Never run destructive mutations against production Convex data.
- Public replies and posts never promise features or dates.
- If a lead's run fails twice in a row, stop and raise it in the morning digest and Monday brief.

### PR Strategy

- One PR per issue.
