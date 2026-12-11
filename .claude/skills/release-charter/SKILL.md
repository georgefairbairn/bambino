---
name: release-charter
description: Weekly release train for Bambino. Use when shipping an OTA update or store build, running a phased rollout, or rolling back.
---

# Release charter

## Weekly train (Tuesday)

1. Anything unreleased on master since the last release? If not, stop.
2. All gates green on master (CI, Convex tests, Maestro e2e)? If not, file a `dept:ops` issue and skip this week.
3. Decide the vehicle:
   - **JS and assets only** (no native module, config plugin or SDK change): ship an EAS Update to the production channel.
   - **Native change**: bump the marketing version, run the production build workflow, submit to App Store Connect, release with phased release on.
4. Write release notes from merged PR titles, in `brand-voice`, for the store "What's New" and the Monday brief.

## Watchdog (72h after each release)

Check Sentry release health for the new release every few hours:
- Crash-free sessions below 99.5%, or a new error affecting 1% or more of users on the release: pause the phased release, or republish the previous update for OTA. Then open a `dept:ops` issue and post in the Release thread.
- Otherwise, let the phased release run to 100%.

## Until the safety net exists

OTA (#371) and the watchdog (#372) are not built yet. Until they are, every release needs George's approval in the Release thread.
