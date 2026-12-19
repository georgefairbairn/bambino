#!/usr/bin/env python3
"""Schedule queued short videos and slideshows on TikTok (and YouTube Shorts) through Buffer.

    <queue>/<YYYY-MM-DD>-<slug>/video.mp4     a short video (TikTok, and YouTube Shorts when connected)
    <queue>/<YYYY-MM-DD>-<slug>/slides/*.png  a TikTok photo slideshow (sorted by name, up to 10)
    <queue>/<YYYY-MM-DD>-<slug>/post.md       "title: ..." line, a line '---', then the TikTok caption

Each folder dated today or later (Vancouver) without a buffer.json is uploaded to Buffer
(uploads.buffer.com) and scheduled for its date. Times alternate by day (George, 2026-12-19, to
reach the UK too): 12 PM Vancouver (8 PM UK) on even day ordinals, 6 PM on odd ones, until the
early-January comparison of views by slot; --time fixes one time for every post instead. The post ids go in
buffer.json, so a rerun skips it. Buffer's free plan keeps 10 scheduled posts per channel.

The Buffer key is a network secret for api.buffer.com and uploads.buffer.com: the proxy
adds it, so the Authorization header sent here is a placeholder.

Usage: shorts-buffer.py [--dry-run] [--queue DIR] [--time HH:MM] [--days N]
"""
import argparse
import base64
import datetime as dt
import json
import time
import urllib.error
import urllib.request
from pathlib import Path
from zoneinfo import ZoneInfo

API = "https://api.buffer.com"
UPLOADS = "https://uploads.buffer.com/uploads"
AUTH = {"Authorization": "Bearer placeholder-the-proxy-adds-the-key"}
VANCOUVER = ZoneInfo("America/Vancouver")
ROOT = Path("/mnt/project-files/social/shorts")
SLOTS = {0: "12:00", 1: "18:00"}


def gql(query, variables=None):
    body = json.dumps({"query": query, "variables": variables or {}}).encode()
    req = urllib.request.Request(API, data=body, headers={"Content-Type": "application/json", **AUTH})
    with urllib.request.urlopen(req, timeout=60) as r:
        out = json.load(r)
    if out.get("errors"):
        raise SystemExit(f"Buffer API error: {out['errors']}")
    return out["data"]


def organization_and_channels():
    org = gql("{ account { organizations { id } } }")["account"]["organizations"][0]["id"]
    channels = gql(
        "query($o: OrganizationId!) { channels(input: {organizationId: $o}) { id name service isDisconnected } }",
        {"o": org},
    )["channels"]
    live = {c["service"]: c for c in channels if not c["isDisconnected"]}
    return org, live


