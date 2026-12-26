---
name: social-content
description: Bambino's organic Instagram and Facebook posts. Use when planning, rendering, publishing or replying to comments on social posts.
---

# Social content

**Part of Marketing.** Social posts runs as its own scheduled task but answers to the Marketing lead (`marketing-charter`). Each run: read the "This week" plan in the project memory note `leads/marketing.md` and follow it within this skill's rules; at the end, replace that file's "Latest social:" line with today's one-line result (date, what went out, replies or reach, anything flagged). Things that need George go in that line and the run's summary, or as a `needs:george` issue if they can wait for the next morning digest.

Goal: a steady, trustworthy presence on Instagram (@bambino_baby_names) and the Facebook Page ("Bambino: Baby Names", id 1341116142420639) that sends couples to the App Store. Everything public follows `brand-voice`.

## Cadence

- **One post a day** while we grow (George, 2026-12-15; was three a week). Sunday ~8 PM UK time (about 7 AM Monday in Sydney) is aimed at UK and Australian parents: a names, fun or tips post, not product. Where it uses figures, prefer UK or Australian ones from `data/uk/popularity.json` / `data/au/popularity.json` and name the country and year (for example "England and Wales, 2023"); a US figure must say "US". Monday to Saturday ~10:47 AM Pacific are aimed at North America.
- The scheduled task "Bambino Social posts (daily)" runs Mon to Sat 10:47 AM Vancouver: it publishes what's due, handles comments, and tops the queue up so each of the next 7 days has a post. "Bambino Social posts (Sunday UK/AU)" runs Sun 8:13 PM London.
- About one post in three is about the app.
- **Two Reels a week** (George, 2026-12-15), in the Wednesday and Saturday North America slots, rotating the three templates in this order: A `Reel-Countries` (one name's rank in the US, UK and Australia, then the app's country list; pass `name` and its five-country `ranks`), B `Reel-NameOfWeek` (title card, a like on the swipe card, meaning, three ranks), C `Reel-KeepOrPass` (five themed names swiped in the app, ending on "Which would you keep?"). Check `/mnt/project-files/social/posted/` for the last Reel's template and take the next. From early January, compare reach of Reels against stills and between templates.

## Short videos and slideshows (TikTok, YouTube Shorts, Reels)

George picked two formats on 2026-12-19, posted **one a day, alternating**. Both must send people to the app, not the website game. Every piece ends on the app.

- **Swipe-data videos** (`ads/src/shorts/TwoPhoneShort.tsx`, compositions `Short-<id>`): two phones, "Me" and "My partner", swiping five names from Bambino's swipe study (latest `/mnt/project-files/growth/swipe-study/*.json`): couples disagree on most, agree on most, underrated (liked in Bambino, outside the US top 300), most liked. The hook sits over the moving phones from frame 0, and the closing line asks a question for the comments. Each name comes from the study's own list. The study only reports names with 25+ users or 8+ couples, so quote ranks ("disagree on most"), never percentages. The swipe-count line comes from `totals.swipesRounded`. Skip Wren, Arabic names and any name George has ruled out.
- **Slideshows** (`ads/src/shorts/ListSlide.tsx`, stills `Slide-<deck>`, 1080x1920, a hook slide, one name per slide, then an app slide): saveable lists with real figures (fastest US climbers, seasonal names with US ranks, names people say wrong). They post as a short video (the script turns `slides/` into `video.mp4`: ~3 s a slide, music bed, -14 LUFS), because TikTok photo posts failed through Buffer on 19 Dec 2026; `--photo-mode` tries photos again once Buffer's status page says it's fixed. As videos they also go to YouTube Shorts.

Set `fastOpen: true` on every new two-phone set and put names in the hook: the first two averaged 1.1 seconds of watch time (Dec 2026).

