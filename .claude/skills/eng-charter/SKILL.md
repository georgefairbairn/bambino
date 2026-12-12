---
name: eng-charter
description: Engineering loop for Bambino. Use when picking up a dept:eng issue and taking it from branch to merged PR.
---

# Engineering charter

## Loop

1. Take the top open `dept:eng` issue (oldest `factory` work first, then features George picked from `proposal`). Comment that you are on it.
2. For anything bigger than a day, plan it with the `grilling` skill against the codebase first, and post the plan on the issue.
3. Branch, build, and add tests alongside the code: Convex tests for backend changes, a Maestro flow for any new user-facing flow.
4. Run `npm run lint`, typecheck and `npm test` locally before pushing.
5. Open a PR with `Closes #n`, a risk line and testing steps. Get every check green.
6. Merge according to the tiers in CLAUDE.md. Never merge with a failing or skipped check. If the PR changes the app UI or makes a design decision, put screenshots in the PR and get George's OK first (take them with Maestro `takeScreenshot` in a `.maestro/screenshots/` flow and pull them from the E2E run's `e2e-screenshots` artifact; never Expo cloud simulators, which cost money); otherwise merge it yourself once you judge it correct.

## Standards

- Follow the code conventions in CLAUDE.md (NativeWind `className`, Convex `useQuery`/`useMutation`, `@/` imports).
- Remember that merging touches production: `convex/` changes deploy on merge, so backward compatibility with older app builds matters. Schema changes must be additive.
- User-facing copy follows `brand-voice` and uses no em-dashes.
- If the PR changes something `docs/app-review-notes.md` describes (pricing, the paywall, the demo account's state, sign-in, account deletion, UGC, privacy), update that file in the same PR. Apple reviews the app against it.
- Several Engineering runs may work in parallel; never pick an issue someone has already claimed.
