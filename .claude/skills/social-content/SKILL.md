---
name: social-content
description: Bambino's organic Instagram and Facebook posts. Use when planning, rendering, publishing or replying to comments on social posts.
---

# Social content

Goal: a steady, trustworthy presence on Instagram and the Facebook Page ("Bambino: Baby Names", id 1341116142420639) that sends couples to the App Store. Part of Growth. Everything public follows `brand-voice`.

## Cadence

- Three posts a week, Mon / Wed / Fri at 11 AM Pacific, the same post on Instagram and Facebook.
- Mon: names (lists, spotlights). Wed: product. Fri: fun or tips (this-or-that, checklists).
- About one post in three is about the app. A Reel every few weeks, cut from the ad compositions in `ads/`.

## Weekly run (part of the Growth run)

1. **What shipped**: read the release train's App Store "What's New" notes for versions now live. A feature gets a post only once real users have it. Never post about merged-but-unreleased work, and never "coming soon" or dates.
2. **Plan next week's three posts** and write them to `/mnt/project-files/social/queue/<YYYY-MM-DD>-<slug>/` as `post.png` (or `1.png`, `2.png` for a carousel) plus `caption.md` (Instagram caption first, then a `---` line, then the Facebook caption, which carries the App Store link https://apps.apple.com/app/id6773164657 instead of "link in bio").
3. **Render** from `ads/`: lists, spotlights, tips and this-or-that are `Post-List`, `Post-Spotlight`, `Post-Tips`, `Post-Versus` (data in `ads/src/posts/data.ts`); product posts are stills of `MatchStory-Feed` (any frame, `pace` full or short). Add new data to `data.ts` in a PR.
4. **Check** every figure against `data/popularity.json` and `data/names.json` before it goes in the queue, and say which year it is from.
5. **Publish** what is due (see below), then reply to comments.

## Look

The App Store screenshot style: pale mint backdrop, Poppins 600 headlines in #059669, names in Gabarito 800 over their gender underline (pink girl, blue boy, lilac unisex), white cards, the lowercase Alfa Slab One "bambino" wordmark at the foot. 1080x1350 (4:5). A new template or a different look needs George's OK first.

## Guardrails

- No pregnancy health, medical, fertility or safety advice. No pregnancy loss, no gender-reveal jokes, no politics, and no religion beyond what a name means.
- No real babies or private people. Celebrities only as name inspiration, never gossip.
- Stats only from the app's own data, with the year. Never invent trends, testimonials or user numbers.
- No em-dashes, one exclamation mark at most, one emoji at most, three or four hashtags.
- Comments: reply to friendly ones in voice, hide spam. Anything upsetting, about loss, or a complaint about billing or accounts: don't reply publicly, flag it to George in the Monday brief (or now, if urgent).
- If a run can't publish twice in a row, stop and raise it in the brief.

## Publishing (Graph API, token in META_ADS_TOKEN)

Needs `pages_manage_posts`, `instagram_basic`, `instagram_content_publish` (and `instagram_manage_comments`, `pages_manage_engagement` for comments).

- Page token: `GET /{page-id}?fields=access_token` with the system-user token.
- Facebook: `POST /{page-id}/photos` multipart `source=@post.png`, `message=<fb caption>`. Carousel: upload each with `published=false`, then `POST /{page-id}/feed` with `attached_media`.
- Instagram needs a public image URL: upload to the Page with `published=false`, read the photo's `images[0].source`, then `POST /{ig-user-id}/media` with `image_url` and `caption`, and `POST /{ig-user-id}/media_publish` with `creation_id`. Carousel: children with `is_carousel_item=true`, then a `CAROUSEL` container.
- Move published folders to `/mnt/project-files/social/posted/` with the post ids in `ids.txt`.

## Rendering in the cloud container

Remotion launches Chrome with `--no-proxy-server`, so Google Fonts fail TLS. Pass a wrapper as `--browser-executable` that drops Remotion's proxy flags and adds `--proxy-server="$HTTPS_PROXY"`, then exec `/opt/pw-browsers/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell`.
