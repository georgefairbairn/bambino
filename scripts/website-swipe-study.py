#!/usr/bin/env python3
"""Turns a swipe study run into website/data/swipe-study.json.

The study (convex/insights.ts, .github/workflows/swipe-study.yml) prints its
JSON between SWIPE_STUDY_BEGIN/END in the job log. Save that JSON to a file and
run:

    python3 scripts/website-swipe-study.py <study.json> && node website/build.mjs

/names/couples-agree/ and /press/ read the result. Each list keeps its top 10
after leaving out names we don't show in marketing: Wren and Wrenley (George, 2026-12-14: Wren is too random),
Arabic-origin names (2026-12-13) and the US top-100 names our users skip.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKIP = {"Wren", "Wrenley"}
KEEP = ("name", "gender", "likePct", "bothLikePct", "splitPct", "usRank")


def main(path: str) -> None:
    study = json.loads(Path(path).read_text())
    arabic = {
        n["name"]
        for n in json.loads((ROOT / "data" / "names.json").read_text())
        if n.get("origin") == "Arabic"
    }
    skipped = SKIP | arabic | {r["name"] for r in study.get("leastLikedTop100", [])}

    def top(rows):
        return [{k: r[k] for k in KEEP if k in r} for r in rows if r["name"] not in skipped][:10]

    out = {
        "generatedAt": study["generatedAt"],
        "totals": {k: v for k, v in study["totals"].items() if k != "couplePairsCompared"}
        | {"couplePairsCompared": study["totals"]["couplePairsCompared"]},
        "thresholds": {
            "minCouples": study["thresholds"]["minCouples"],
            "minUsers": study["thresholds"]["minUsers"],
        },
        "agree": top(study["couplesAgreeMost"]),
        "girls": top(study["mostLiked"]["girls"]),
        "boys": top(study["mostLiked"]["boys"]),
        "divisive": top(study["mostDivisive"]),
        "underrated": top(study["underrated"]),
    }
    dest = ROOT / "website" / "data" / "swipe-study.json"
    dest.write_text(json.dumps(out, indent=1) + "\n")
    print(f"Wrote {dest.relative_to(ROOT)} from {study['generatedAt']}")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
