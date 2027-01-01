#!/usr/bin/env python3
"""Publish queued Bambino social posts to the Facebook Page and Instagram.

Queue layout (in the project files, not the repo):
    <queue>/<YYYY-MM-DD>-<slug>/post.png         single image, or 1.png, 2.png ... for a carousel
    <queue>/<YYYY-MM-DD>-<slug>/reel.mp4         or a Reel (9:16 video), posted as a Reel on both
    <queue>/<YYYY-MM-DD>-<slug>/caption.md       Instagram caption, a line '---', then the Facebook caption

Posts dated today or earlier (America/Vancouver) are published, then moved to
<posted>/ with the post ids, the UTC time it went out (posted_at) and its audience
slot (uk-au for Sunday posts, na otherwise) in ids.txt. See .claude/skills/social-content.

Usage: social-publish.py [--dry-run] [--queue DIR] [--posted DIR]
Needs META_ADS_TOKEN (system user token with pages_manage_posts and
instagram_content_publish).
"""

import argparse
import datetime as dt
import json
import os
import shutil
import sys
import time
import urllib.parse
import urllib.request
import uuid
from pathlib import Path
from zoneinfo import ZoneInfo

GRAPH = "https://graph.facebook.com/v21.0"
PAGE_ID = "1341116142420639"
IG_ID = "17841425149285947"
ROOT = Path("/mnt/project-files/social")


def call(method, path, token, fields=None, files=None):
    url = f"{GRAPH}/{path}"
    fields = dict(fields or {}, access_token=token)
    if method == "GET":
        req = urllib.request.Request(url + "?" + urllib.parse.urlencode(fields))
    elif files:
        boundary = uuid.uuid4().hex
        body = b""
        for k, v in fields.items():
            body += f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode()
        for k, p in files.items():
            body += (
                f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"; filename="{p.name}"\r\n'
                "Content-Type: image/png\r\n\r\n"
            ).encode() + p.read_bytes() + b"\r\n"
        body += f"--{boundary}--\r\n".encode()
        req = urllib.request.Request(url, data=body, method="POST")
        req.add_header("Content-Type", f"multipart/form-data; boundary={boundary}")
    else:
        req = urllib.request.Request(url, data=urllib.parse.urlencode(fields).encode(), method=method)
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        raise SystemExit(f"{method} {path} failed: {e.code} {e.read().decode()[:500]}")


def rupload(url, token, data):
    """Meta's direct video upload (rupload.facebook.com). Instagram can't fetch
    a video from a Facebook CDN link, so Reels go up as bytes."""
    req = urllib.request.Request(
        url, data=data, method="POST",
        headers={"Authorization": f"OAuth {token}", "offset": "0", "file_size": str(len(data))},
    )
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            body = json.load(r)
    except urllib.error.HTTPError as e:
        raise SystemExit(f"upload to {url} failed: {e.code} {e.read().decode()[:500]}")
    if not body.get("success"):
        raise SystemExit(f"upload to {url} failed: {body}")


def wait_for(container, token):
    for _ in range(60):
        status = call("GET", container, token, {"fields": "status_code"}).get("status_code")
        if status == "FINISHED":
            return
        if status == "ERROR":
            raise SystemExit(f"Instagram container {container} failed")
        time.sleep(5)
    raise SystemExit(f"Instagram container {container} still processing after 5 minutes")


def publish_container(container, token):
    """Publish a finished Instagram container. Just after it finishes, Instagram can still answer
    "Media Not Found" (2207006) for a few seconds (1 Jan 2027): nothing went out, so wait and retry."""
    for wait in (10, 20, 40, None):
        try:
            return call("POST", f"{IG_ID}/media_publish", token, {"creation_id": container})["id"]
        except SystemExit as e:
            if wait is None or "2207006" not in str(e):
                raise
        time.sleep(wait)
        status = call("GET", container, token, {"fields": "status_code"}).get("status_code")
        if status != "FINISHED":
            raise SystemExit(f"Instagram container {container} is {status} after a failed publish: check the profile before a rerun")


