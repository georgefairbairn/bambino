# bambinobaby.xyz

Static marketing site for Bambino: App Store download link, privacy policy, terms of service, support page and contact email.

```bash
node website/build.mjs   # writes website/public
```

- `src/home.html` is the landing page body; `build.mjs` wraps it (and every page) in the shared header/footer.
- `/privacy/`, `/terms/` and `/support/` are built from `src/privacy.md`, `src/terms.md` and `src/support.md` (a small Markdown subset: headings, paragraphs, bullet lists, bold, italic, links). The App Store listing (privacy policy and support URLs) and the app (`constants/links.ts`) point at these URLs, so keep the paths stable. Legal text changes need George's sign-off; bump the "Last updated" line when you change one.
- `src/` assets (CSS, script, icons, videos) are copied to `public/` as-is.
- Fonts follow `Fonts` in `constants/theme.ts`: Alfa Slab One for the "bambino" wordmark only, Gabarito 800 for headings, the system font for body text.

## Deploy

The Netlify project **bambino-dev** serves bambinobaby.xyz from `master`. `netlify.toml` at the repo root configures it (base `website`, `node build.mjs`, publish `public`) and skips builds unless something under `website/` changed. Production checks only the latest commit on `master`, so merge PRs as a single squash commit. `website/public` is committed too, so any static host can serve it without a build.

## Media from the ads

`app-store-badge.svg` is Apple's badge, copied from `ads/public`.

The homepage has two moving parts:

- **Swipe decks** (`src/deck.js`, names in `src/deck-names.js`): the app's swipe screen built in HTML, with the app's swipe physics (copied from `ads/src/card-visuals.ts`, which mirrors `components/swipe/swipe-card.tsx`). `deck-names.js` holds real rows: name, gender, origin and meaning from `data/names.json`, and the 2025 rank and 2016-2025 trend from the SSA files in `data/`. The hero's deck is interactive: it nudges (half-swipes and springs back) until someone drags a card, and after three swipes with a like it plays the match moment and ends. The tour's first step is two decks that swipe by themselves through an endless stack, yours in mint and your partner's in blue.
- **The tour** (`src/tour.js`): the phones pin while the section scrolls. Scrolling picks the step and crossfades to it; the clips for the other steps loop by themselves (a 0.9s hold on the last frame, which then dissolves into the restarted clip). The partner's phone slides out for the steps marked `data-duo`. Phones: phones above, caption below. 900px and wider: copy scrolls on the left, phones pinned on the right. Reduced motion: nothing moves by itself. Without JavaScript the tour's text is listed.

The tour's clips are cut from the ads' App Store preview in its web cut (`web: true`): no caption, and the full screen as the app draws it. Each partner's phone is rendered on its own (`phone`):

```bash
cd ads
npx remotion render src/index.ts AppPreview out/web-mint.mp4 --props='{"web":true,"phone":"mint"}'
npx remotion render src/index.ts AppPreview out/web-blue.mp4 --props='{"web":true,"phone":"blue"}'
cd out
# 600px wide, silent, streamable; each clip gets a poster of its first frame
ENC="-an -vf scale=600:-2 -c:v libx264 -crf 26 -preset veryslow -pix_fmt yuv420p -movflags +faststart"
cut() { # source, start, length, name
  ffmpeg -ss $2 -t $3 -i $1 $ENC ../../website/src/$4.mp4
  ffmpeg -ss $2 -i $1 -frames:v 1 -vf scale=600:-2 -q:v 5 ../../website/src/$4.jpg
}
cut web-mint.mp4 6.1 2.8 tour-match
cut web-blue.mp4 6.1 2.8 tour-match-partner
cut web-mint.mp4 9.45 2.25 tour-filter
cut web-mint.mp4 11.85 3.95 tour-popularity
```

If the preview's timing changes, update those cut points.

Testing locally: serve `public/` with a server that supports Range requests (`npx http-server public`); Safari won't play video without them. Playwright's bundled Chromium can't play H.264, so swap in VP9 copies to check playback there.

## Share kit (/share/)

`/share/` is for prenatal instructors, doulas and group organisers: the QR code, a printable flyer, a square social image and ready-made posts. It's built from `src/share.html`; the flyer is its own page at `/share/flyer/` (`src/flyer.html`, no site header so it prints cleanly).

The QR code and printed link point at `bambinobaby.xyz/app`, which `netlify/edge-functions/app-link.js` sends to the App Store tagged `ct=share-kit` (see "Channel links" below), so the destination can change without reprinting flyers. Regenerate the QR code only if that URL changes:

```bash
npx -y qrcode@1 -t svg -e M -q 2 -d 2d1b4eff -l ffffffff -o website/src/share-qr.svg https://bambinobaby.xyz/app
npx -y qrcode@1 -t png -e M -q 2 -w 1200 -d 2d1b4eff -l ffffffff -o website/src/share-qr.png https://bambinobaby.xyz/app
```

