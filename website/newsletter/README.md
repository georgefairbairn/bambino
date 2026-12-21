# Weekly name-ideas email

Issue #612. Five baby names every Friday, from bambinobaby.xyz, sent with
[Resend](https://resend.com) (free Marketing tier: 1,000 contacts).

## How it works

- **Signup** (`site.mjs`): the form sits under every name and list page and in a
  homepage section (George's pick, 2026-12-15). It appears only when the site
  is built with `NEWSLETTER=on`.
- **Double opt-in** (`../netlify/functions/newsletter.mjs`, `token.mjs`): the
  form posts to `/api/newsletter/subscribe`, which emails a confirm link. The
  link carries a signed token with their email, the page and the time, so
  nothing is stored until they confirm on `/newsletter/confirm/`. Confirming
  adds them to the Resend segment "Name ideas" with their consent record
  (`consent_at`, `confirmed_at`, `consent_source`, `consent_wording`).
- **Weekly send** (`weekly.mjs`, `emails.mjs`, `../netlify/functions/newsletter-weekly.mjs`):
  Fridays 15:00 UTC. Each issue takes one website list as its theme (the
  `THEMES` order in `emails.mjs`) and five of its names, skipping Arabic-origin
  names, Wren\*, spelling variants, names outside every top 300, and names sent
  in the last 12 issues. A fact from the swipe study closes it. Issue numbers
  count weeks from 2026-12-21, and each broadcast is named `name-ideas-<n>`, so
  a week is never sent twice.

## CASL (Canada's anti-spam law)

Express consent through a clear form that names Bambino; a confirm step; a
consent record per contact; a postal address and one-tap unsubscribe in every
email (Resend's `{{{RESEND_UNSUBSCRIBE_URL}}}`). Change the form's words and
bump `WORDING` in `site.mjs`.

## Switching it on

Live since 2026-12-15. Resend: domain news.bambinobaby.xyz (DNS at
Namecheap, which is in Custom MX mode: root MX goes to ImprovMX, which forwards
hello@ to the Bambino Gmail, and send.news has the MX Resend needs for SPF to
verify), segment "Name ideas" and the consent properties. Netlify environment:
`RESEND_API_KEY`, `NEWSLETTER_SECRET`, `NEWSLETTER_POSTAL_ADDRESS` (kept out of
this public repo), `NEWSLETTER=on` (shows the form; needs a redeploy when
changed) and `NEWSLETTER_SEND=on` (lets the Friday function send). Set either
to anything else to switch that part off.

The Friday send is the Netlify scheduled function
`website/netlify/functions/newsletter-weekly.mjs` (GitHub secrets can't be set
from Claude's sandbox, so the keys live only in Netlify). The
`newsletter.yml` workflow only previews issues.

Preview any issue: `node website/newsletter/send.mjs --dry-run --issue=3`.

## Android waitlist

Issue #623. `bambinobaby.xyz/app` and `/invite` (the link in partner invites) send Android
phones to `/android/` (`netlify/edge-functions/app-link.js`); everyone else
still goes to the App Store. The page's form posts `list=android` to the same
subscribe function: its own confirm email and pages under `/android/`, and
confirmed people join the Resend segment "Android waitlist" without changing
whether they get the weekly email.

The form promises one email, then deletion. On Google Play launch day: point
`app-link.js` at the Play listing, send each contact in "Android waitlist" one
email with the Play link (a plain `sendEmail` per contact, not a broadcast),
then remove them from the segment and delete any contact that isn't also in
"Name ideas".
