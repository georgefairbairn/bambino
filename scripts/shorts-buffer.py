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
import subprocess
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


# TikTok re-compresses hard when the upload's bitrate is low (flat graphics encode at ~0.2-0.9 Mbps,
# which looked soft on 19 Dec 2026), so every short goes up at a constant ~12 Mbps 1080p.
HQ_VIDEO = ["-c:v", "libx264", "-preset", "slow", "-profile:v", "high", "-level", "4.2", "-r", "30",
            "-b:v", "12M", "-minrate", "12M", "-maxrate", "12M", "-bufsize", "12M", "-x264-params", "nal-hrd=cbr"]
BED = Path(__file__).resolve().parent.parent / "ads/public/shorts/sfx/bed.m4a"


def slides_to_video(slides, out):
    """TikTok photo posts fail through Buffer (19 Dec 2026), so a slideshow posts as a video:
    each slide ~3 s with a short slide transition, the original music bed, loudness -14 LUFS."""
    if not BED.exists():
        raise SystemExit(f"{BED} missing: run from a checkout of the repo")
    x, n = 0.3, len(slides)
    durs = [3.2] + [2.8] * (n - 2) + [3.6] if n > 1 else [6.0]
    cmd = ["ffmpeg", "-y", "-v", "error"]
    for s, t in zip(slides, durs):
        cmd += ["-loop", "1", "-framerate", "30", "-t", str(t), "-i", str(s)]
    cmd += ["-stream_loop", "-1", "-i", str(BED)]
    total = sum(durs) - x * (n - 1)
    f, prev, off = [], "[0:v]", 0.0
    for i in range(1, n):
        off += durs[i - 1] - x
        f.append(f"{prev}[{i}:v]xfade=transition=slideleft:duration={x}:offset={off:.3f}[v{i}]")
        prev = f"[v{i}]"
    f.append(f"{prev}format=yuv420p[vout]")
    f.append(
        f"[{n}:a]atrim=0:{total:.3f},afade=t=in:d=0.4,afade=t=out:st={total - 1.2:.3f}:d=1.2,"
        "loudnorm=I=-14:TP=-1.5:LRA=11[aout]"
    )
    cmd += ["-filter_complex", ";".join(f), "-map", "[vout]", "-map", "[aout]", *HQ_VIDEO, "-c:a", "aac", "-b:a", "160k", "-ar", "44100", "-movflags", "+faststart",
            "-t", f"{total:.3f}", str(out)]
    subprocess.run(cmd, check=True)


def finalize(src, out):
    """A rendered short -> upload file: phone loudness (-14 LUFS) and the high, constant video bitrate."""
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", str(src), "-af", "loudnorm=I=-14:TP=-1.5:LRA=11",
                    *HQ_VIDEO, "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-ar", "44100",
                    "-movflags", "+faststart", str(out)], check=True)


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
        msg = out.get("message") or ""
        if "limit reached" in msg:
            raise SystemExit(f"createPost stopped: {msg} (Buffer free plan; later folders go out on a later run)")
        raise SystemExit(f"createPost failed: {msg}")
    return out["post"]["id"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--queue", type=Path, default=ROOT / "queue")
    ap.add_argument("--time", help="one posting time for every post (Vancouver); default alternates SLOTS")
    ap.add_argument("--days", type=int, default=8, help="schedule folders dated up to this many days ahead")
    ap.add_argument("--photo-mode", action="store_true", help="post slides as TikTok photos (broken via Buffer, Dec 2026)")
    ap.add_argument("--finalize", nargs=2, metavar=("RENDER", "OUT"), help="encode a Remotion render for upload, then exit")
    a = ap.parse_args()
    if a.finalize:
        finalize(*a.finalize)
        return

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
        kind = "video" if video.exists() else f"{len(slides)} slides as a video"
        print(f"{folder.name}: {kind}, {due.isoformat()}", "(dry run)" if a.dry_run else "")
        if a.dry_run:
            continue
        if not video.exists() and not a.photo_mode:
            slides_to_video(slides, video)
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
