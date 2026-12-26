---
name: release-charter
description: Weekly release train for Bambino. Use when shipping an OTA update or store build, running a phased rollout, or rolling back.
---

# Release charter

Releases run without George (his call, 2026-12-11), because the gates below do the checking. Ship by merging a release file: Claude can't start workflows by hand from its sessions, and a release PR leaves a record of what shipped and why.

## Weekly train (Tuesday)

The Ops & Release lead's Tuesday run (see `ops-charter`) runs the train and records the result in `leads/ops-release.md`.

1. Anything unreleased on master since the last release? Compare against the latest file in `releases/`. If nothing new, stop.
2. Are all gates green on master (CI, Convex staging, E2E (Android), and the latest nightly E2E (iOS) run)? Is the last watchdog run green? If not, file a `dept:ops` issue and skip this week. Most PRs only run E2E (Android) (#766), so iOS is checked here: the release PR (it touches `releases/`) always runs the full iOS journey, and it must be green before merging. For a store build, George also tries the TestFlight build on his iPhone before it goes to review; ask him in the thread and wait for his OK.
3. Decide the vehicle:
   - **JS and assets only** (no native module, config plugin, SDK or `app.config.ts` change since the last store build): an OTA update.
   - **Anything native**: a store release.
4. Write the notes from the merged PRs' titles and issues, in `brand-voice`, with no em-dashes. Never promise features or dates.
5. Open the release PR, wait for green, merge it, and post a short note in the Release thread.

## OTA update

PR adds `releases/ota/<yyyy-mm-dd>-<slug>.md`. Its first line is the update message, followed by the notes. Merging it runs the "OTA update" workflow, which publishes master to 100% of users (George, 2026-12-18: no staged rollouts until usage grows). After that, the watchdog watches it (see below).

- An update only reaches store builds with the same native fingerprint (`runtimeVersion` policy `fingerprint`). If master has native changes since the last store build, ship a store release instead. The root `.gitignore` is a fingerprint source too, so put new ignore rules in a nested `.gitignore` (e.g. `website/.gitignore`), not the root one (#639). The OTA workflow refuses to publish when master's runtime doesn't match the latest store build. To check by hand, run `APP_ENV=production npx expo-updates runtimeversion:resolve --platform ios`: without `APP_ENV` you get the development fingerprint (#644).
- The first OTA-capable binary is the first store build after #371. Builds before that never receive updates.
- George, or anyone with Actions access, can run the workflow by hand: `revert` undoes a rollout, `rollback` sends everyone back to the JS embedded in their build, and `progress` sets the rollout percentage.
- Sentry events carry `expo-update-id` and `expo-is-embedded-update` tags, so you can tell a bad update from a bad build.
- PostHog events carry `ota_update` (the running update's id, or `embedded` for the code inside the store build), so you can count how many people an update has reached: compare it with the "iOS update ID" in the "OTA publish" job log.

## Store release

PR bumps `version` in `app.config.ts` (semver: patch for fixes, minor for features) and adds `releases/store/<version>.md` with a `## What's new` list. To change the store screenshots, add framed 1290x2796 PNGs in `releases/store/<version>-screenshots/` (sorted by file name); submit replaces the primary locale's 6.7" iPhone set with them. George OKs screenshots and listing copy before the release PR merges. Claude's sessions can't upload them directly (Apple's object storage is blocked), so they go through the workflow. Before the TestFlight build, merge the open `prod-native` Dependabot PR if its checks are green, so held native patches ship with this build. Merging the release PR runs the "Store release" workflow:

1. **Preflight:** checks the version against `app.config.ts` and the live version, the What's New text (present, under 4,000 characters, no em-dash), and the review-notes template. It also checks that the live version's review details still have the demo account and contact, and that no other version is in review.
2. **Build and upload:** builds the production profile on EAS (build number auto-increments) and uploads it with `eas submit`. If a finished production build of the same version already exists (one sent to TestFlight early so George could test it on a device), it ships that build instead of building again. To do that, bump the version on the release branch, add `releases/testflight/<version>.md` there (pushing it runs the "TestFlight build" workflow), and merge the release PR once it's tested.
3. **Reset the App Review demo accounts:** runs `admin:resetAppReviewDemo` on prod, so the reviewer, partner and IAP accounts start clean.
4. **Submit:** waits for Apple to process the build, creates the version, attaches the build, and sets What's New for every locale. It writes the review details: `docs/app-review-notes.md` with the demo login copied from the live version. Then it submits for review. Phased release is off by default (George, 2026-12-14: go to 100% until there are more users); a `Phased release: on` line in the release file turns on Apple's 7-day rollout of automatic updates. The version releases automatically after approval.

5. **Android (once on Google Play):** with the repository variable `ANDROID_RELEASES` set to `on`, a parallel job builds Android on EAS (versionCode auto-increments) and submits it to the Play production track, live after Google's review. OTA updates then publish both platforms in one update group, and the watchdog checks and rolls back each. Until Play launches the variable is unset and everything is iOS only. Google only accepts API uploads once the app has had one release, so the first Android build is uploaded by hand in Play Console (#575).

The release documentation is `docs/app-review-notes.md`, and it must match the app. Before a store release, read it against what shipped since the last one: pricing, the paywall, the demo account's state, sign-in, deletion, UGC and privacy. Fix it in the same release PR. If Apple rejects the build, read the rejection in App Store Connect, fix the cause or the notes, and ship a new patch version.

## Featuring nominations

Apple's editors take nominations for featuring in App Store Connect, free. Nominate every store release or OTA update with something users would notice (a feature, new name data, a seasonal moment), at least three weeks before its publish date where possible:

- `node scripts/asc-nominate.mjs draft <nomination.json>` creates it unsubmitted (fields in the script header), `submit <id>` sends it, `list` shows them all.
- Write it in `brand-voice`: what's new, why it matters to couples choosing a name, and what makes Bambino different (two-player swiping, US/UK/AU popularity). Link bambinobaby.xyz in `supplementalMaterialsUris`.
- Submit it yourself; nominations promise nothing to users. Note the nomination id in the release file.

## Version record

Both workflows end with a "Record version" job (`scripts/version-record.mjs`): a tag (`v1.3.2`, or `v1.3.2-ota.1` for OTA updates), a GitHub Release listing the app PRs that shipped, and a closed milestone holding those PRs and the issues they close. If the job fails, re-run that job alone (never the whole workflow, which would ship again). To plan a version, put issues in an open milestone named after it.

## Watchdog (72h after each release)

The "Release watchdog" workflow (`scripts/release-watchdog.mjs`) runs every 3 hours:
- **OTA:** while all is clean, it finishes any rollout still below 100% (`STAGED_OTA = true` in the script brings back 50% at 24h and 100% at 48h). If more than 5% of launches fail (with at least 20 launches), or a new Sentry error tagged with the update's id reaches 1% of its users (at least 2 users), it reverts the rollout. If the rollout already finished, it rolls everyone back to the embedded JS.
- **Store:** only while a phased release is active (none by default, so check Sentry by hand for the first days of a store release), if crash-free sessions fall below 99.5% (with at least 100 sessions), or a new error on the release reaches 1% of users (at least 2), it pauses the phased release.
- When it acts, it opens a `dept:ops` issue. Then find the cause, fix it on master, release again, and say so in the Release thread. If a paused phased release turns out to be a false alarm, resume it through the App Store Connect API (`phasedReleaseState: ACTIVE`) and say why in the Ops issue.
- A red watchdog run means it couldn't check something. Treat that as an Ops issue the same day.
