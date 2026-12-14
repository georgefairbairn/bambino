# bambino-ads

Remotion compositions for paid social. **Not part of the app build.** This
directory has its own `package.json` and lockfile and is excluded from the
app's install, type-check and lint.

    cd ads
    npm install
    npm run dev       # Remotion Studio
    npm test          # unit tests for timing and geometry
    npm run render    # renders every format, hook and length to out/

Design spec: `docs/superpowers/specs/2026-09-19-instagram-ad-video-design.md`
(gitignored, local only).

Theme values in `src/theme.ts` are **copied** from `constants/theme.ts`, not
imported, because that module imports `react-native`. If the app's palette
changes, update the copy by hand.

## Output

`npm run render` writes 16 files to `out/`, which is gitignored: every
format for each hook under test (`HOOKS` in `src/timeline.ts`), at 20s and
at 15s. They render at 4/3 scale, the 1440-wide size Meta recommends, so its
re-encode starts from sharper frames than the 1080 minimum.

| File | Size | Placement |
|---|---|---|
| `bambino-reel-<hook>.mp4` | 1440x2560 | Reels and Stories (primary) |
| `bambino-feed-<hook>.mp4` | 1440x1800 | Feed |
| `bambino-square-<hook>.mp4` | 1440x1440 | Feed, square |
| `bambino-landscape-<hook>.mp4` | 2560x1440 | Horizontal slot (in-stream, Audience Network) |

Each also comes as `...-15s.mp4`, for Meta's "15 seconds or less" advice.
`pace` picks it (`full` or `short`). The 15s cut keeps every action at
normal speed: `SHORT_CUT` in `src/compositions.ts` runs a few still moments
faster, and after the match both phones slide side by side, mint on Filters
and blue on the popularity chart, in place of those two sections. Layers
that animate on their own clock read `useStoryClock()`, not
`useCurrentFrame()`, so they follow the cut.

`<hook>` is `looking` ("Looking for a baby name?") or `cant-agree` ("Can’t
agree on a baby name?"). To render one in Studio or from the CLI, pass
`--props='{"format":"reel","hook":"cant-agree","pace":"short"}'`.

The end card says "In-app purchases available" under "Free to download on the
App Store", because UK and Australian ad rules want paid extras disclosed next
to "free".

## App Store preview

`npm run render:preview` writes `out/bambino-app-preview.mp4`, an 886x1920,
15.9s app preview for the App Store (Apple's size for 6.5" to 6.9" iPhones;
it scales down for smaller ones). Apple wants previews to show the app
itself, so it isn't the ad: the screen fills the frame with no phone bezel,
dynamic island, hook card or badge end card, and the captions sit in the
empty space below the card. It reuses the ad's story (`getScene`), cutting to
the partner's screen while they keep Wren. Timing lives in
`src/app-preview.ts`, and its tests check Apple's 15–30s limit.

All of them are silent by design. Instagram's in-app music library is not
licensed for paid ads, so any track has to come from a commercial library.

## Rendering in a cloud session

Render with `--concurrency=1` in Claude's cloud sandbox. At 4/3 scale with
several tabs, Chrome there sometimes captures a frame before the front swipe
card has painted, so the card flickers out for a frame and the swipes look
glitchy. One tab renders every frame cleanly. Point Remotion at the
preinstalled Chromium (`--browser-executable=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome
--chrome-mode=chrome-for-testing`), which trusts the sandbox's proxy, and give
`--scale` as `1.3333333333333333`, since a rounded value leaves a non-integer
height that Remotion refuses.

## Output quality

Measured by encoding frames 100–425 and comparing five decoded frames against
Remotion's lossless PNGs, with edges (text, borders) scored apart from flat
fills.

| Settings | Edges | Flat fills | Bitrate |
|---|---|---|---|
| Original (JPEG frames, CRF 18) | 28.2 dB | 44.0 dB | 1.7 Mbps |
| PNG, CRF 12, Remotion's BT.709 filter | 28.2 dB | 47.0 dB | 2.4 Mbps |
| Current: PNG, CRF 10, ffmpeg's scaler | 29.7 dB | 49.0 dB | 3.0 Mbps |
| Lossless 4:2:0 (ceiling) | 29.9 dB | 49.6 dB | 5.7 Mbps |

Every 3 dB halves the squared error. At 0.2 dB from lossless, a lower CRF only
adds bytes. What remains is 4:2:0 chroma subsampling, which Instagram requires
and which softens coloured text slightly.

Browsers decode untagged video as BT.709, so an untagged BT.601 encode shifted
colour in Chrome (40.4 dB on flat fills).

To test a change, use a PNG sequence (`--sequence --image-format=png`) as ground
truth and decode with an explicit matrix and range. ffmpeg's default conversion
adds its own 1–2 level bias.

## Instagram posts

`npm run render:posts` writes the profile's starter grid to `out/posts/`,
numbered in posting order. Instagram puts the newest post top-left, so the
grid's last tile goes up first. Run `npm run render` first, because the Reel is
copied from `out/bambino-reel-looking.mp4`.

The grid lives in `src/posts/data.ts`. Most tiles are stills of the Feed ad
(already Instagram's 4:5). The brand post and the three name lists have their
own layouts. The lists are US SSA data, newest year 2023, from production's
`namePopularity` table (queried 2026-09-23). `data.test.ts` checks each list
against the rule its title claims, and proves every ad frame catches its
headline finished and its cards at rest.

## How it is put together

A 20-second feature tour: hook, swipe, match, filters, popularity, end card.
Screens are laid out in iPhone points (393×852) using the app's own numbers,
then scaled, so the card, filters sheet and chart are the app's rather than
approximations of it.

All timing and geometry live in pure, unit-tested modules. The React layers
only draw what they return:

- `timeline.ts` — the beats, and which headline each carries
- `scene.ts` — what every phone shows on every frame: position, scale, card,
  swipe offset, taps, filter state, chart progress
- `card-visuals.ts` — the swipe, copied range for range from
  `components/swipe/swipe-card.tsx` and `hooks/use-card-animation.ts`
- `geometry.ts` — positions of tappable controls, shared by the scene and the
  screens so a tap can't drift off its switch
- `layout.ts` — per-format phone scale, slots (vertical, plus a horizontal
  offset that puts the landscape phones side by side) and headline size

That split is what makes a video testable. `getScene(315, layout)` proves both
phones hold Esme at rest through the stillness without rendering a frame.

Fonts are verified against the source: Poppins 600 for headlines (the App Store
screenshots), Gabarito 800 for names (`Fonts.title`), Alfa Slab One for the
wordmark (`Fonts.display`), and the system font for body text.

Use Remotion Studio (`npm run dev`) to check a single beat. Rendering a whole
MP4 to look at one moment is slow; `npx remotion still ... --frame=N` is the
cheap version.
