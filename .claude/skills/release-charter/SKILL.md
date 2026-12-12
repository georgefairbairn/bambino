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

The "Release watchdog" GitHub workflow (`scripts/release-watchdog.mjs`) runs every 3 hours and acts on its own:
- **OTA:** if more than 5% of launches fail (with at least 20 launches), or a new Sentry error tagged with the update's `expo-update-id` reaches 1% of its users (at least 2 users), it reverts the rollout. If the rollout already finished, it rolls everyone back to the embedded JS.
- **Store:** while a phased release is active, if crash-free sessions fall below 99.5% (with at least 100 sessions), or a new error on the release reaches 1% of users (at least 2), it pauses the phased release.
- Either way it opens a `dept:ops` issue. Your job: find the cause, fix it on master, release again, and mention it in the Release thread.
- A watchdog run that fails (red) means it couldn't check something. Treat that as an Ops issue the same day.
- To see what it would do without acting, run it by hand with `dry_run` on.

## Until the safety net exists

The watchdog (#372) and phased store release are not built yet. Until they are, every release needs George's approval in the Release thread.