def upload(path, org):
    """One tus request (files here are far below Buffer's 100 MB part limit); returns a ready asset id."""
    data = path.read_bytes()
    meta = ",".join(
        f"{k} {base64.b64encode(v.encode()).decode()}" for k, v in (("filename", path.name), ("organizationId", org))
    )
    req = urllib.request.Request(
        UPLOADS,
        data=data,
        method="POST",
        headers={
            **AUTH,
            "Tus-Resumable": "1.0.0",
            "Content-Type": "application/offset+octet-stream",
            "Upload-Length": str(len(data)),
            "Upload-Metadata": meta,
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=300) as r:
            asset = json.load(r)
    except urllib.error.HTTPError as e:
        raise SystemExit(f"upload of {path} failed: {e.code} {e.read()[:300]!r}")
    wait = 5
    while asset.get("status") == "processing":
        time.sleep(wait)
        wait = min(wait * 2, 60)
        asset = gql(
            "query($o: OrganizationId!, $i: [AssetId!]!) { assets(input: {organizationId: $o, ids: $i}) "
            "{ edges { node { id status } } } }",
            {"o": org, "i": [asset["id"]]},
        )["assets"]["edges"][0]["node"]
    if asset.get("status") != "ready":
        raise SystemExit(f"upload of {path} ended {asset.get('status')}")
    return asset["id"]


def read_post(folder):
    text = (folder / "post.md").read_text()
    head, sep, caption = text.partition("\n---\n")
    if not sep:
        raise SystemExit(f"{folder}: post.md needs a '---' line after the title")
    title = head.strip().removeprefix("title:").strip()
    caption = caption.strip()
    for bad, why in (("!", "an exclamation mark"), ("\u2014", "an em-dash")):
        if bad in title or bad in caption:
            raise SystemExit(f"{folder}: post.md has {why} (brand-voice)")
    if caption.count("#") > 5:
        raise SystemExit(f"{folder}: TikTok allows 5 hashtags through Buffer; brand-voice wants 3 at most")
    return title, caption


def create_post(channel, assets, text, due, metadata):
    out = gql(
        "mutation($input: CreatePostInput!) { createPost(input: $input) { "
        "... on PostActionSuccess { post { id dueAt } } ... on MutationError { message } } }",
        {
            "input": {
                "channelId": channel,
                "text": text,
                "assets": assets,
                "mode": "customScheduled",
                "dueAt": due,
                "schedulingType": "automatic",
                "needsApproval": False,
                "metadata": metadata,
                "source": "bambino-shorts",
            }
        },
    )["createPost"]
    if "post" not in out:
        raise SystemExit(f"createPost failed: {out.get('message')}")
    return out["post"]["id"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--queue", type=Path, default=ROOT / "queue")
    ap.add_argument("--time", help="one posting time for every post (Vancouver); default alternates SLOTS")
    ap.add_argument("--days", type=int, default=8, help="schedule folders dated up to this many days ahead")
    a = ap.parse_args()

    today = dt.datetime.now(VANCOUVER).date()
    org, channels = organization_and_channels()
    if "tiktok" not in channels:
        raise SystemExit("no connected TikTok channel in Buffer")
    for folder in sorted(p for p in a.queue.iterdir() if p.is_dir()):
        try:
            day = dt.date.fromisoformat(folder.name[:10])
        except ValueError:
            continue
        if day < today or (day - today).days > a.days or (folder / "buffer.json").exists():
            continue
        title, caption = read_post(folder)
        slot = a.time or SLOTS[day.toordinal() % 2]
        hh, mm = map(int, slot.split(":"))
        due = dt.datetime(day.year, day.month, day.day, hh, mm, tzinfo=VANCOUVER)
        if due <= dt.datetime.now(VANCOUVER) + dt.timedelta(minutes=10):
            continue
        video = folder / "video.mp4"
        slides = sorted((folder / "slides").glob("*.png"))[:10] if (folder / "slides").is_dir() else []
        if not video.exists() and not slides:
            raise SystemExit(f"{folder}: no video.mp4 or slides/")
        kind = "video" if video.exists() else f"{len(slides)} slides"
        print(f"{folder.name}: {kind}, {due.isoformat()}", "(dry run)" if a.dry_run else "")
        if a.dry_run:
            continue
        ids = {"due": due.isoformat(), "slot": slot}
        if video.exists():
            asset = [{"video": {"id": upload(video, org), "metadata": {"title": title, "thumbnailOffset": 1500}}}]
        else:
            asset = [{"image": {"id": upload(s, org)}} for s in slides]
        ids["tiktok"] = create_post(
            channels["tiktok"]["id"], asset, caption, due.isoformat(), {"tiktok": {"title": title}}
        )
        if video.exists() and "youtube" in channels:
            ids["youtube"] = create_post(
                channels["youtube"]["id"],
                asset,
                caption,
                due.isoformat(),
                {"youtube": {"title": title, "type": "short", "privacy": "public", "madeForKids": False}},
            )
        (folder / "buffer.json").write_text(json.dumps(ids, indent=2) + "\n")
        print("  scheduled", ids)


if __name__ == "__main__":
    main()
