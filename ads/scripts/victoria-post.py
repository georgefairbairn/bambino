#!/usr/bin/env python3
"""Build the Instagram, Facebook and TikTok set for Victoria's (Australia) yearly top baby names.

    python3 ads/scripts/victoria-post.py --year 2026 \\
        --girls "A,B,C,D,E" --boys "A,B,C,D,E" [--date YYYY-MM-DD] [--queue]

Give the official top five of each, in order (premier.vic.gov.au announces only five). It
looks up last year's ranks in the registry's own file, writes ads/src/posts/victoria.json,
and renders to ads/out/victoria-<year>/:
    social/<date>-victoria-top-names/   carousel + caption.md, for social-publish.py
    shorts/<date>-victoria-top-names/   slides, video.mp4 + post.md, for shorts-buffer.py
--queue also copies both into the extra queues in the project files. Nothing is published.

No birth counts are shown: the counts on announcement day differ from the final list
(2025: Charlotte 359 on 1 January, 362 in the full list two weeks later).
"""
import argparse
import datetime as dt
import importlib.util
import json
import re
import shutil
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from zoneinfo import ZoneInfo

sys.dont_write_bytecode = True
REPO = Path(__file__).resolve().parents[2]
ADS = REPO / "ads"
SOCIAL = Path("/mnt/project-files/social")
CHROME = "/opt/pw-browsers/chromium-1243/chrome-linux64/chrome"
SLUG = "victoria-top-names"


def load(path):
    spec = importlib.util.spec_from_file_location(path.stem.replace("-", "_"), path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def ranks_for(year):
    """{(sex, lower name): rank}. A name the registry lists twice (Sophie, 2024) keeps its first row."""
    counts = {}
    for _, y, name, sex, count in load(REPO / "scripts/process-au-data.py").vic(str(REPO / "data/au-raw")):
        if y == year:
            counts.setdefault((sex, name.lower()), count)
    if not counts:
        raise SystemExit(f"no Victorian list for {year} in data/au-raw/vic")
    return {
        (sex, name): 1 + sum(1 for (s, _), c in counts.items() if s == sex and c > count)
        for (sex, name), count in counts.items()
    }


def first_sentence(text):
    m = re.match(r"^.*?[.!?]['’\"]?(?=\s|$)", text)
    return m.group(0) if m else text


def rows(arg, sex, before, pool):
    names = [n.strip() for n in arg.split(",") if n.strip()]
    if len(names) != 5 or len(set(names)) != 5:
        raise SystemExit(f"need five different names, got {names}")
    missing = [n for n in names if n not in pool]
    if missing:
        raise SystemExit(f"not in data/names.json (check the spelling): {missing}")
    return [
        {
            "name": n,
            "gender": "female" if sex == "F" else "male",
            "origin": pool[n]["origin"],
            "phonetic": pool[n].get("phonetic") or "",
            "meaning": first_sentence(pool[n]["meaning"]),
            "rank": i,
            "was": before.get((sex, n.lower())),
        }
        for i, n in enumerate(names, 1)
    ]


def top_line(n, sex, year):
    if n["was"] == 1:
        how = f"still the top {sex}' name"
    elif n["was"]:
        how = f"the new top {sex}' name, up from #{n['was']} in {year - 1}"
    else:
        how = f"the new top {sex}' name"
    return f"{n['name']} is {how}."


def captions(data):
    year, girls, boys = data["year"], data["girls"], data["boys"]
    tops = f"{top_line(girls[0], 'girls', year)} {top_line(boys[0], 'boys', year)}"
    source = f"Ranks are from Births, Deaths and Marriages Victoria, for births registered in {year}."
    tags = f"#babynames #babynames{year} #melbourne"
    body = f"Victoria's most popular baby names of {year} are out. {tops}\n\n{source}\n\nAre any of these on your list?"
    social = f"{body}\n\n{tags}\n---\n{body}\n\nGet Bambino: https://bambinobaby.xyz/fb\n\n{tags}\n"
    short = (
        f"title: Victoria's top baby names of {year}\n---\n"
        f"The most popular baby names in Victoria, Australia are out. {tops} Would you use any of these?\n\n"
        f"Swipe names like these with your partner in Bambino, free on the App Store.\n\n{tags}\n"
    )
    return social, short


def still(job):
    comp, out, extra = job
    cmd = ["npx", "remotion", "still", "bundle-victoria", comp, str(out), "--log=error",
           f"--browser-executable={CHROME}", "--chrome-mode=chrome-for-testing", *extra]
    subprocess.run(cmd, cwd=ADS, check=True)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--year", type=int, required=True)
    ap.add_argument("--girls", required=True)
    ap.add_argument("--boys", required=True)
    ap.add_argument("--date", default=dt.datetime.now(ZoneInfo("America/Vancouver")).date().isoformat())
    ap.add_argument("--queue", action="store_true", help="copy the finished set to the extra queues")
    a = ap.parse_args()

    pool = {n["name"]: n for n in json.loads((REPO / "data/names.json").read_text())}
    before = ranks_for(a.year - 1)
    data = {"year": a.year, "girls": rows(a.girls, "F", before, pool), "boys": rows(a.boys, "M", before, pool)}
    (ADS / "src/posts/victoria.json").write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n")

    out = ADS / f"out/victoria-{a.year}"
    shutil.rmtree(out, ignore_errors=True)
    social, short = out / f"social/{a.date}-{SLUG}", out / f"shorts/{a.date}-{SLUG}"
    social.mkdir(parents=True)
    (short / "slides").mkdir(parents=True)
    social_text, short_text = captions(data)
    (social / "caption.md").write_text(social_text)
    (short / "post.md").write_text(short_text)

    subprocess.run(["npx", "remotion", "bundle", "src/index.ts", "--out-dir=bundle-victoria", "--log=error"], cwd=ADS, check=True)
    jobs = [
        ("Post-Victoria-girls", social / "1.png", []),
        ("Post-Victoria-boys", social / "2.png", []),
        # The app slide: the match, as in the posts grid.
        ("MatchStory-Feed", social / "3.png", ["--frame=330", '--props={"format":"feed","hook":"looking"}']),
    ] + [
        ("Slide-Victoria", short / f"slides/{i + 1:02}.png", [f'--props={{"deck":"Victoria","slide":{i}}}'])
        for i in range(8)
    ]
    try:
        with ThreadPoolExecutor(3) as pool_:
            list(pool_.map(still, jobs))
    finally:
        shutil.rmtree(ADS / "bundle-victoria", ignore_errors=True)
    load(REPO / "scripts/shorts-buffer.py").slides_to_video(sorted((short / "slides").glob("*.png")), short / "video.mp4")
    print(f"rendered {out}")
    if a.queue:
        for src, dest in ((social, SOCIAL / "extra-queue"), (short, SOCIAL / "shorts/extra-queue")):
            dest.mkdir(parents=True, exist_ok=True)
            shutil.copytree(src, dest / src.name)
            print(f"queued {dest / src.name}")


if __name__ == "__main__":
    main()
