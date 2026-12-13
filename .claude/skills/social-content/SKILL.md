---
name: social-content
description: Bambino's organic Instagram and Facebook posts. Use when planning, rendering, publishing or replying to comments on social posts.
---

# Social content

Goal: a steady, trustworthy presence on Instagram (@bambino_baby_names) and the Facebook Page ("Bambino: Baby Names", id 1341116142420639) that sends couples to the App Store. Part of Growth. Everything public follows `brand-voice`.

## Cadence

- Three posts a week, the same post on Instagram and Facebook, in two audience slots (George, 2026-12-13):
  - **Sunday ~8 PM UK time** (about 7 AM Monday in Sydney): aimed at UK and Australian parents. A names, fun or tips post, not product. Where it uses figures, prefer UK or Australian ones from `data/uk/popularity.json` / `data/au/popularity.json` and name the country and year (for example "England and Wales, 2023"); a US figure must say "US".
  - **Mon and Wed ~10:47 AM Pacific**: aimed at North America. One product post and one names, fun or tips post.
- The scheduled task "Bambino Social posts" runs Sun 8:13 PM London and Mon/Wed/Fri 10:47 AM Vancouver. The Friday run publishes nothing new by default; it handles comments and queues the next Sun / Mon / Wed.
- About one post in three is about the app. A Reel every few weeks, cut from the ad compositions in `ads/`.

## Weekly run (part of the Growth run)

1. **What shipped**: read the release train's App Store "What's New" notes for versions now live. A feature gets a post only once real users have it. Never post about merged-but-unreleased work, and never "coming soon" or dates.
2. **Plan the next Sun / Mon / Wed posts** and write them to `/mnt/project-files/social/queue/<YYYY-MM-DD>-<slug>/` as `post.png` (or `1.png`, `2.png` for a carousel) plus `caption.md` (Instagram caption first, then a `---` line, then the Facebook caption, which carries the App Store link https://apps.apple.com/app/id6773164657 instead of "link in bio").
3. **Render** from `ads/`: lists, spotlights, tips and this-or-that are `Post-List`, `Post-Spotlight`, `Post-Tips`, `Post-Versus` (data in `ads/src/posts/data.ts`); product posts are stills of `MatchStory-Feed` (any frame, `pace` full or short). Add new data to `data.ts` in a PR.
4. **Check** every figure against `data/popularity.json` and `data/names.json` before it goes in the queue, and say which year it is from.
5. **Publish** what is due (see below), then reply to comments.

## Look

The App Store screenshot style: pale mint backdrop, Poppins 600 headlines in #059669, names in Gabarito 800 over their gender underline (pink girl, blue boy, lilac unisex), white cards, the lowercase Alfa Slab One "bambino" wordmark at the foot. 1080x1350 (4:5). A new template or a different look needs George's OK first.

## Guardrails

- No pregnancy health, medical, fertility or safety advice. No pregnancy loss, no gender-reveal jokes, no politics, and no religion beyond what a name means.
- No real babies or private people. Celebrities only as name inspiration, never gossip.
- Stats only from the app's own data, with the year. Never invent trends, testimonials or user numbers.
- Plain, explanatory and classy, never cheesy marketing (see `brand-voice`). No em-dashes, no exclamation marks, no emoji, three hashtags at most.
- Comments: reply to friendly ones in voice, hide spam. Anything upsetting, about loss, or a complaint about billing or accounts: don't reply publicly, flag it to George in the Monday brief (or now, if urgent).
- If a run can't publish twice in a row, stop and raise it in the brief.

## Publishing

Run `python3 scripts/social-publish.py` (add `--dry-run` first). It publishes every queued folder dated today or earlier (Vancouver time) to Instagram (@bambino_baby_names, id 17841425149285947) and the Facebook Page, then moves it to `/mnt/project-files/social/posted/` with the post ids, `posted_at` (UTC) and `slot` (`uk-au` for Sunday folders, `na` otherwise) in `ids.txt`. A Sunday folder is still Sunday in Vancouver at 8 PM London, so the folder date works for both slots. It refuses captions with em-dashes or exclamation marks.

Token: META_ADS_TOKEN, a never-expiring system-user token that since 2026-12-12 also has `pages_manage_posts`, `pages_manage_engagement`, `instagram_basic`, `instagram_content_publish`, `instagram_manage_comments`. Instagram allows 50 API posts a day.

How it works: images go to the Page unpublished, Facebook posts them with `attached_media`, and Instagram gets their CDN URLs for its media container (`CAROUSEL` for several).

## Comments

Read new comments with `GET /{ig-media-id}/comments` and `GET /{fb-post-id}/comments`. Reply with `POST /{comment-id}/replies` (Instagram) or `POST /{comment-id}/comments` (Facebook). Hide spam with `POST /{comment-id}` and `hide=true`.

## Rendering in the cloud container

Remotion launches Chrome with `--no-proxy-server`, so Google Fonts fail TLS. Pass a wrapper as `--browser-executable` that drops Remotion's proxy flags and adds `--proxy-server="$HTTPS_PROXY"`, then exec `/opt/pw-browsers/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell`.

## Comparing slots

From early January 2027 (after about three weeks of both slots), compare reach and engagement by `slot`: Instagram `GET /{ig-media-id}/insights?metric=reach,likes,comments,saved,shares`, Facebook (with the Page token) `GET /{fb-post-id}/insights?metric=post_total_media_view_unique,post_media_view,post_clicks` (`post_impressions_unique` is gone). Compare posts at the same age (for example 7 days after `posted_at`) and by post type, and put the readout in the Growth run and the Monday brief. Instagram's `GET /{ig-user-id}/insights?metric=follower_demographics&metric_type=total_value&breakdown=country` shows whether UK and Australian followers are growing.
