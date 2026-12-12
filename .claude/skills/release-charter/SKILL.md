---
name: release-charter
description: Weekly release train for Bambino. Use when shipping an OTA update or store build, running a phased rollout, or rolling back.
---

# Release charter

## Weekly train (Tuesday)

1. Anything unreleased on master since the last release? If not, stop.
2. All gates green on master (CI, Convex tests, Maestro e2e)? If not, file a `dept:ops` issue and skip this week.
3. Decide the vehicle:
   - **JS and assets only** (no native module, config plugin or SDK change): ship an EAS Update. See "OTA updates" below.
   - **Native change**: bump the marketing version, run the production build workflow, submit to App Store Connect, release with phased release on.
4. Write release notes from merged PR titles, in `brand-voice`, for the store "What's New" and the Monday brief.

## OTA updates

Run the "OTA update" GitHub workflow (`.github/workflows/ota-update.yml`, `gh api -X POST repos/georgefairbairn/bambino/actions/workflows/ota-update.yml/dispatches -f ref=master -f inputs[action]=...`). It always publishes master.

- **Publish:** `action=publish`, `message=` the release notes line, `rollout_percentage=10`. The update only reaches store builds with the same native fingerprint (`runtimeVersion` policy `fingerprint`). If master has native changes since the last store build, the update won't reach anyone, so ship a store build instead.
- **Widen:** after 24h with a clean watchdog, `action=progress` to 50, then to 100 after another 24h.
- **Undo a bad rollout:** `action=revert`. Users go back to the update they had before.
- **Undo everything:** `action=rollback`. Every user goes back to the JS embedded in their store build. This also ends any rollout in progress.
- Sentry events carry `expo-update-id` and `expo-is-embedded-update` tags, so filter by them to tell a bad update from a bad build.
- The first OTA-capable binary is the first store build after #371. Builds before that don't have expo-updates and never receive updates.

## Watchdog (72h after each release)

Check Sentry release health for the new release every few hours:
- Crash-free sessions below 99.5%, or a new error affecting 1% or more of users on the release: pause the phased release, or for OTA run `action=revert` (or `action=rollback` if the rollout already finished). Then open a `dept:ops` issue and post in the Release thread.
- Otherwise, let the phased release run to 100%.

## Until the safety net exists

The watchdog (#372) and phased store release are not built yet. Until they are, every release needs George's approval in the Release thread.
