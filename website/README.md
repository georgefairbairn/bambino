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

- **The hero deck** (`src/deck.js`): a phone whose swipe screen is built in HTML, with real rows from `ads/src/names.ts` (`SITE_CAST`) and the app's swipe physics (copied from `ads/src/card-visuals.ts`, which mirrors `components/swipe/swipe-card.tsx`). It demos itself until someone drags a card; liking Esme plays the match moment. With reduced motion it only moves when dragged.
- **The tour** (`src/tour.js`): the phones pin while the section scrolls, and the scroll position scrubs the ads' App Store preview, forwards and back, gliding to a stop. Each step in `src/home.html` plays its own stretch of the video (`data-start`/`data-end`, in seconds) over the first half of its scroll, then holds. The partner's phone slides out for the steps marked `data-duo`. Phones: phones above, caption below. 900px and wider: copy scrolls on the left, phones pinned on the right. Reduced motion shows each step's last frame; without JavaScript the video loops and every step is listed.

The tour plays the ads' preview in its web cut (`web: true`): no caption, and the full screen as the app draws it. Each partner's phone is rendered on its own (`phone`):

```bash
cd ads
npx remotion render src/index.ts AppPreview out/web-mint.mp4 --props='{"web":true,"phone":"mint"}'
npx remotion render src/index.ts AppPreview out/web-blue.mp4 --props='{"web":true,"phone":"blue"}'
cd out
# 600px wide, 20 fps, silent, streamable, a keyframe every 5 frames and no B-frames,
# so scrubbing seeks land quickly in both directions
ENC="-an -vf fps=20,scale=600:-2 -c:v libx264 -crf 28 -preset veryslow -g 5 -keyint_min 5 -bf 0 -pix_fmt yuv420p -movflags +faststart"
ffmpeg -i web-mint.mp4 $ENC ../../website/src/app-tour.mp4
# the partner's phone only appears from 3s to 9s, so only that much is kept (data-offset="3")
ffmpeg -ss 3 -t 6 -i web-blue.mp4 $ENC ../../website/src/app-tour-partner.mp4
ffmpeg -ss 0 -i web-mint.mp4 -frames:v 1 -vf scale=600:-2 -q:v 4 ../../website/src/app-tour-poster.jpg
ffmpeg -ss 3.2 -i web-blue.mp4 -frames:v 1 -vf scale=600:-2 -q:v 4 ../../website/src/app-tour-partner-poster.jpg
```

If the preview's timing changes, update the steps' `data-start`/`data-end`.

Testing locally: serve `public/` with a server that supports Range requests (`npx http-server public`), or the video can't seek. Playwright's bundled Chromium can't play H.264, so swap in a VP9 copy to check the scrubbing there.

## Share kit (/share/)

`/share/` is for prenatal instructors, doulas and group organisers: the QR code, a printable flyer, a square social image and ready-made posts. It's built from `src/share.html`; the flyer is its own page at `/share/flyer/` (`src/flyer.html`, no site header so it prints cleanly).

The QR code and printed link point at `bambinobaby.xyz/app`, which `src/_redirects` sends to the App Store, so the destination can change without reprinting flyers. Regenerate the QR code only if that URL changes:

```bash
npx -y qrcode@1 -t svg -e M -q 2 -d 2d1b4eff -l ffffffff -o website/src/share-qr.svg https://bambinobaby.xyz/app
npx -y qrcode@1 -t png -e M -q 2 -w 1200 -d 2d1b4eff -l ffffffff -o website/src/share-qr.png https://bambinobaby.xyz/app
```

After changing the flyer or `kit/square.html`, re-render the PDFs and images (needs Playwright, so run it locally or in Claude's sandbox, not on Netlify):

```bash
node website/build.mjs && node website/kit/render.mjs && node website/build.mjs
```
