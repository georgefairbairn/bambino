# Releases

Merging a file here to master ships a release. The Release department opens
these PRs (see the `release-charter` skill).

- `ota/<yyyy-mm-dd>-<slug>.md`: an over-the-air JS update. The first line is
  the update message. Merging it runs the "OTA update" workflow, which
  publishes master to all users (no staged rollout until usage grows, George
  2026-12-18). The release watchdog rolls everyone back to the embedded JS if
  launches fail or a new error spreads.
- `store/<x.y.z>.md`: an App Store release. It needs a `## What's new` section
  (the store's "What's New" text, in brand voice), and `app.config.ts` must
  already say version x.y.z. Merging it runs the "Store release" workflow:
  docs preflight, demo account reset, production build, then submit for review.
  It goes to everyone once Apple approves it; a `Phased release: on` line turns
  on Apple's 7-day phased release (off by default, George 2026-12-14).
  When the repository variable `ANDROID_RELEASES` is `on` (set on Google Play
  launch day, #575), the same file also builds Android and submits it to the
  Play production track, and OTA updates go to both platforms in one update
  group (the watchdog checks each). Google only takes API uploads after the
  app's first release, so the first Android build is uploaded by hand.
  `store-locales.json` lists extra listing languages (es-MX, fr-CA) that exist
  only for their keyword slots; each release creates or updates them with the
  primary listing's text and their own keywords. Optional listing sections:
  `## Description`, `## Promotional text`, `## Keywords` and `## Subtitle`
  (30 characters, set for every locale); a section left out keeps the live text,
  except subtitle and keywords, which fall back to `primary` in `store-locales.json`
  (`keywordsByLocale` there gives a language its own keywords). The App Store
  name is `primary.name` there, set on every release. The preflight
  refuses keywords that repeat the name or subtitle, or drop a custom product page word.

## What shipped in which version

Every release is recorded on GitHub by `scripts/version-record.mjs`, which
runs at the end of the "Store release" and "OTA update" workflows:

- **Tags and GitHub Releases**: `v1.3.2` for an App Store version,
  `v1.3.2-ota.1`, `-ota.2`, ... for OTA updates to that version. Each release
  lists the app PRs that shipped (and the issues they close), with the
  backend, website and tooling PRs from the same period folded underneath,
  since those ship as soon as they merge.
- **Milestones**: one closed milestone per release, holding its app PRs and
  their issues, so an issue shows which version it shipped in. To plan a
  version, put issues in an open milestone with the same name (for example
  `1.4.0`); the release closes it.

Versions from before this existed are listed in `backfill.tsv` and recorded
by the "Version backfill" workflow.

The record job uses the `RELEASE_TOKEN` secret when it's set: a fine-grained
token for this repository with Contents, Issues, Pull requests and Workflows
set to read and write. GitHub only lets a token with Workflows access tag a
commit that no branch or tag points at, and the Actions token can't get that
access. Without the secret, recording works only when the shipped commit is
still the head of master.
