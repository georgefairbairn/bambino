# Weekly name-ideas email

Issue #612. Five baby names every Monday, from bambinobaby.xyz, sent with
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
- **Weekly send** (`send.mjs`, `emails.mjs`, `.github/workflows/newsletter.yml`):
  Mondays 15:00 UTC. Each issue takes one website list as its theme (the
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

1. Resend: account, verify news.bambinobaby.xyz (DNS at Namecheap; no MX on
   send.news, since Namecheap's Custom MX mode would break hello@ forwarding), API key.
2. Netlify environment: `RESEND_API_KEY`, `NEWSLETTER_SECRET` (any long random
   string), `NEWSLETTER_POSTAL_ADDRESS`, `NEWSLETTER=on`; redeploy.
3. GitHub: secrets `RESEND_API_KEY`, `NEWSLETTER_POSTAL_ADDRESS`; run the
   workflow once with mode `setup`; then set the variable `NEWSLETTER_SEND=on`.

Preview any issue: `node website/newsletter/send.mjs --dry-run --issue=3`.
