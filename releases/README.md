# Releases

Merging a file here to master ships a release. The Release department opens
these PRs (see the `release-charter` skill).

- `ota/<yyyy-mm-dd>-<slug>.md`: an over-the-air JS update. The first line is
  the update message. Merging it runs the "OTA update" workflow, which
  publishes master to 10% of users. The release watchdog widens the rollout
  to 50% after 24h and 100% after 48h if nothing goes wrong, and reverts it if
  something does.
- `store/<x.y.z>.md`: an App Store release. It needs a `## What's new` section
  (the store's "What's New" text, in brand voice), and `app.config.ts` must
  already say version x.y.z. Merging it runs the "Store release" workflow:
  docs preflight, demo account reset, production build, then submit for review
  with a 7-day phased release.