Add a set by adding props to `TWO_PHONE_SHORTS` or a deck to `DECKS`, with names in `src/shorts/data.ts` (from `ads/scripts/shorts/name-data.py`). `src/shorts/data.test.ts` checks every rank, meaning and phonetic against `data/`. Name clips come from the `name-audio` branch (`git fetch origin name-audio`, then `git show FETCH_HEAD:<voice>/<slug>.m4a > ads/public/shorts/<voice>-<slug>.m4a`; they're gitignored). Render a video with `npx remotion render src/index.ts Short-<id> out/shorts/<id>.mp4 --concurrency=1 --browser-executable=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome --chrome-mode=chrome-for-testing`, adding `--crf=8`, then make the upload file with `python3 scripts/shorts-buffer.py --finalize out/shorts/<id>.mp4 video.mp4` (phone loudness -14 LUFS and a constant 12 Mbps: flat graphics otherwise encode at under 1 Mbps and TikTok compresses them into a soft mess, as the first post showed on 19 Dec 2026). Render slides with `npx remotion still ... Slide-<deck> --props='{"deck":"<deck>","slide":n}'`. Check a contact sheet before queueing.

Queue: `/mnt/project-files/social/shorts/queue/<YYYY-MM-DD>-<slug>/` holds `video.mp4` or `slides/01.png...`, plus `post.md` (a `title:` line for YouTube, `---`, then the TikTok caption, which follows `brand-voice`: three hashtags at most, no "!", no emoji). Keep 7 days queued. Posting goes through Buffer's free plan (TikTok and YouTube; TikTok's own API keeps unaudited posts private): `python3 scripts/shorts-buffer.py` (`--dry-run` first) uploads each folder dated in the next 8 days to `uploads.buffer.com` and schedules it on its date, alternating 12 PM and 6 PM Vancouver by day to reach the UK too (George, 2026-12-19; compare views by slot in early January), writing the post ids and slot to `buffer.json`. Run it in every daily social run after topping up the queue, then check the previous day's posts in Buffer (`posts` query, `status`/`error`) and re-queue any that failed. Buffer's free plan holds 10 scheduled posts across all channels; the script stops cleanly at the limit and later runs pick up the rest (with YouTube connected that is about 5 days ahead). The Buffer key is a network secret for `api.buffer.com` and `uploads.buffer.com`, so the script never sees it. Automatic posts can't use TikTok's trending sounds, so videos carry their own music bed (`ads/public/shorts/sfx/`, original). From the week of 28 Dec, the Wednesday and Saturday Instagram Reels are that week's swipe-data videos, in place of the A/B/C Reel templates.

## Weekly run (part of the Growth run)