After changing the flyer or `kit/square.html`, re-render the PDFs and images (needs Playwright, so run it locally or in Claude's sandbox, not on Netlify):

```bash
node website/build.mjs && node website/kit/render.mjs && node website/build.mjs
```

### Partner cards (/cards/)

`src/cards/<code>.pdf` is a printable A4 page of four cards carrying a partner's own offer code, sent to partners who have written to us and asked for something to hand out. Nothing on the site links to these files, they aren't in the sitemap, and `netlify.toml` marks them `noindex`. George picked the design (with the app screen) on 2027-01-01; the script that draws them is in the project files under `outreach/partner-cards/`.

## Baby name pages (/names/)

`/names/<name>/` (one page per name), `/names/<list>/` (top 100s, vintage, rising, by origin) and the `/names/` hub are built by `names.mjs` from `data/names.json`. That file comes from the app's name and popularity data:

```bash
python3 scripts/website-names-data.py && node website/build.mjs
```

Rerun it after a yearly SSA, ONS or state registry refresh. Phase 1 (#492) publishes about 600 names: the US top 200, UK top 150 and Australian top 100 for each gender, plus the vintage, rising and gender-neutral lists. Raise the limits at the top of the script to publish more, but check Search Console first: Google is wary of new sites that publish thousands of templated pages at once. Ranks in the data are within Bambino's names. The pool holds every US and UK top-1000 name, so the pages show ranks up to 1000 (100 for Australia, whose state lists stop there) and say "below #1,000" otherwise.

### Sitemaps

`sitemap.xml` is an index of `sitemap-pages.xml`, `sitemap-names.xml` (one page per name), `sitemap-lists.xml` and `sitemap-compare.xml` ("X or Y?"), so Search Console shows indexing per section. Each URL's `<lastmod>` is the day its content last changed (the footer year and the app banner tag don't count), kept in `data/page-dates.json` (a hash and date per page; the build moves the date only when the hash changes). Commit that file with the rebuilt pages. Netlify builds (whose HTML differs, since `NEWSLETTER=on` adds the signup form) use the committed dates as they are.

## Pinterest pins

`kit/pins/pins.mjs` renders a 1000x1500 pin for every list page (A) and name page (B), plus one app pin (C), with satori and resvg (George picked the designs on 2026-12-15; mockups in project files `designs/pinterest/`). `build.mjs` renders them into `public/pins/` with a `manifest.json` only when `npm install` has run in `website/` (Netlify does this), so they are never committed. Arabic-origin names and the Arabic lists get no pins (George, 2026-12-13: no Arabic names in marketing visuals).

`netlify/edge-functions/pins-feed.js` serves `/pins.xml`, the RSS feed Pinterest auto-publishes from (Settings > Bulk create Pins). It releases 20 pins a day from 2026-12-15 in manifest order (names by best 2025 rank, a list pin every ~17 names) and repeats the app pin weekly. The state and country ranking pages have pins too, in layout A with each name's rank, mixed in from 3 January 2027. The feed goes by place in the manifest, so new pins must be added after the ones already out (`ADDED_FROM` in `pins.mjs`), and links from there on carry `utm_source=pinterest`, which the website's page counts record.

## Share cards (/c/)

The app's Share buttons on Matches and the chosen-name celebration send links like `/c/pick?n=Miles,Arthur,Charlie` or `/c/name?n=Theodore&s=1240` (#625; George picked the designs and copy on 2026-12-15, mockups in project files `designs/share-card/`). `netlify/functions/card.mjs` serves each one as a small `noindex` page whose Open Graph image is the same path with `.png`, so chats show the card. `kit/card/card.mjs` draws the three cards (`name`, `pick`, `list`) with satori and renders them with `@resvg/resvg-wasm`.

Only names in Bambino's pool are drawn; anything else redirects home, so nobody can put their own words on a card carrying our domain. `build.mjs` writes the lookup, `kit/card/names.json`, from the repo's `data/names.json` at deploy time (gitignored). The fonts, icon, lookup and wasm reach the function through `included_files` in the root `netlify.toml`.

Try one locally after `node website/build.mjs` (with `npm install` run in `website/`) by importing the function and calling it with a `Request`.

## Name audio (/audio/names/)

The app's name pronunciation clips (#764): one Kokoro clip per name in four
voices, at `/audio/names/<voice>/<slug>.m4a` (`us-female`, `us-male`,
`uk-female`, `uk-male`). They live on the repo's `name-audio` branch, not
master; `.github/workflows/name-audio.yml` renders them and writes the
published commit to `data/name-audio.json`, and `fetch-name-audio.sh` copies
that commit into `public/` after `build.mjs`. To fix how a name is said, add
it to `data/name-audio/manual.json` (IPA, US and GB) on a `claude/` branch.

## Channel links (App Store campaign tokens)

Every App Store link carries a campaign token (`ct=`), so App Store Connect (Analytics > Sources > Campaigns, or `node scripts/channel-readout.mjs sources`) shows which channel brought each install. Links posted outside the website go through `netlify/edge-functions/app-link.js`, which also sends Android phones to `/android/` and counts each click in PostHog as `app_link_redirect` (property `channel`).

| Where | Link | ct |
| --- | --- | --- |
| Website badges and nav | direct App Store link (`build.mjs`) | `website` (`press`, `do-we-agree`, `android-page` on those pages) |
| Safari's app banner (every page) | `apple-itunes-app` meta tag (`SMART_BANNER` in `build.mjs`) | `website-banner` |
| Share kit QR, flyer, posts | `bambinobaby.xyz/app` | `share-kit` |
| Partner invite text (app) | `bambinobaby.xyz/invite` | `invite` |
| TikTok bio | `bambinobaby.xyz/tiktok` | `tiktok` |
| Instagram bio | `bambinobaby.xyz/ig` | `instagram` |
| Facebook captions | `bambinobaby.xyz/fb` | `facebook` |
| YouTube | `bambinobaby.xyz/yt` | `youtube` |
| Outreach emails | `bambinobaby.xyz/app?c=outreach` | `outreach` |
| Press pitches | `bambinobaby.xyz/app?c=press` | `press` |
| Weekly email | `bambinobaby.xyz/app?c=newsletter` | `newsletter` |

Add a channel in `CHANNELS` (and a short path in `PATHS` and `config.path` if it needs one, plus a fallback line in `src/_redirects`). Offer code redemptions are counted per code (one code per outreach group) by `node scripts/channel-readout.mjs codes`.