def publish_reel(folder, video, token, page_token):
    ig_cap, fb_cap = captions_of(folder)
    check(ig_cap, fb_cap)
    data = video.read_bytes()
    ids = {}

    ig = call(
        "POST", f"{IG_ID}/media", token,
        {"media_type": "REELS", "upload_type": "resumable", "caption": ig_cap, "share_to_feed": "true"},
    )
    rupload(ig["uri"], token, data)
    wait_for(ig["id"], token)
    ids["instagram"] = publish_container(ig["id"], token)

    fb = call("POST", f"{PAGE_ID}/video_reels", page_token, {"upload_phase": "start"})
    rupload(fb["upload_url"], page_token, data)
    call(
        "POST", f"{PAGE_ID}/video_reels", page_token,
        {"upload_phase": "finish", "video_id": fb["video_id"], "video_state": "PUBLISHED", "description": fb_cap},
    )
    ids["facebook"] = fb["video_id"]
    ids["kind"] = "reel"
    return ids


def images_of(folder):
    if (folder / "reel.mp4").exists():
        return []
    single = folder / "post.png"
    if single.exists():
        return [single]
    slides = sorted(folder.glob("[0-9]*.png"), key=lambda p: int(p.stem))
    if not slides:
        raise SystemExit(f"{folder}: no post.png or numbered slides")
    return slides


def captions_of(folder):
    text = (folder / "caption.md").read_text()
    ig, sep, fb = text.partition("\n---\n")
    if not sep:
        raise SystemExit(f"{folder}: caption.md needs a '---' line between the IG and FB captions")
    return ig.strip(), fb.strip()


def check(ig, fb):
    for cap in (ig, fb):
        if "—" in cap:
            raise SystemExit("caption has an em-dash (brand-voice)")
        if "!" in cap.replace("://", ""):
            raise SystemExit("caption has an exclamation mark (brand-voice)")
    if len(ig) > 2200:
        raise SystemExit("Instagram caption over 2,200 characters")


def publish(folder, token, page_token):
    if (folder / "reel.mp4").exists():
        return publish_reel(folder, folder / "reel.mp4", token, page_token)
    imgs = images_of(folder)
    ig_cap, fb_cap = captions_of(folder)
    check(ig_cap, fb_cap)
    ids = {}

    # Upload every image to the Page unpublished: Facebook uses them directly,
    # and Instagram needs their public CDN URLs.
    photos = [call("POST", f"{PAGE_ID}/photos", page_token, {"published": "false"}, {"source": p})["id"] for p in imgs]
    urls = [call("GET", pid, page_token, {"fields": "images"})["images"][0]["source"] for pid in photos]

    # Instagram
    if len(urls) == 1:
        container = call("POST", f"{IG_ID}/media", token, {"image_url": urls[0], "caption": ig_cap})["id"]
    else:
        children = [
            call("POST", f"{IG_ID}/media", token, {"image_url": u, "is_carousel_item": "true"})["id"] for u in urls
        ]
        container = call(
            "POST", f"{IG_ID}/media", token,
            {"media_type": "CAROUSEL", "children": ",".join(children), "caption": ig_cap},
        )["id"]
    wait_for(container, token)
    ids["instagram"] = publish_container(container, token)

    # Facebook
    media = {f"attached_media[{i}]": json.dumps({"media_fbid": pid}) for i, pid in enumerate(photos)}
    ids["facebook"] = call("POST", f"{PAGE_ID}/feed", page_token, {"message": fb_cap, **media})["id"]
    return ids


def slot_of(folder):
    """Audience slot, from the folder date: Sunday posts aim at the UK and Australia, the rest at North America."""
    return "uk-au" if dt.date.fromisoformat(folder.name[:10]).weekday() == 6 else "na"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--queue", type=Path, default=ROOT / "queue")
    ap.add_argument("--posted", type=Path, default=ROOT / "posted")
    a = ap.parse_args()

    today = dt.datetime.now(ZoneInfo("America/Vancouver")).date().isoformat()
    due = sorted(f for f in a.queue.iterdir() if f.is_dir() and f.name[:10] <= today) if a.queue.exists() else []
    if not due:
        print(f"Nothing due on or before {today}.")
        return
    token = os.environ["META_ADS_TOKEN"]
    page_token = call("GET", PAGE_ID, token, {"fields": "access_token"})["access_token"]
    for folder in due:
        images_of(folder)
        check(*captions_of(folder))
        if a.dry_run:
            kind = "Reel" if (folder / "reel.mp4").exists() else "post"
            print(f"would publish {kind} {folder.name}")
            continue
        ids = publish(folder, token, page_token)
        a.posted.mkdir(parents=True, exist_ok=True)
        dest = a.posted / folder.name
        shutil.move(str(folder), dest)
        ids["posted_at"] = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
        ids["slot"] = slot_of(folder)
        (dest / "ids.txt").write_text(json.dumps(ids) + "\n")
        print(f"published {folder.name}: {ids}")


if __name__ == "__main__":
    sys.exit(main())