1. **What shipped**: read the release train's App Store "What's New" notes for versions now live. A feature gets a post only once real users have it. Never post about merged-but-unreleased work, and never "coming soon" or dates.
2. **Plan posts so each of the next 7 days has one** and write them to `/mnt/project-files/social/queue/<YYYY-MM-DD>-<slug>/` as `post.png` (or `1.png`, `2.png` for a carousel) plus `caption.md` (Instagram caption first, then a `---` line, then the Facebook caption, which carries the App Store link https://bambinobaby.xyz/fb (tagged ct=facebook, so its installs show as their own channel) instead of "link in bio").
3. **Reels**: put the week's name (A, B) or five-name set (C) in `ads/src/reels/data.ts` in a PR, using only names with UK and AU data for A and B (AU ranks are only reliable in about the top 50) and no name already used in a Reel. `src/reels/data.test.ts` checks every figure against `data/`. Render with `npx remotion render src/index.ts Reel-<Template> out/reels/<slug>.mp4 --props='{...}' --concurrency=1 --codec=h264 --crf=18 --browser-executable=/opt/pw-browsers/chromium-1243/chrome-linux64/chrome --chrome-mode=chrome-for-testing` (about a minute), look at a contact sheet of frames (`ffmpeg -i x.mp4 -vf "fps=1.2,scale=216:384,tile=10x2"`), and queue it as `reel.mp4` beside `caption.md`. Reels are silent: Instagram's music can't be added through the API.
4. **Render** stills from `ads/`: lists, spotlights, tips and this-or-that are `Post-List`, `Post-Spotlight`, `Post-Tips`, `Post-Versus` (data in `ads/src/posts/data.ts`); product posts are stills of `MatchStory-Feed` (any frame, `pace` full or short). Add new data to `data.ts` in a PR.
5. **Check** every figure against `data/popularity.json` and `data/names.json` before it goes in the queue, and say which year it is from.
6. **Publish** what is due (see below), then reply to comments.

## Victoria's yearly top names

Births, Deaths and Marriages Victoria (Australia) announces the state's top names each January, and a post works best the same day. The announcement gives a top five of each; the top 100 follows on bdm.vic.gov.au. Dates move: 25 January 2024, 28 January 2025, 1 January 2026 (6 AM Melbourne, which is late morning or noon on 31 December in Vancouver).

1. Take the names from premier.vic.gov.au (or vic.gov.au / bdm.vic.gov.au). Check that it says births registered in the new year. Time Out, McCrindle and similar articles titled with the new year use the previous year's registrations, so they don't count.
2. `python3 ads/scripts/victoria-post.py --year <year> --girls "A,B,C,D,E" --boys "A,B,C,D,E" --queue` (needs `npm ci` in `ads/`; under a minute). It looks up last year's ranks, renders the Instagram and Facebook carousel and the TikTok video in the approved list styles, writes the captions, and copies both to the extra queues.
3. Look at every image, then publish: `python3 scripts/social-publish.py --queue /mnt/project-files/social/extra-queue` and `python3 scripts/shorts-buffer.py --queue /mnt/project-files/social/shorts/extra-queue --time HH:MM` (Vancouver, at least 15 minutes ahead).
4. Commit the updated `ads/src/posts/victoria.json`.

## Look

The App Store screenshot style: pale mint backdrop, Poppins 600 headlines in #059669, names in Gabarito 800 over their gender underline (pink girl, blue boy, lilac unisex), white cards, the lowercase Alfa Slab One "bambino" wordmark at the foot. 1080x1350 (4:5). A new template or a different look needs George's OK first.

## Guardrails

- No pregnancy health, medical, fertility or safety advice. No pregnancy loss, no gender-reveal jokes, no politics, and no religion beyond what a name means.
- No real babies or private people. Celebrities only as name inspiration, never gossip.
- Stats only from the app's own data, with the year. Never invent trends, testimonials or user numbers.
- Plain, explanatory and classy, never cheesy marketing. Every caption, title and line on an image or video follows "Write like a person" in `brand-voice` (George, 2026-12-23): check each one against it before it is queued. No em-dashes, no exclamation marks, no emoji, three hashtags at most.
- Comments: reply to friendly ones in voice, hide spam. Anything upsetting, about loss, or a complaint about billing or accounts: don't reply publicly, add it to the "Flagged" list in `leads/customer.md` for the Customer lead's daily pass (or tell George now, if urgent).
- If a run can't publish twice in a row, stop and raise it in the brief.

## Publishing

Run `python3 scripts/social-publish.py` (add `--dry-run` first). It publishes every queued folder dated today or earlier (Vancouver time) to Instagram (@bambino_baby_names, id 17841425149285947) and the Facebook Page, then moves it to `/mnt/project-files/social/posted/` with the post ids, `posted_at` (UTC) and `slot` (`uk-au` for Sunday folders, `na` otherwise) in `ids.txt`. A Sunday folder is still Sunday in Vancouver at 8 PM London, so the folder date works for both slots. It refuses captions with em-dashes or exclamation marks.

Token: META_ADS_TOKEN, a never-expiring system-user token that since 2026-12-12 also has `pages_manage_posts`, `pages_manage_engagement`, `instagram_basic`, `instagram_content_publish`, `instagram_manage_comments`. Instagram allows 50 API posts a day.

A folder with `reel.mp4` is posted as a Reel on both: Instagram and the Page's `video_reels` both take the bytes through Meta's direct upload host `rupload.facebook.com` (allowed in the environment 2026-12-15). Instagram can't fetch a video from a Facebook CDN link (error 2207076), so don't try that route.

How it works: images go to the Page unpublished, Facebook posts them with `attached_media`, and Instagram gets their CDN URLs for its media container (`CAROUSEL` for several).

## Comments

Read new comments with `GET /{ig-media-id}/comments` and `GET /{fb-post-id}/comments`. Reply with `POST /{comment-id}/replies` (Instagram) or `POST /{comment-id}/comments` (Facebook). Hide spam with `POST /{comment-id}` and `hide=true`.

## Rendering in the cloud container

Remotion launches Chrome with `--no-proxy-server`, so Google Fonts fail TLS. Pass a wrapper as `--browser-executable` that drops Remotion's proxy flags and adds `--proxy-server="$HTTPS_PROXY"`, then exec `/opt/pw-browsers/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell`.

## Comparing slots

From early January 2027 (after about three weeks of both slots), compare reach and engagement by `slot`: Instagram `GET /{ig-media-id}/insights?metric=reach,likes,comments,saved,shares`, Facebook (with the Page token) `GET /{fb-post-id}/insights?metric=post_total_media_view_unique,post_media_view,post_clicks` (`post_impressions_unique` is gone). Compare posts at the same age (for example 7 days after `posted_at`) and by post type, and put the readout in the Marketing run and the Monday brief. Instagram's `GET /{ig-user-id}/insights?metric=follower_demographics&metric_type=total_value&breakdown=country` shows whether UK and Australian followers are growing.
